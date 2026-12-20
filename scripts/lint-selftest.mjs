import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const repositoryRoot = new URL('..', import.meta.url).pathname;
const staticRoots = [];
const fixtureRoot = await mkdtemp(join(repositoryRoot, 'src/app/lint-selftest-'));

const fixtures = [
  ['ARC-001 boundary', 'core/violates-boundary.ts', "import '../features/shell/violates-boundary.ts';\n"],
  ['ARC-002 core-angular', 'core/violates-core-import.ts', "import { Component } from '@angular/core';\n"],
  ['PLT-003 platform-global', 'state/violates-platform.ts', 'export const width = window.innerWidth;\n'],
  ['PLT-003 capacitor-import', 'state/violates-capacitor.ts', "import { Preferences } from '@capacitor/preferences';\n"],
  ['magic-number', 'state/violates-magic-number.ts', 'export const value = 3 + 4;\n'],
  ['console-log', 'state/violates-console.ts', "console.log('x');\n"],
  ['EDN-007 features-file-import', 'features/violates-features.ts', "import { FEATURES } from '../../../config/features.web';\n"],
  ['color-literal', 'state/violates-color.ts', "export const color = '#FFFFFF';\n"],
  ['UIX-046 ui-imports-core', 'ui/violates-ui-core.ts', "import { sizeClassOf } from '../../core';\n\nexport const size = sizeClassOf;\n"],
  ['UIX-046 ui-imports-features', 'ui/violates-ui-features.ts', "import '../../features/shell/app-shell';\n"],
];

