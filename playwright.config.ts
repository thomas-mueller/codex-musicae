import { defineConfig, devices } from '@playwright/test';

import { DEVICE_CLASSES, type DeviceClassName } from './e2e/support/device-classes';

const E2E_BASE_URL = 'http://127.0.0.1:4173';
export const E2E_DEV_BASE_URL = 'http://127.0.0.1:4174';
// V2-M3 S2: the paid edition (all feature switches on) as a web build; specs of saving, restoring and recent files run against it.
const E2E_PAID_BASE_URL = 'http://127.0.0.1:4175';
// HNT-004: the first-run hints show at every start and lie over the page. Every spec starts with "Show hints" off; the hint
// specs start with an empty storage instead (e2e/hints.spec.ts).
const HINTS_OFF = {
  cookies: [],
  origins: [E2E_BASE_URL, E2E_DEV_BASE_URL, E2E_PAID_BASE_URL].map((origin) => ({ origin, localStorage: [{ name: 'cm.v1.setting.showHints', value: 'false' }] })),
};
const IN_CI = Boolean(process.env['CI']);
// Locally both builds are made and served. In CI only the job that built the development output serves it (E2E_DEV_BUILD=1);
// the specs that need it run on desktop Chromium only.
const WITH_DEV_SERVER = !IN_CI || process.env['E2E_DEV_BUILD'] === '1';
// The paid build is served the same way: locally always, in CI only where the job built it (E2E_PAID_BUILD=1).
const WITH_PAID_SERVER = !IN_CI || process.env['E2E_PAID_BUILD'] === '1';

// Timeouts are generous on purpose: OpenCV and pdf.js are CPU-bound and the CI runners are small (PIP-001).
const TEST_TIMEOUT_MS = 120_000;
const EXPECT_TIMEOUT_MS = 15_000;
const ACTION_TIMEOUT_MS = 15_000;
const NAVIGATION_TIMEOUT_MS = 30_000;
const WEB_SERVER_TIMEOUT_MS = 120_000;
const CI_RETRIES = 2;
const CI_WORKERS = 2;
// The resilience suite (V2-M18 S3: performance budgets and load, seeded stress, low memory; TST-008, TST-017, TST-021, TST-025) is its own set of
// projects: development build, one worker, no retries, so a flaky measurement stays visible. `npm run e2e:resilience`, the CI `resilience` job.
const RESILIENCE_TEST_TIMEOUT_MS = 300_000;
const NATIVE_TEST_TIMEOUT_MS = 900_000; // the emulator is several times slower than desktop Chromium; each detection test sets its own limit as well
const RESILIENCE_GLOB = '**/e2e/resilience/**';
// V2-M18 S2: the detection suite (the 16 corpus PDFs) is its own project; the UI projects do not run it. The owner's tools (e2e/tools) are not tests:
// they are listed and run only with TOOLS=1 (scripts/make-expected.mjs sets it), on whichever project the call names.
const DETECTION_GLOB = '**/e2e/detection/**';
const TOOLS_GLOB = '**/e2e/tools/**';
const WITH_TOOLS = process.env['TOOLS'] === '1';
const UI_IGNORED = [RESILIENCE_GLOB, DETECTION_GLOB, ...(WITH_TOOLS ? [] : [TOOLS_GLOB])];

// V2-M18 S4: the native suite drives the app on an Android emulator or device through adb (native/, TST-019); no web server is needed or started.
const NATIVE_ONLY = process.env['NATIVE'] === '1';

// In CI the workflow builds once (production and development) and uploads the result; the web servers only serve it.
// Locally Playwright still builds before serving, so `npx playwright test` works from a clean checkout.
const buildFirst = (command: string): string => (IN_CI ? '' : `${command} && `);

/**
 * The device projects (TST-009, V2-M18 S2): two reference phones and six tablets of different size, age and power; the app is made for tablets.
 * The class numbers (viewport, pixel ratio, CPU slowdown, heap limit) are in e2e/support/device-classes.ts; a project of a class carries its name
 * in `metadata.deviceClass`, which `applyDeviceClass` reads. Phones and the weak classes exist for the smoke subset and the `@device` tests.
 */
type DeviceProject = {
  name: string;
  metadata?: { deviceClass: string };
  use: Record<string, unknown>;
};

const deviceProject = (name: string, browserName: 'chromium' | 'firefox' | 'webkit', deviceName: string, deviceClass?: DeviceClassName): DeviceProject | undefined => {
  const device = devices[deviceName];
  if (!device) {
    return undefined;
  }
  const spec = deviceClass === undefined ? undefined : DEVICE_CLASSES[deviceClass];
  const heap = spec?.heapMb === undefined ? {} : { launchOptions: { args: [`--js-flags=--max-old-space-size=${spec.heapMb}`] } };
  return {
    name,
    ...(deviceClass === undefined ? {} : { metadata: { deviceClass } }),
    use: { ...device, browserName, ...(spec ? { viewport: spec.viewport, deviceScaleFactor: spec.pixelRatio } : {}), ...heap },
  };
};

