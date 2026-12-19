import { existsSync } from 'node:fs';
import { _android as android, test as base, type AndroidDevice, type Page } from '@playwright/test';

import { asRoot, asSystem, listAppFolderCommand, placeInAppCommand, readFromAppCommand, stagedPath, viewPdfCommand } from '../../scripts/lib/android-intent.mjs';
import { appIdFor } from '../../src/config/app-id';
import { TUNABLES } from '../../src/config/tunables';
import { pageCountOf } from '../../e2e/support/corpus';
import { DOCUMENT_OPEN_TIMEOUT_MS } from '../../e2e/support/timing';

// The native suite (V2-M18 S4, TST-019): the paid app, as a development debug APK (the `window.__cm` hook), on an Android emulator or a device
// that `adb` lists. Playwright's `_android` finds the WebView of the app and gives its page; the driver APKs of Playwright (UI automation) are not
// installed (`omitDriverInstall`): nothing here taps a system screen. A PDF reaches the app as "Open with" (`CapOpenWith`).

/** Where `npm run android:debug:paid:dev` leaves the APK; `ANDROID_APK` names another. */
const DEFAULT_APK = 'android/app/build/outputs/apk/debug/app-debug.apk';
const APP_PACKAGE = appIdFor('paid');
const APP_ACTIVITY = '.MainActivity';
const WEBVIEW_TIMEOUT_MS = 60_000;
/** How often the start of the app is tried until its page stays (see `preparedPage`). */
const START_ATTEMPTS = 3;
/** What the device logged about crashes, the app and refused access: attached to a failed "Open with", where the Playwright error alone says nothing. */
const LOG_PATTERN = new RegExp(`AndroidRuntime|FATAL|SecurityException|Permission Denial|does not have permission|UriGrants|avc: +denied|DocumentAccess|${APP_PACKAGE}`, 'i');
const LOG_LINES = 60;
const EVIDENCE_LINES = 40;
/** Long enough for the app to have drained the intent, short enough that the app is still alive (a crash of Play services can kill it later). */
const PROBE_DELAY_MS = 5_000;
/** `am start` reports a refused intent or grant in its output, not in an exit code. */
const AM_FAILURE = /error|exception|permission denial|not found|inaccessible/i;

/** The raw log is filtered here: `grep -E` of the emulator image crashes ("Segmentation fault") on a pattern of this size. */
async function deviceLog(device: AndroidDevice): Promise<string> {
  const log = (await device.shell('logcat -d -t 5000').catch((e: unknown) => Buffer.from(String(e)))).toString('utf8');
  return log
    .split('\n')
    .filter((line) => LOG_PATTERN.test(line))
    .slice(-LOG_LINES)
    .join('\n');
}

/**
 * The JavaScript features that pdf.js 6 uses without a fallback, as a list in the page: (object, name) pairs. A WebView older than Chrome ~145
 * (Android System WebView; the emulator images ship Chrome 133) lacks them, the pdf.js worker fails and no document ever opens (DEC-263).
 */
const PDFJS_FEATURES: readonly (readonly [string, string])[] = [
  ['Map.prototype', 'getOrInsertComputed'],
  ['Math', 'sumPrecise'],
  ['Uint8Array.prototype', 'toHex'],
  ['Uint8Array', 'fromBase64'],
];

/** The features of `PDFJS_FEATURES` that the WebView of the app lacks, with the WebView version. */
async function missingFeatures(page: Page): Promise<{ missing: string[]; webView: string }> {
  return page.evaluate((features) => {
    const roots: Record<string, unknown> = { 'Map.prototype': Map.prototype, Math, 'Uint8Array.prototype': Uint8Array.prototype, Uint8Array };
    return {
      missing: features.filter(([root, name]) => typeof (roots[root as string] as Record<string, unknown>)[name as string] !== 'function').map(([root, name]) => `${root}.${name}`),
      webView: globalThis.navigator.userAgent,
    };
  }, PDFJS_FEATURES as unknown as string[][]);
}

/** What the debug hook of the app says when the document did not open: the detection state and the page counts. */
async function appState(page: Page): Promise<string> {
  try {
    return JSON.stringify(
      await page.evaluate(() => {
        const hook = (globalThis as unknown as { __cm: Record<string, () => unknown> }).__cm;
        const visible = (selector: string) => Array.from(globalThis.document.querySelectorAll(selector)).map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '');
        return {
          detection: hook['detectionState']?.(),
          counts: hook['systemCounts']?.(),
          pageSizes: hook['pageSizes']?.(),
          sourceRenders: hook['sourceRenders']?.(),
          rendered: hook['renderedBytes']?.(),
          dialogs: visible('[role=dialog], [role=alertdialog], mat-snack-bar-container'),
          buttons: visible('button'),
          canvases: globalThis.document.querySelectorAll('canvas').length,
          webView: globalThis.navigator.userAgent,
        };
      }),
    );
  } catch (error) {
    return `unreadable: ${String(error)}`;
  }
}

/** Why the app may not open a file: the grants the device holds and what the folder of the app contains. */
function accessProbes(): Record<string, string> {
  return {
    'uri grants of all apps': asRoot('dumpsys activity permissions'),
    'the folder of the app': listAppFolderCommand({ pkg: APP_PACKAGE }),
  };
}

const SHOWN_HINTS_KEY = `${TUNABLES.persistence.keyPrefix}setting.showHints`;
/** The emulator is slower than desktop Chromium: every wait of the detection suite is multiplied by this (measured by the first runs, docs/android-ci.md). */
export const EMULATOR_SLOWDOWN = 4;

