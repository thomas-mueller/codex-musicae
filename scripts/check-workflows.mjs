// Workflow trigger check (V2-M1 S1, PIP-011, PIP-012): every workflow can be started manually, lint-test runs on every branch push,
// e2e runs on pull requests to main, on tags v* and manually, but not on every push. With a directory argument it checks that copy
// of the workflows (used by the lint self-test), a second argument another release settings file; exits non-zero with one line per violation.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2] ?? '.github/workflows';
const NAMES = ['lint-test', 'e2e', 'deploy-web', 'android', 'ios'];
const FOLLOWERS = ['deploy-web', 'android'];
const violations = [];
const code = {};

for (const name of NAMES) {
  const text = await readFile(join(directory, `${name}.yml`), 'utf8').catch(() => null);
  if (text === null) {
    violations.push(`${name}.yml is missing`);
  } else {
    code[name] = text.replace(/^\s*#.*$/gm, '');
  }
}

// The text of one trigger under `on:` (from its key to the next key at the same indent).
const trigger = (text, key) => text.match(new RegExp(`^  ${key}:[^\\n]*\\n((?:    [^\\n]*\\n|\\s*\\n)*)`, 'm'))?.[1];

for (const [name, text] of Object.entries(code)) {
  if (!/^ {2}workflow_dispatch:/m.test(text)) violations.push(`${name}.yml: workflow_dispatch trigger is missing (PIP-011)`);
}

if (code['lint-test']) {
  const push = trigger(code['lint-test'], 'push');
  if (push === undefined || !/branches:\s*\n\s*-\s*'\*\*'/.test(push)) violations.push("lint-test.yml: must run on pushes to every branch (branches: '**') (PIP-012)");
}

if (code.e2e) {
  const text = code.e2e;
  const push = trigger(text, 'push');
  const pullRequest = trigger(text, 'pull_request');
  if (push !== undefined && /branches/.test(push)) violations.push('e2e.yml: must not run on branch pushes (PIP-012)');
  if (push === undefined || !/tags:\s*\n\s*-\s*'v\*'/.test(push)) violations.push("e2e.yml: must run on tags 'v*' (PIP-012)");
  if (pullRequest === undefined || !/branches:\s*\n\s*-\s*main\b/.test(pullRequest)) violations.push('e2e.yml: must run on pull requests to main (PIP-012)');
}

// The resilience job (TST-008, TST-026): the performance, load, stress and low-memory tests run the `resilience` project without retries, a breach fails the job (no
// continue-on-error) and a time limit ends a stuck run.
if (code.e2e) {
  const perf = code.e2e.match(/^ {2}resilience:\n((?: {4}.*\n|\s*\n)+)/m)?.[1];
  if (perf === undefined) {
    violations.push('e2e.yml: the resilience job is missing (TST-026)');
  } else {
    if (!/npx playwright test --project=resilience\b/.test(perf)) violations.push('e2e.yml: the resilience job must run the resilience project (TST-026)');
    if (/--retries(=|\s+)[1-9]/.test(perf)) violations.push('e2e.yml: the resilience job must run without retries (TST-026)');
    if (!/^ {4}timeout-minutes:\s*\d+/m.test(perf)) violations.push('e2e.yml: the resilience job needs a timeout-minutes (TST-026)');
    if (/continue-on-error:\s*true/.test(perf)) violations.push('e2e.yml: a breach must fail the resilience job: no continue-on-error (TST-026)');
  }
}

// Coverage in lint-test (PIP-016, PIP-017): unit tests with coverage, the table in the job summary, the summary file as an artifact, no threshold.
if (code['lint-test']) {
  const text = code['lint-test'];
  if (!/npm test -- --watch=false --coverage\b/.test(text)) violations.push('lint-test.yml: the unit tests must run with --coverage (PIP-016)');
  if (!text.includes('node scripts/coverage-summary.mjs')) violations.push('lint-test.yml: the coverage table per kind of test is missing (PIP-016)');
  if (!/actions\/upload-artifact@/.test(text) || !text.includes('coverage/coverage-summary.md')) violations.push('lint-test.yml: the coverage summary must be uploaded as an artifact (PIP-016)');
  if (/threshold/i.test(text)) violations.push('lint-test.yml: no coverage threshold may fail the build (PIP-017)');
}

// Every device project of playwright.config.ts (phones and tablets, TST-009, TST-018) runs the smoke subset in the e2e workflow, and every
// project of the matrix exists in the config.
if (code.e2e) {
  const config = await readFile('playwright.config.ts', 'utf8').catch(() => '');
  const defined = [...config.matchAll(/deviceProject\('([^']+)'/g)].map((match) => match[1]);
  for (const project of defined) {
    if (!new RegExp(`project: ${project},[^}]*grep: '[^']*@smoke`).test(code.e2e)) violations.push(`e2e.yml: project ${project} with the @smoke subset is missing (TST-009)`);
  }
  const known = new Set(['chromium', 'firefox', 'webkit', ...defined]);
  for (const [, project] of code.e2e.matchAll(/\{ project: ([\w-]+),/g)) {
    if (!known.has(project)) violations.push(`e2e.yml: project ${project} is not defined in playwright.config.ts (TST-018)`);
  }
}

// DEC-269: only secrets live in GitHub. The other settings of the release workflows are in .github/release.env (the values are
// checked by the runs themselves, as some may stay empty).
const SETTINGS = [
  'ANDROID_KEY_ALIAS',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_ANDROID_APP_ID_PRO',
  'FIREBASE_ANDROID_APP_ID_FREE',
  'FIREBASE_IOS_APP_ID_PRO',
  'FIREBASE_IOS_APP_ID_FREE',
  'FIREBASE_OWNERS_TESTER_GROUPS',
  'FIREBASE_ANDROID_TESTER_GROUPS',
  'FIREBASE_IOS_TESTER_GROUPS',
];
const settings = await readFile(process.argv[3] ?? '.github/release.env', 'utf8').catch(() => '');
for (const name of SETTINGS) {
  if (!new RegExp(`^${name}=`, 'm').test(settings)) violations.push(`release.env: ${name} is missing (DEC-269)`);
}
for (const [name, text] of Object.entries(code)) {
  if (/\bvars\./.test(text)) violations.push(`${name}.yml: GitHub variables are not used, put the value into .github/release.env (DEC-269)`);
}

// A manual run has no workflow_run payload: the job must accept it and check out the dispatched commit.
for (const name of FOLLOWERS) {
  const text = code[name];
  if (!text) continue;
  if (!/^ {4}if:.*github\.event_name == 'workflow_dispatch'/m.test(text)) violations.push(`${name}.yml: the job condition must accept workflow_dispatch (PIP-011)`);
  if (!/ref:.*workflow_run\.head_sha \|\| github\.sha/.test(text)) violations.push(`${name}.yml: checkout ref must fall back to github.sha (PIP-011)`);
}

if (violations.length > 0) {
  console.error(violations.join('\n'));
  process.exit(1);
}
console.log('workflow triggers ok');
