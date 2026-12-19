import { existsSync } from 'node:fs';
import { _android as android, test as base, type AndroidDevice, type Page } from '@playwright/test';

import { asSystem, placeInAppCommand, readFromAppCommand, stagedPath, viewPdfCommand } from '../../scripts/lib/android-intent.mjs';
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
/** `am start` reports a refused intent or grant in its output, not in an exit code. */
const AM_FAILURE = /error|exception|permission denial|not found|inaccessible/i;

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

async function webViewPage(device: AndroidDevice): Promise<Page> {
  const webView = await device.webView({ pkg: APP_PACKAGE }, { timeout: WEBVIEW_TIMEOUT_MS });
  return webView.page();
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
        await pageCountOf(page, DOCUMENT_OPEN_TIMEOUT_MS * EMULATOR_SLOWDOWN);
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