interface App {
  readonly device: AndroidDevice;
  /** The page of the WebView of the app. */
  readonly page: Page;
  /** Pushes `bytes` to the device, opens them in the app ("Open with") and returns when the document is known to the app. */
  open(fileName: string, bytes: Buffer): Promise<void>;
  /** The bytes of a pushed file as the device holds them now (the app may have saved into it). */
  read(fileName: string): Promise<Buffer>;
  /** Stops the app and starts it again, with its stored data. */
  restart(): Promise<void>;
}

const CONSOLE_LINES = 60;
const HTTP_ERROR_STATUS = 400;
/** What the WebView of the app wrote to its console and which errors it threw: attached to a failed "Open with". */
const pageLog: string[] = [];

async function webViewPage(device: AndroidDevice): Promise<Page> {
  const webView = await device.webView({ pkg: APP_PACKAGE }, { timeout: WEBVIEW_TIMEOUT_MS });
  const page = await webView.page();
  page.on('console', (message) => pageLog.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => pageLog.push(`pageerror: ${error.message}`));
  page.on('worker', (worker) => pageLog.push(`worker started: ${worker.url()}`));
  // the console line of a failed load names no address
  page.on('response', (response) => response.status() >= HTTP_ERROR_STATUS && pageLog.push(`${response.status()} ${response.url()}`));
  page.on('requestfailed', (request) => pageLog.push(`request failed: ${request.url()} (${request.failure()?.errorText ?? ''})`));
  return page;
}

/**
 * The page of the app after a clean start, with the hints off. The WebView may be recreated while the app starts (after `pm clear`, the first
 * run lost its page twice in 16 tests: "Target page, context or browser has been closed"): the page is found and prepared again.
 */
async function preparedPage(device: AndroidDevice): Promise<Page> {
  for (let attempt = 1; ; attempt++) {
    try {
      const page = await webViewPage(device);
      await hideHints(page);
      return page;
    } catch (error) {
      if (attempt >= START_ATTEMPTS) {
        throw error;
      }
    }
  }
}

async function hideHints(page: Page): Promise<void> {
  await page.evaluate(([key]) => globalThis.localStorage.setItem(key as string, 'false'), [SHOWN_HINTS_KEY]);
  await page.reload();
}

export const test = base.extend<{ app: App }, { device: AndroidDevice }>({
  device: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures a function needs from its first parameter
    async ({}, use) => {
      const [device] = await android.devices({ omitDriverInstall: true });
      if (!device) {
        throw new Error('no Android device or emulator: start one and check `adb devices`');
      }
      const apk = process.env['ANDROID_APK'] ?? DEFAULT_APK;
      if (!existsSync(apk)) {
        throw new Error(`${apk} is missing: run \`npm run android:debug:paid:dev\` first`);
      }
      await device.shell(`pm uninstall ${APP_PACKAGE}`).catch(() => undefined);
      await device.installApk(apk);
      await use(device);
      await device.close();
    },
    { scope: 'worker' },
  ],

  app: async ({ device }, use) => {
    // a clean start: no stored files, no hints over the page
    await device.shell(`pm clear ${APP_PACKAGE}`);
    await device.shell(`am start -n ${APP_PACKAGE}/${APP_ACTIVITY}`);
    let page = await preparedPage(device);
    // DEC-263: on a WebView without these features pdf.js cannot open a document; the tests that need one are skipped, not failed
    const { missing, webView } = await missingFeatures(page);
    base.skip(missing.length > 0, `the WebView (${webView}) lacks ${missing.join(', ')}, which pdf.js 6 needs (DEC-263)`);
    const app: App = {
      device,
      get page() {
        return page;
      },
      async open(fileName, bytes) {
        await device.push(bytes, stagedPath(fileName));
        await device.shell(placeInAppCommand({ pkg: APP_PACKAGE, fileName }));
        const started = (await device.shell(asSystem(viewPdfCommand({ pkg: APP_PACKAGE, activity: APP_ACTIVITY, fileName })))).toString('utf8');
        if (AM_FAILURE.test(started)) {
          throw new Error(`"Open with" was refused by the device:\n${started}`);
        }
        // the evidence is collected while the app is alive; it is only shown when the document does not open
        await new Promise((resolve) => setTimeout(resolve, PROBE_DELAY_MS));
        const evidence: string[] = [];
        for (const [label, command] of Object.entries(accessProbes())) {
          const output = (await device.shell(command).catch((e: unknown) => Buffer.from(String(e)))).toString('utf8').trim();
          evidence.push(`${label}: ${output.split('\n').slice(0, EVIDENCE_LINES).join('\n')}`);
        }
        try {
          await pageCountOf(page, DOCUMENT_OPEN_TIMEOUT_MS * EMULATOR_SLOWDOWN);
        } catch (error) {
          evidence.push(`state of the app: ${await appState(page)}`);
          const log = await deviceLog(device);
          throw new Error(
            `the app did not open ${fileName} (am start said: ${started.trim()})\n${evidence.join('\n')}\n` +
              `--- page console ---\n${pageLog.slice(-CONSOLE_LINES).join('\n')}\n--- device log ---\n${log}`,
            { cause: error },
          );
        }
      },
      async read(fileName) {
        // base64: the shell service may change line ends in raw output, which would damage a PDF
        const text = (await device.shell(readFromAppCommand({ pkg: APP_PACKAGE, fileName }))).toString('latin1');
        return Buffer.from(text.replace(/\s+/g, ''), 'base64');
      },
      async restart() {
        await device.shell(`am force-stop ${APP_PACKAGE}`);
        await device.shell(`am start -n ${APP_PACKAGE}/${APP_ACTIVITY}`);
        page = await webViewPage(device);
      },
    };
    await use(app);
    await device.shell(`am force-stop ${APP_PACKAGE}`);
  },
});

export { expect } from '@playwright/test';