const runEslint = (file) => new Promise((resolve, reject) => {
  const eslint = spawn('npx', ['eslint', '--no-warn-ignored', '--no-error-on-unmatched-pattern', file], {
    cwd: repositoryRoot,
    env: { ...process.env, DEBUG: 'eslint-plugin-boundaries:*' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  eslint.stdout.on('data', (chunk) => { output += chunk; });
  eslint.stderr.on('data', (chunk) => { output += chunk; });
  eslint.on('error', reject);
  eslint.on('close', (code) => resolve({ code: code ?? 1, output }));
});

const runNode = (script, ...args) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [script, ...args], {
    cwd: repositoryRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  child.on('error', reject);
  child.on('close', (code) => resolve({ code: code ?? 1, output }));
});

try {
  for (const [name, path, source] of fixtures) {
    const file = join(fixtureRoot, path);
    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, source, 'utf8');
    if (name.endsWith('boundary')) {
      await mkdir(join(fixtureRoot, 'features/shell'), { recursive: true });
      await writeFile(join(fixtureRoot, 'features/shell/violates-boundary.ts'), 'export const fixture = true;\n', 'utf8');
    }
    const result = await runEslint(relative(repositoryRoot, file));
    if (result.code === 0) {
      throw new Error(`lint self-test fixture passed unexpectedly: ${name}\n${result.output}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const rawTemplate = join(fixtureRoot, 'raw.html');
  const translatedTemplate = join(fixtureRoot, 'translated.html');
  await writeFile(rawTemplate, '<p>Raw text</p>\n', 'utf8');
  await writeFile(translatedTemplate, "<p>{{ 'a11y.settings' | transloco }}</p>\n", 'utf8');
  const flowTemplate = join(fixtureRoot, 'flow.html');
  const flowRawTemplate = join(fixtureRoot, 'flow-raw.html');
  await writeFile(flowTemplate, "@if (a()) {\n<p>{{ 'a11y.settings' | transloco }}</p>\n} @else {\n<i></i>\n}\n@for (x of xs(); track x) {\n<b></b>\n}\n", 'utf8');
  await writeFile(flowRawTemplate, '@if (a()) {\n<p>Raw text</p>\n}\n', 'utf8');
  const flowResult = await runNode('scripts/check-templates.mjs', relative(repositoryRoot, flowTemplate));
  const flowRawResult = await runNode('scripts/check-templates.mjs', relative(repositoryRoot, flowRawTemplate));
  if (flowResult.code !== 0 || flowRawResult.code === 0) {
    throw new Error('template self-test did not allow control flow or still must reject raw text inside it');
  }
  const rawResult = await runNode('scripts/check-templates.mjs', relative(repositoryRoot, rawTemplate));
  const translatedResult = await runNode('scripts/check-templates.mjs', relative(repositoryRoot, translatedTemplate));
  if (rawResult.code === 0 || translatedResult.code !== 0) {
    throw new Error('template translation self-test did not enforce raw text and allow Transloco text');
  }
  const iosBroken = [
    ['PLT-012 ios-deployment-target', 'App/App.xcodeproj/project.pbxproj', (text) => text.replace('= 16.4;', '= 15.0;')],
    ['PLT-012 ios-document-type', 'App/App/Info.plist', (text) => text.replaceAll('com.adobe.pdf', 'public.data')],
    ['PLT-012 ios-open-in-place', 'App/App/Info.plist', (text) => text.replace('LSSupportsOpeningDocumentsInPlace', 'LSSomethingElse')],
    ['PLT-013 ios-marker', 'App/App/DocumentAccessPlugin.swift', (text) => text.replaceAll('UNVERIFIED(ios)', 'checked')],
    ['PLT-013 ios-unregistered-source', 'App/App.xcodeproj/project.pbxproj', (text) => text.replaceAll('ImmersivePlugin.swift in Sources', 'ImmersivePlugin.swift in Elsewhere')],
    ['GEN-003 ios-bundle-id', 'App/App.xcodeproj/project.pbxproj', (text) => text.replace('= "$(APP_BUNDLE_ID)";', '= com.getcapacitor.App;')],
    ['GEN-011 ios-default-bundle-id', 'app-id.xcconfig', (text) => text.replace('APP_BUNDLE_ID = app.web.codexmusicaefree', 'APP_BUNDLE_ID = app.web.codexmusicae')],
    ['GEN-011 ios-release-without-bundle-id', 'App/App.xcodeproj/project.pbxproj', (text) => text.replace(/(\/\* Release \*\/ = \{\s*isa = XCBuildConfiguration;\s*)baseConfigurationReference = [0-9A-F]+ \/\* app-id\.xcconfig \*\/;\s*/, '$1')],
  ];
  iosBroken.push(
    ['STO-003 ios-fixed-label', 'App/App/Info.plist', (text) => text.replace('$(APP_DISPLAY_NAME)', 'Codex Musicae')],
    ['STO-006 ios-privacy-tracking', 'App/App/PrivacyInfo.xcprivacy', (text) => text.replace('<false/>', '<true/>')],
    ['STO-006 ios-privacy-reason', 'App/App/PrivacyInfo.xcprivacy', (text) => text.replace('CA92.1', 'XXXX.1')],
    ['STO-006 ios-privacy-not-built', 'App/App.xcodeproj/project.pbxproj', (text) => text.replaceAll('PrivacyInfo.xcprivacy in Resources', 'PrivacyInfo.xcprivacy in Elsewhere')],
  );
  const swiftSources = (await readdir(join(repositoryRoot, 'ios/App/App'))).filter((name) => name.endsWith('.swift'));
  const iosFiles = ['App/App/Info.plist', 'App/App/PrivacyInfo.xcprivacy', 'App/App.xcodeproj/project.pbxproj', 'debug.xcconfig', 'app-id.xcconfig', ...swiftSources.map((name) => `App/App/${name}`)];
  for (const [name, broken, change] of iosBroken) {
    const copy = join(fixtureRoot, 'ios-copy');
    for (const file of iosFiles) {
      await mkdir(join(copy, file, '..'), { recursive: true });
      const text = await readFile(join(repositoryRoot, 'ios', file), 'utf8');
      await writeFile(join(copy, file), file === broken ? change(text) : text, 'utf8');
    }
    const result = await runNode('scripts/check-ios-config.mjs', relative(repositoryRoot, copy));
    if (result.code === 0) {
      throw new Error(`iOS config self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const workflow = await readFile(join(repositoryRoot, '.github/workflows/ios.yml'), 'utf8');
  const workflowBroken = [
    ['PIP-010 ios-workflow-unknown-secret', workflow.replace('permissions:', 'env:\n  KEY: ${{ secrets.APPLE_KEY }}\npermissions:')],
    ['PIP-010 ios-workflow-ungated-step', workflow.replace(/(- name: Build signed ad hoc IPA\n)\s+if: [^\n]*\n/, '$1')],
    ['PIP-010 ios-workflow-printed-secret', workflow.replace('security import', 'echo "$IOS_CERTIFICATE_PASSWORD"; security import')],
    ['PIP-010 ios-workflow-groups-unconditional', workflow.replace('--groups "$groups"', '--groups "$FIREBASE_IOS_TESTER_GROUPS"')],
    ['PIP-004 ios-workflow-runner', workflow.replace('macos-latest', 'ubuntu-latest')],
    ['PIP-004 ios-workflow-no-unsigned-build', workflow.replace('CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_ALLOWED=YES')],
  ];
  for (const [name, text] of workflowBroken) {
    const file = join(fixtureRoot, 'ios.yml');
    await writeFile(file, text, 'utf8');
    const result = await runNode('scripts/check-ios-config.mjs', 'ios', relative(repositoryRoot, file));
    if (result.code === 0) {
      throw new Error(`iOS workflow self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const handoverFile = join(fixtureRoot, 'ios-unverified.md');
  const handover = await readFile(join(repositoryRoot, 'docs/ios-unverified.md'), 'utf8');
  await writeFile(handoverFile, handover.replaceAll('ImmersivePlugin.swift', 'Missing.swift'), 'utf8');
  const handoverResult = await runNode('scripts/check-ios-config.mjs', 'ios', '.github/workflows/ios.yml', relative(repositoryRoot, handoverFile));
  if (handoverResult.code === 0) {
    throw new Error('iOS hand-over self-test passed unexpectedly: PLT-014 ios-handover-missing-file');
  }
  console.log('  ok  PLT-014 ios-handover-missing-file is rejected');
  const iosOk = await runNode('scripts/check-ios-config.mjs', 'ios');
  if (iosOk.code !== 0) {
    throw new Error(`iOS config check fails on the real project\n${iosOk.output}`);
  }
  // Workflow triggers (PIP-011, PIP-012): each defect in a copy of the workflows must be rejected.
  const workflowFiles = ['lint-test', 'e2e', 'deploy-web', 'android', 'ios'];
  const workflowTexts = {};
  for (const name of workflowFiles) {
    workflowTexts[name] = await readFile(join(repositoryRoot, `.github/workflows/${name}.yml`), 'utf8');
  }
  const triggerBroken = [
    ['PIP-011 workflow-no-dispatch-android', 'android', (text) => text.replace(/^ {2}workflow_dispatch:\n/m, '')],
    ['PIP-011 workflow-no-dispatch-lint-test', 'lint-test', (text) => text.replace(/^ {2}workflow_dispatch:\n/m, '')],
    ['PIP-011 android-dispatch-ungated', 'android', (text) => text.replace("github.event_name == 'workflow_dispatch' || ", '')],
    ['PIP-011 deploy-web-ref-without-fallback', 'deploy-web', (text) => text.replace(' || github.sha', '')],
    ['PIP-012 e2e-on-every-push', 'e2e', (text) => text.replace(/^ {2}push:\n/m, "  push:\n    branches:\n      - '**'\n")],
    ['PIP-012 e2e-no-pull-request', 'e2e', (text) => text.replace(/^ {2}pull_request:\n(?: {4}.*\n)+/m, '')],
    ['PIP-012 e2e-no-tag-trigger', 'e2e', (text) => text.replace("      - 'v*'", "      - 'x*'")],
    ['TST-026 resilience-job-no-timeout', 'e2e', (text) => text.replace(/(\n {2}resilience:\n(?: {4}.*\n)*? {4})timeout-minutes: \d+\n {4}/, '$1')],
    ['TST-026 resilience-job-with-retries', 'e2e', (text) => text.replace('npx playwright test --project=resilience\n', 'npx playwright test --project=resilience --retries=2\n')],
    ['TST-026 resilience-job-continue-on-error', 'e2e', (text) => text.replace(/(\n {2}resilience:\n)/, '$1    continue-on-error: true\n')],
    ['DEC-269 android-github-variable', 'android', (text) => text.replace('permissions:', 'env:\n  ALIAS: ${{ vars.ANDROID_KEY_ALIAS }}\npermissions:')],
    ['PIP-012 lint-test-not-every-push', 'lint-test', (text) => text.replace("      - '**'\n    tags-ignore", "      - main\n    tags-ignore")],
  ];
  for (const [name, workflowName, change] of triggerBroken) {
    const copy = join(fixtureRoot, 'workflows-copy');
    await mkdir(copy, { recursive: true });
    for (const other of workflowFiles) {
      const text = other === workflowName ? change(workflowTexts[other]) : workflowTexts[other];
      if (other === workflowName && text === workflowTexts[other]) {
        throw new Error(`workflow self-test change had no effect: ${name}`);
      }
      await writeFile(join(copy, `${other}.yml`), text, 'utf8');
    }
    const result = await runNode('scripts/check-workflows.mjs', relative(repositoryRoot, copy));
    if (result.code === 0) {
      throw new Error(`workflow trigger self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const settingsBroken = join(fixtureRoot, 'release.env');
  const settingsText = await readFile(join(repositoryRoot, '.github/release.env'), 'utf8');
  await writeFile(settingsBroken, settingsText.replace(/^FIREBASE_PROJECT_ID=.*\n/m, ''), 'utf8');
  if ((await runNode('scripts/check-workflows.mjs', '.github/workflows', relative(repositoryRoot, settingsBroken))).code === 0) {
    throw new Error('workflow self-test passed unexpectedly: DEC-269 missing-release-setting');
  }
  console.log('  ok  DEC-269 missing-release-setting is rejected');
  const workflowsOk = await runNode('scripts/check-workflows.mjs');
  if (workflowsOk.code !== 0) {
    throw new Error(`workflow trigger check fails on the real workflows\n${workflowsOk.output}`);
  }
  // Version and tunables checks (PIP-018, PIP-020, ARC-008): a seeded defect must be rejected.
  const versionRoot = await mkdtemp(join(tmpdir(), 'cm-version-'));
  staticRoots.push(versionRoot);
  const generatedBroken = join(versionRoot, 'version.generated.ts');
  await writeFile(generatedBroken, 'export const APP_VERSION_DISPLAY = "v9.9.9";\nexport const APP_VERSION_FULL = "v1.5.0-3-gabc1234";\n', 'utf8');
  const generatedResult = await runNode('scripts/check-versions.mjs', relative(repositoryRoot, generatedBroken));
  if (generatedResult.code === 0) {
    throw new Error('version self-test passed unexpectedly: PIP-018 generated-display-mismatch');
  }
  console.log('  ok  PIP-018 generated-display-mismatch is rejected');
  const versionWorkflows = join(versionRoot, 'workflows');
  await mkdir(versionWorkflows, { recursive: true });
  for (const name of ['android', 'ios']) {
    await writeFile(join(versionWorkflows, `${name}.yml`), await readFile(join(repositoryRoot, `.github/workflows/${name}.yml`), 'utf8'), 'utf8');
  }
  for (const name of ['android', 'ios']) {
    const file = join(versionWorkflows, `${name}.yml`);
    const original = await readFile(file, 'utf8');
    await writeFile(file, original.replaceAll('version-info.mjs code', 'version-info.mjs name'), 'utf8');
    if ((await runNode('scripts/check-versions.mjs', 'src/config/version.generated.ts', relative(repositoryRoot, versionWorkflows))).code === 0) {
      throw new Error(`version self-test passed unexpectedly: PIP-021 ${name}-build-number`);
    }
    console.log(`  ok  PIP-021 ${name}-build-number is rejected`);
    await writeFile(file, original, 'utf8');
  }
  for (const name of ['android', 'ios']) {
    const file = join(versionWorkflows, `${name}.yml`);
    const original = await readFile(file, 'utf8');
    await writeFile(file, original.replaceAll('"$(node scripts/version-info.mjs name)"', '"$(git describe --tags --always --long | sed s/^v//)"'), 'utf8');
    const result = await runNode('scripts/check-versions.mjs', 'src/config/version.generated.ts', relative(repositoryRoot, versionWorkflows));
    if (result.code === 0) {
      throw new Error(`version self-test passed unexpectedly: PIP-020 ${name}-inline-version`);
    }
    console.log(`  ok  PIP-020 ${name}-inline-version is rejected`);
    await writeFile(file, original, 'utf8');
  }
  const tunablesText = await readFile(join(repositoryRoot, 'src/config/tunables.ts'), 'utf8');
  const tunablesBroken = join(versionRoot, 'tunables.ts');
  await writeFile(tunablesBroken, tunablesText.replace(/^( {2}identity: \{)/m, '  seededPx: 42,\n$1'), 'utf8');
  const tunablesResult = await runNode('scripts/check-tunables-comments.mjs', relative(repositoryRoot, tunablesBroken));
  if (tunablesResult.code === 0) {
    throw new Error('tunables self-test passed unexpectedly: ARC-008 tunable-without-comment');
  }
  console.log('  ok  ARC-008 tunable-without-comment is rejected');

  // EDN-013: a shared switch missing in the native file, and a web-only switch in the native file, must be rejected.
  const featuresRoot = join(versionRoot, 'features');
  await mkdir(featuresRoot, { recursive: true });
  const webFeatures = await readFile(join(repositoryRoot, 'src/config/features.web.ts'), 'utf8');
  const nativeFeatures = await readFile(join(repositoryRoot, 'src/config/features.native.ts'), 'utf8');
  const featureDefects = [
    ['missing-shared-key', webFeatures, nativeFeatures.replace(/^ {2}autosave:.*\n/m, '')],
    ['web-only-in-native', webFeatures, nativeFeatures.replace(/^ {2}autosave:/m, '  webOrganizational: false, // x\n  autosave:')],
    ['switch-without-comment', webFeatures, nativeFeatures.replace(/^ {2}autosave:.*$/m, '  autosave: false,')],
    ['saving-without-reading', webFeatures, nativeFeatures.replace('autosave: false', 'autosave: true')], // EDN-018
  ];
  for (const [name, webText, nativeText] of featureDefects) {
    const webPath = join(featuresRoot, `${name}.web.ts`);
    const nativePath = join(featuresRoot, `${name}.native.ts`);
    await writeFile(webPath, webText, 'utf8');
    await writeFile(nativePath, nativeText, 'utf8');
    const featuresResult = await runNode('scripts/check-features.mjs', relative(repositoryRoot, webPath), relative(repositoryRoot, nativePath));
    if (featuresResult.code === 0) {
      throw new Error(`features self-test passed unexpectedly: EDN-013 ${name}`);
    }
    console.log(`  ok  EDN-013 ${name} is rejected`);
  }

  // EDN-010, GEN-011: a build configuration, application ID or workflow that disagrees with the editions must be rejected.
  const editionsRoot = join(versionRoot, 'editions');
  await mkdir(editionsRoot, { recursive: true });
  const real = async (path) => readFile(join(repositoryRoot, path), 'utf8');
  const angularText = await real('angular.json');
  const gradleText = await real('android/app/build.gradle');
  const androidText = await real('.github/workflows/android.yml');
  const iosText = await real('.github/workflows/ios.yml');
  const tunablesReal = await real('src/config/tunables.ts');
  const editionDefects = [
    ['native-free-without-replacement', { angular: angularText.replace(/"native-free": \{[\s\S]*?\n {12}\},/, '"native-free": {},') }],
    ['native-free-defines-pro', { angular: angularText.replace('"native-free": {', '"native-free": { "define": { "EDITION": "\'pro\'" },') }],
    ['same-app-id', { tunables: tunablesReal.replace("appIdPro: 'app.web.codexmusicae'", "appIdPro: 'app.web.codexmusicaefree'") }],
    ['gradle-ignores-edition', { gradle: gradleText.replace('applicationId appId', 'applicationId "app.web.codexmusicae"') }],
    ['gradle-without-edition-icons', { gradle: gradleText.replace('"src/${edition}/res"', '"src/free/res"') }],
    ['same-label', { tunables: tunablesReal.replace("labelPro: 'Codex Musicae Pro'", "labelPro: 'Codex Musicae Free'") }],
    ['gradle-without-edition-label', { gradle: gradleText.replace('"app_name", appLabel', '"app_name", "Codex Musicae"') }],
    ['workflow-wrong-label', { android: androidText.replace('label: Codex Musicae Pro', 'label: Codex Musicae') }],
    ['workflow-plain-build', { android: androidText.replace('script: build:native-${{ matrix.edition }}', 'script: build') }],
    ['workflow-wrong-app-id', { ios: iosText.replace('appId: app.web.codexmusicae\n', 'appId: app.web.other\n') }],
  ];
  for (const [name, change] of editionDefects) {
    const files = { angular: angularText, tunables: tunablesReal, gradle: gradleText, xcconfig: await real('ios/app-id.xcconfig'), android: androidText, ios: iosText, ...change };
    const paths = Object.fromEntries(Object.keys(files).map((key) => [key, join(editionsRoot, `${name}.${key}`)]));
    for (const key of Object.keys(files)) await writeFile(paths[key], files[key], 'utf8');
    const result = await runNode('scripts/check-editions.mjs', ...['angular', 'tunables', 'gradle', 'xcconfig', 'android', 'ios'].map((key) => relative(repositoryRoot, paths[key])));
    if (result.code === 0) {
      throw new Error(`editions self-test passed unexpectedly: EDN-010 ${name}`);
    }
    console.log(`  ok  EDN-010 ${name} is rejected`);
  }
  // STO-009: a missing icon, a wrong size, an alpha channel where none is allowed and a leftover launcher icon must be rejected.
  const iconsRoot = join(versionRoot, 'app-icons');
  const assets = 'ios/App/App/Assets.xcassets';
  const iconFiles = ['src/config/tunables.ts', 'docs/branding/app-icon-free.svg', 'docs/branding/app-icon-pro.svg', 'public', 'android/app/src/free', 'android/app/src/pro', 'android/app/src/main/res/values/colors.xml', 'src/config/app-icon.png', 'src/config/app-icon-pro.png', `${assets}/AppIcon.appiconset`, `${assets}/AppIconPro.appiconset`];
  const iconFile = (path, bytes) => ({ path, bytes });
  const iconDefects = [
    ['icon-missing', [iconFile('public/favicon.ico', null)]],
    ['icon-wrong-size', [iconFile('public/apple-touch-icon.png', await readFile(join(repositoryRoot, 'public/icons/icon-192.png')))]],
    ['icon-ios-with-alpha', [iconFile('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png', await readFile(join(repositoryRoot, 'android/app/src/free/res/mipmap-xxxhdpi/ic_launcher_foreground.png')))]],
    ['launcher-left-in-main', [iconFile('android/app/src/main/res/mipmap-hdpi/ic_launcher.png', await readFile(join(repositoryRoot, 'android/app/src/free/res/mipmap-hdpi/ic_launcher.png')))]],
  ];
  for (const [name, changes] of iconDefects) {
    const dir = join(iconsRoot, name);
    for (const path of iconFiles) {
      await mkdir(join(dir, path, '..'), { recursive: true });
      await cp(join(repositoryRoot, path), join(dir, path), { recursive: true });
    }
    for (const { path, bytes } of changes) {
      if (bytes === null) await rm(join(dir, path));
      else {
        await mkdir(join(dir, path, '..'), { recursive: true });
        await writeFile(join(dir, path), bytes);
      }
    }
    const result = await runNode('scripts/check-app-icons.mjs', relative(repositoryRoot, dir));
    if (result.code === 0) {
      throw new Error(`app icons self-test passed unexpectedly: STO-009 ${name}`);
    }
    console.log(`  ok  STO-009 ${name} is rejected`);
  }
  // EDN-013: a build that started from the wrong feature file must be rejected.
  for (const [name, kind, text] of [['web-build-without-web-file', 'web', 'var a={autosave:!1};'], ['native-build-with-web-file', 'native', 'var a={autosave:!1,webOrganizational:!1};']]) {
    const dir = join(editionsRoot, name);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'main-ABC123.js'), text, 'utf8');
    const result = await runNode('scripts/check-editions.mjs', '--built', relative(repositoryRoot, dir), kind);
    if (result.code === 0) {
      throw new Error(`editions self-test passed unexpectedly: EDN-013 ${name}`);
    }
    console.log(`  ok  EDN-013 ${name} is rejected`);
  }

  // UIX-044, UIX-045: a hand-built control, styled Material internals and a stale exception must be rejected.
  const materialRoot = join(versionRoot, 'material');
  const materialSources = join(materialRoot, 'src');
  await mkdir(join(materialSources, 'ui/theme'), { recursive: true });
  const materialExceptions = join(materialRoot, 'exceptions.md');
  const component = (template, styles = '') => `import { Component } from '@angular/core';\n@Component({ selector: 'app-x', template: \`${template}\`, styles: \`${styles}\` })\nexport class X {}\n`;
  const materialCheck = async (source, { exceptions = '' } = {}) => {
    await writeFile(join(materialSources, 'x.ts'), source, 'utf8');
    await writeFile(materialExceptions, exceptions, 'utf8');
    return runNode('scripts/check-material.mjs', relative(repositoryRoot, materialSources), materialExceptions);
  };
  await writeFile(join(materialSources, 'ui/theme/theme.scss'), '.mat-mdc-button { color: red; }\n', 'utf8');
  const materialGood = await materialCheck(component('<button matIconButton><mat-icon svgIcon="close" /></button><input matInput />'));
  if (materialGood.code !== 0) {
    throw new Error(`material check fails on a good fixture\n${materialGood.output}`);
  }
  const bare = component('<button>x</button>');
  const ownPath = `${relative(repositoryRoot, materialSources)}/x.ts`;
  const materialBroken = [
    ['UIX-044 bare-button', bare],
    ['UIX-044 bare-input', component('@if (a) {<input />}')],
    ['UIX-044 hand-written-role', component('<div role="dialog"></div>')],
    ['UIX-044 text-in-mat-icon', component('<mat-icon>close</mat-icon>')],
    ['UIX-045 material-internals', component('', '.mat-mdc-button { color: red; }')],
    ['UIX-045 ng-deep', component('', '::ng-deep p { margin: 0; }')],
    ['UIX-044 stale-exception', component(''), { exceptions: `- **${ownPath}** reason\n` }],
  ];
  for (const [name, source, lists] of materialBroken) {
    const result = await materialCheck(source, lists);
    if (result.code === 0) {
      throw new Error(`material self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const excepted = await materialCheck(bare, { exceptions: `- **${ownPath}** reason\n` });
  if (excepted.code !== 0) {
    throw new Error(`material self-test rejected a listed file\n${excepted.output}`);
  }

  // GEN-012: an analytics or crash-reporting dependency must be rejected.
  const manifestPath = join(versionRoot, 'package.json');
  const realManifest = JSON.parse(await readFile(join(repositoryRoot, 'package.json'), 'utf8'));
  await writeFile(manifestPath, JSON.stringify({ ...realManifest, dependencies: { ...realManifest.dependencies, '@sentry/browser': '^9.0.0' } }), 'utf8');
  const manifestResult = await runNode('scripts/check-static-compliance.mjs', relative(repositoryRoot, manifestPath));
  if (manifestResult.code === 0) {
    throw new Error('static-compliance self-test passed unexpectedly: GEN-012 analytics-dependency');
  }
  console.log('  ok  GEN-012 analytics-dependency is rejected');

  // Build output, Gradle default and workflow steps (NFR-019, PIP-016, PIP-018, PIP-019, TST-009): a seeded defect must be rejected.
  const buildRoot = join(versionRoot, 'build-output');
  const generatedOk = join(buildRoot, 'version.generated.ts');
  await mkdir(join(buildRoot, 'good'), { recursive: true });
  await writeFile(generatedOk, 'export const APP_VERSION_DISPLAY = "v1.5.0";\nexport const APP_VERSION_FULL = "v1.5.0-3-gabc1234";\n', 'utf8');
  const minifiedBundle = `import{a as b}from"./x.js";var v="v1.5.0";${'a'.repeat(2000)}\n`;
  const builds = [
    ['NFR-019 build-with-source-map', minifiedBundle, true],
    ['NFR-019 build-not-minified', Array.from({ length: 400 }, (_, i) => `const value${i} = "${i === 0 ? 'v1.5.0' : 'x'}";`).join('\n'), false],
    ['PIP-018 build-without-display-version', minifiedBundle.replace('v1.5.0', 'v9.9.9'), false],
  ];
  const goodBuild = join(buildRoot, 'good');
  await writeFile(join(goodBuild, 'main-ABC123.js'), minifiedBundle, 'utf8');
  const goodBuildResult = await runNode('scripts/check-versions.mjs', '--built', relative(repositoryRoot, goodBuild), relative(repositoryRoot, generatedOk));
  if (goodBuildResult.code !== 0) {
    throw new Error(`built version check fails on a good fixture\n${goodBuildResult.output}`);
  }
  for (const [name, bundle, withMap] of builds) {
    const dir = join(buildRoot, name.replace(/\W+/g, '-'));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'main-ABC123.js'), bundle, 'utf8');
    if (withMap) await writeFile(join(dir, 'main-ABC123.js.map'), '{}', 'utf8');
    const result = await runNode('scripts/check-versions.mjs', '--built', relative(repositoryRoot, dir), relative(repositoryRoot, generatedOk));
    if (result.code === 0) {
      throw new Error(`build output self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  const gradleBroken = join(versionRoot, 'build.gradle');
  const gradle = await readFile(join(repositoryRoot, 'android/app/build.gradle'), 'utf8');
  await writeFile(gradleBroken, gradle.replace("?: '0.0.0'", "?: '0.0.0-local'"), 'utf8');
  const gradleResult = await runNode('scripts/check-versions.mjs', 'src/config/version.generated.ts', '.github/workflows', relative(repositoryRoot, gradleBroken));
  if (gradleResult.code === 0) {
    throw new Error('version self-test passed unexpectedly: PIP-019 gradle-default-with-suffix');
  }
  console.log('  ok  PIP-019 gradle-default-with-suffix is rejected');
  const stepBroken = [
    ['PIP-016 lint-test-without-coverage-summary', 'lint-test', (text) => text.replace('node scripts/coverage-summary.mjs', 'echo skipped')],
    ['PIP-016 lint-test-without-artifact', 'lint-test', (text) => text.replace('actions/upload-artifact@', 'actions/cache@')],
    ['PIP-017 lint-test-with-threshold', 'lint-test', (text) => text.replace('--coverage\n', '--coverage --coverage.thresholds.lines=90\n')],
    ['TST-009 e2e-without-small-phone', 'e2e', (text) => text.replace(/^.*chromium-small-phone.*\n/m, '')],
  ];
  for (const [name, workflowName, change] of stepBroken) {
    const copy = join(versionRoot, `steps-${workflowName}`);
    await mkdir(copy, { recursive: true });
    for (const other of workflowFiles) {
      const text = other === workflowName ? change(workflowTexts[other]) : workflowTexts[other];
      if (other === workflowName && text === workflowTexts[other]) {
        throw new Error(`workflow step self-test change had no effect: ${name}`);
      }
      await writeFile(join(copy, `${other}.yml`), text, 'utf8');
    }
    const result = await runNode('scripts/check-workflows.mjs', relative(repositoryRoot, copy));
    if (result.code === 0) {
      throw new Error(`workflow step self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }

  // Static checks (PIP-013, PIP-014, PIP-015): a seeded defect must be rejected, the real repository must pass.
  const staticRoot = await mkdtemp(join(tmpdir(), 'cm-static-'));
  staticRoots.push(staticRoot);
  const staticApp = join(staticRoot, 'app');
  await mkdir(staticApp, { recursive: true });
  const noExceptions = join(staticRoot, 'none.md');
  await writeFile(noExceptions, '', 'utf8');
  await writeFile(join(staticApp, 'main.ts'), "import { used } from './used';\nconsole.log(used);\n", 'utf8');
  await writeFile(join(staticApp, 'used.ts'), 'export const used = 1;\n', 'utf8');
  const relativeApp = relative(repositoryRoot, staticApp);
  const cleanResult = await runNode('scripts/check-unused-code.mjs', relativeApp, relative(repositoryRoot, noExceptions));
  if (cleanResult.code !== 0) {
    throw new Error(`unused code check fails on a clean fixture\n${cleanResult.output}`);
  }
  const seeded = [
    ['PIP-013 unused-file', 'orphan.ts', 'export const orphan = 1;\n'],
    ['PIP-013 unused-export', 'used.ts', 'export const used = 1;\nexport const unusedExport = 2;\n'],
  ];
  for (const [name, file, source] of seeded) {
    const original = await readFile(join(staticApp, file), 'utf8').catch(() => null);
    await writeFile(join(staticApp, file), source, 'utf8');
    const result = await runNode('scripts/check-unused-code.mjs', relativeApp, relative(repositoryRoot, noExceptions));
    if (result.code === 0) {
      throw new Error(`static check self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
    if (original === null) await rm(join(staticApp, file));
    else await writeFile(join(staticApp, file), original, 'utf8');
  }
  // PIP-023: an unused, a missing and an empty translation key must each be rejected.
  const i18nRoot = join(staticRoot, 'i18n-app');
  await mkdir(join(i18nRoot, 'assets/i18n'), { recursive: true });
  await writeFile(join(i18nRoot, 'view.html'), "<p>{{ 'page.title' | transloco }}</p>\n", 'utf8');
  const i18nDefects = [
    ['clean', { title: 'Title' }],
    ['PIP-023 unused-key', { title: 'Title', orphan: 'Orphan' }],
    ['PIP-023 missing-key', { other: 'Other' }],
    ['PIP-023 empty-text', { title: '' }],
  ];
  for (const [name, page] of i18nDefects) {
    await writeFile(join(i18nRoot, 'assets/i18n/en.json'), JSON.stringify({ page }), 'utf8');
    const result = await runNode('scripts/check-translations.mjs', relative(repositoryRoot, i18nRoot));
    if ((result.code === 0) !== (name === 'clean')) {
      throw new Error(`translation check self-test failed: ${name}\n${result.output}`);
    }
    if (name !== 'clean') console.log(`  ok  ${name} is rejected`);
  }
  const manifest = JSON.parse(await readFile(join(repositoryRoot, 'package.json'), 'utf8'));
  const manifestCopy = join(staticRoot, 'package.json');
  await writeFile(manifestCopy, JSON.stringify({ ...manifest, dependencies: { ...manifest.dependencies, 'left-pad': '1.3.0' } }), 'utf8');
  const dependencyResult = await runNode('scripts/check-unused-dependencies.mjs', relative(repositoryRoot, manifestCopy));
  if (dependencyResult.code === 0) {
    throw new Error('static check self-test passed unexpectedly: PIP-014 unused-dependency');
  }
  console.log('  ok  PIP-014 unused-dependency is rejected');
  const lock = JSON.parse(await readFile(join(repositoryRoot, 'package-lock.json'), 'utf8'));
  const licenseBroken = [
    ['PIP-015 license-gpl', { license: 'GPL-3.0-only' }],
    ['PIP-015 license-unknown', { license: undefined }],
    ['PIP-015 license-not-listed', { license: 'SSPL-1.0' }],
  ];
  for (const [name, change] of licenseBroken) {
    const lockCopy = join(staticRoot, 'package-lock.json');
    const packages = { ...lock.packages, 'node_modules/seeded-package': { version: '1.0.0', ...change } };
    await writeFile(lockCopy, JSON.stringify({ ...lock, packages }), 'utf8');
    const result = await runNode('scripts/check-licenses.mjs', relative(repositoryRoot, lockCopy));
    if (result.code === 0) {
      throw new Error(`license self-test passed unexpectedly: ${name}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  // Tests of retired requirements (TST-030): a title, a table's title and a fixture `req` that name only changed or dropped IDs.
  const traceTree = await mkdtemp(join(tmpdir(), 'codex-traceability-'));
  staticRoots.push(traceTree);
  const writeTree = async (path, text) => {
    await mkdir(join(traceTree, path, '..'), { recursive: true });
    await writeFile(join(traceTree, path), text, 'utf8');
  };
  const [live, changed, dropped] = ['AAA-001', 'AAA-002', 'AAA-003'];
  await writeTree('docs/requirements.md', [[live, 'done'], [changed, 'changed'], [dropped, 'dropped']].map(([id, status]) => `- **${id}** [v1·${status}·M1] x`).join('\n'));
  const traced = `it('${live} ${changed} x');\nit('no ID');\nit.each([[1, ')']])('${live} %i');\n`;
  const runTrace = async (spec, fixture = `export const cases = [{ req: '${live}' }];\n`) => {
    await writeTree('src/a.spec.ts', spec);
    await writeTree('src/fixtures/a.cases.ts', fixture);
    await runNode('scripts/check-traceability.mjs', traceTree); // writes the document that --check compares
    return runNode('scripts/check-traceability.mjs', '--check', traceTree);
  };
  const traceOk = await runTrace(traced);
  if (traceOk.code !== 0) {
    throw new Error(`traceability self-test rejected a good tree\n${traceOk.output}`);
  }
  const retiredOnly = [
    ['TST-030 retired-title', [`${traced}it('${changed} ${dropped} x');\n`]],
    ['TST-030 retired-each-title', [`${traced}it.each([1])('${dropped} %i');\n`]],
    ['TST-030 retired-fixture-req', [traced, `export const cases = [{ req: '${changed}' }];\n`]],
  ];
  for (const [name, tree] of retiredOnly) {
    const result = await runTrace(...tree);
    if (result.code === 0 || !result.output.includes('only retired requirements')) {
      throw new Error(`traceability self-test passed unexpectedly: ${name}\n${result.output}`);
    }
    console.log(`  ok  ${name} is rejected`);
  }
  console.log(`lint self-test passed (${fixtures.length} deliberate violations plus template, iOS config, workflow trigger, static, version, tunables and traceability checks)`);
} finally {
  await rm(fixtureRoot, { recursive: true, force: true });
  for (const staticRoot of staticRoots) await rm(staticRoot, { recursive: true, force: true });
}
// The real repository passes the static checks (run after the fixtures are gone, since they live in src/).
for (const script of ['check-unused-code', 'check-translations', 'check-unused-dependencies', 'check-licenses', 'check-versions', 'check-tunables-comments', 'check-features', 'check-editions', 'check-app-icons', 'check-static-compliance']) {
  const result = await runNode(`scripts/${script}.mjs`);
  if (result.code !== 0) {
    throw new Error(`${script} fails on the real repository\n${result.output}`);
  }
}