const deviceProjects = [
  deviceProject('chromium-small-phone', 'chromium', 'Pixel 7', 'small-phone'),
  deviceProject('webkit-iphone', 'webkit', 'iPhone 13'),
  deviceProject('tablet-small-old', 'chromium', 'Galaxy Tab S9', 'tablet-small-old'),
  deviceProject('tablet-small-new', 'chromium', 'Galaxy Tab S9', 'tablet-small-new'),
  deviceProject('tablet-large-weak', 'chromium', 'Galaxy Tab S9', 'tablet-large-weak'),
  deviceProject('tablet-large-new', 'chromium', 'Galaxy Tab S9', 'tablet-large-new'),
  deviceProject('webkit-ipad-small', 'webkit', 'iPad Mini'),
  deviceProject('webkit-ipad-large', 'webkit', 'iPad Pro 11'),
].filter((project): project is DeviceProject => project !== undefined);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: IN_CI,
  retries: IN_CI ? CI_RETRIES : 0,
  workers: process.env['E2E_WORKERS'] ? Number(process.env['E2E_WORKERS']) : IN_CI ? CI_WORKERS : undefined,
  timeout: TEST_TIMEOUT_MS,
  expect: { timeout: EXPECT_TIMEOUT_MS },
  // CI: the log is the report (no artifact storage on a free account): readable list plus GitHub annotations.
  reporter: IN_CI ? [['list'], ['github']] : 'html',
  use: {
    baseURL: E2E_BASE_URL,
    storageState: HINTS_OFF,
    trace: 'on-first-retry',
    actionTimeout: ACTION_TIMEOUT_MS,
    navigationTimeout: NAVIGATION_TIMEOUT_MS,
  },
  projects: [
    ...[
      { name: 'chromium', use: { ...devices['Desktop Chrome'], browserName: 'chromium' as const } },
      { name: 'firefox', use: { ...devices['Desktop Firefox'], browserName: 'firefox' as const } },
      { name: 'webkit', use: { ...devices['Desktop Safari'], browserName: 'webkit' as const } },
      ...deviceProjects,
    ].map((project) => ({ ...project, testIgnore: UI_IGNORED })),
    {
      // The 16 corpus PDFs on desktop Chromium (development build, debug hook), one run per entry and profile; also run on the Android emulator (native/).
      name: 'detection',
      testDir: './e2e/detection',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium' as const },
    },
    {
      // Chromium: the performance budgets, the load suite, the stress seeds and the low-memory test.
      name: 'resilience',
      testDir: './e2e/resilience',
      fullyParallel: false,
      retries: 0,
      workers: 1,
      timeout: RESILIENCE_TEST_TIMEOUT_MS,
      use: { ...devices['Desktop Chrome'], browserName: 'chromium' as const },
    },
    {
      // WebKit: the stress seeds only (the other tests need Chromium's DevTools protocol).
      name: 'resilience-webkit',
      testDir: './e2e/resilience',
      testMatch: '**/stress.spec.ts',
      fullyParallel: false,
      retries: 0,
      workers: 1,
      timeout: RESILIENCE_TEST_TIMEOUT_MS,
      use: { ...devices['Desktop Safari'], browserName: 'webkit' as const },
    },
    {
      // Native part 1, the app flow: the paid debug APK on an Android tablet emulator opens a PDF as "Open with", draws, saves in place and reopens it.
      name: 'native-app-flow',
      testDir: './native/app-flow',
      fullyParallel: false,
      retries: 0,
      workers: 1,
      timeout: NATIVE_TEST_TIMEOUT_MS,
    },
    {
      // Native part 2, the detection: the 16 corpus PDFs detected on the emulator, with the counts of engine `android` (expected.json).
      name: 'native-detection',
      testDir: './native/detection',
      fullyParallel: false,
      retries: 0,
      workers: 1,
      timeout: NATIVE_TEST_TIMEOUT_MS,
    },
  ],
  webServer: NATIVE_ONLY ? [] : [
    {
      command: `${buildFirst('npm run build')}node scripts/serve-static.mjs dist/codexmusicae/browser`,
      url: E2E_BASE_URL,
      timeout: WEB_SERVER_TIMEOUT_MS,
      reuseExistingServer: !IN_CI,
    },
    ...(WITH_DEV_SERVER
      ? [
          {
            // Development build of the paid edition (ngDevMode): the only one that carries the `window.__cm` debug hook, used by e2e/resource.spec.ts.
            command: `${buildFirst('npm run build -- --configuration development,native-paid --output-path dist/codexmusicae-dev')}node scripts/serve-static.mjs dist/codexmusicae-dev/browser 4174`,
            url: E2E_DEV_BASE_URL,
            timeout: WEB_SERVER_TIMEOUT_MS,
            reuseExistingServer: !IN_CI,
          },
        ]
      : []),
    ...(WITH_PAID_SERVER
      ? [
          {
            // Paid edition (EDITION 'paid', features.native.ts forced on): V1 saving, restore and recent files (EDN-008).
            command: `${buildFirst('npm run build:native-paid -- --output-path dist/codexmusicae-paid')}node scripts/serve-static.mjs dist/codexmusicae-paid/browser 4175`,
            url: E2E_PAID_BASE_URL,
            timeout: WEB_SERVER_TIMEOUT_MS,
            reuseExistingServer: !IN_CI,
          },
        ]
      : []),
  ],
});
