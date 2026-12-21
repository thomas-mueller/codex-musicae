# Android build and distribution (M3)

The `android` workflow (`.github/workflows/android.yml`) builds a signed release APK and delivers it to testers through Firebase App Distribution. Two apps are built (DEC-150): the pro app with the package ID `app.web.codexmusicae` and the free app with `app.web.codexmusicaefree` (no debug suffix); the workflow runs once per edition (matrix); `minSdk` is 29 (`android/variables.gradle`).

## Trigger

The workflow runs on `workflow_run` after a successful `lint-test` on any branch, like `deploy-web` (PIP-003), so every branch push produces a tester build. Tag pushes do not run `lint-test`, so a tag deploys nothing (PIP-009). The workflow can also be started manually (PIP-011); trigger table: `docs/ci.md`.

## Tester groups

The upload goes to the owners group (`FIREBASE_OWNERS_TESTER_GROUPS`) on every run, and additionally to the Android tester group (`FIREBASE_ANDROID_TESTER_GROUPS`) when the run is for `main`. The branch is `github.event.workflow_run.head_branch`. If no group applies (for example a feature branch while the owners variable is not set) the upload is skipped, not failed.

## Versions (PIP-006, PIP-019)

- `versionName` = `X.Y.Z` of the nearest tag, without the `v` and without a describe suffix (PIP-019; for example `1.5.0`). `scripts/version-info.mjs name` computes it for the workflow, the iOS marketing version uses the same value, and `scripts/check-versions.mjs` (part of `npm run lint`) fails when web, Android and iOS differ (PIP-020). The full describe string stays in the release notes.
- `versionCode` = `git rev-list --count HEAD`.
- Gradle reads them from the environment variables `APP_VERSION_NAME` and `APP_VERSION_CODE`; local builds default to `0.0.0` and `1`.
- A workflow step reads the built APK with `aapt2` and fails if package, `versionCode`, `versionName` or `minSdkVersion` differ from the expected values.

## Release signing (owner, once)

Create the keystore and keep a protected backup. The same key is required for every update install.

```sh
keytool -genkeypair -v -keystore codexmusicae.jks -keyalg RSA -keysize 2048 -validity 10000 -alias codexmusicae
base64 -w0 codexmusicae.jks > codexmusicae.jks.base64
```

`codexmusicae.jks` and `codexmusicae.jks.base64` are git-ignored. Never commit them or put passwords in repository files. Agents must not read, print or ask for secret values.

GitHub Actions configuration (names as in `docs/milestones/V1-M00.md`):

| Name | Kind | Content |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | secret | content of the base64 file |
| `ANDROID_KEYSTORE_PASSWORD` | secret | keystore password |
| `ANDROID_KEY_PASSWORD` | secret | key password |
| `ANDROID_KEY_ALIAS` | `release.env` | key alias (`codexmusicae`) |
| `FIREBASE_ANDROID_APP_ID_PRO` | `release.env` | Firebase Android app ID of the **pro** app (`1:…:android:…`) |
| `FIREBASE_ANDROID_APP_ID_FREE` | `release.env` | Firebase Android app ID of the **free** app (register `app.web.codexmusicaefree` in Firebase first; without it the free leg cannot upload) |
| `FIREBASE_OWNERS_TESTER_GROUPS` | `release.env` | owners group alias, comma separated; gets every build |
| `FIREBASE_ANDROID_TESTER_GROUPS` | `release.env` | Android tester group alias, comma separated; gets builds of `main` only |
| `FIREBASE_SERVICE_ACCOUNT_CODEX_MUSICAE` | secret | service-account JSON |

The workflow decodes the keystore and the service account into the runner's temporary directory and deletes both at the end (also on failure). Without the signing variables Gradle produces an unsigned release build; local debug builds are unaffected.

## Local build

```sh
source ./init.sh        # selects JDK 21, finds the Android SDK, writes android/local.properties
npm run android:debug   # build web, cap sync, assembleDebug
```

See DEC-076 for why JDK 21 is required.

## Native suite on an emulator (V2-M18 S4, TST-019, DEC-261)

The native suite is part of the `e2e` workflow (`.github/workflows/e2e.yml`): it starts with it on pull requests to `main`, on `v*` tags and by hand, never on ordinary pushes, and gates nothing (DEC-262). Job `native-apk` builds the debug APK of the pro app from a **development** web build (the `window.__cm` hook exists only there; `npm run android:debug:pro:dev`). Two further jobs start their own emulator (`scripts/android-emulator.sh start`: Pixel Tablet profile, about 11 inch, 2560 x 1600, AOSP image `default` API 36 (Android 16, WebView Chrome 133; no Play services, whose death killed the app on the `google_apis` image), 4 GB, 4 cores, no window) and run one part each, in parallel with the rest of the workflow:

| Job | Playwright project | Folder | What it proves |
| --- | --- | --- | --- |
| `native-app-flow` | `native-app-flow` | `native/app-flow` | the PDF arrives as "Open with", is detected, takes a finger stroke, is saved in place by the autosave and is there after the app was stopped and started (FIL-018, SAV-008, ANN-062) |
| `native-detection` | `native-detection` | `native/detection` | the 16 corpus PDFs give the reviewed counts of engine `android` (`expected.json`; DET-013, NFR-025) |

How it works: Playwright's `_android` finds the WebView of the app (`device.webView`). A PDF is pushed with `adb` into a staging folder, copied into the app's own `cache/send` folder with `run-as`, and opened by a VIEW intent with a `content:` URI of the app's own FileProvider and read, write and persistable grants, sent as the system user (`scripts/lib/android-intent.mjs`, unit-tested). The documents provider of the system refuses such a grant to the shell user, so it is not used; the harmless log line "the system cannot issue a Uri permission grant" may appear. Locally: start any emulator or device, `npm run android:debug:pro:dev`, then `npm run e2e:native` (or one project; `ANDROID_APK` names another APK). The first emulator on a laptop needs about 8 GB of free disk space for its data.

**Tests are skipped on an old WebView (DEC-263).** pdf.js 6 needs `Map.prototype.getOrInsertComputed`, `Math.sumPrecise`, `Uint8Array.prototype.toHex` and `Uint8Array.fromBase64` (Chrome about 145 and newer) and has no fallback; on the emulator image (Chrome 133, no Play Store, so no WebView update) the worker fails and no document opens. The fixture `app` checks the four features and skips the test with the reason when one is missing. The jobs then still prove that the emulator starts, the APK installs and the WebView is reachable; the two native tests run by themselves once an image or WebView with these features is used. The app is unchanged (no `legacy` pdf.js build, no polyfill); a device with an Android System WebView older than about Chrome 145 cannot open documents either, see DEC-263 for the options.

Runtime and flakiness: **not measured yet.** The first run by hand fills this table; until then the time limits (60 minutes for the app flow, 120 for the detection) and `EMULATOR_SLOWDOWN` (4) in `native/support/device.ts` are guesses. If the detection job exceeds its limit it is split into two halves of eight PDFs.

| Run | App flow | Detection | Failures and causes |
| --- | --- | --- | --- |
| first runs (GitHub `e2e` workflow, 2026-12-19) | the documents provider refused the grant; then, with the app's own FileProvider, the file was read by the app but no document opened: first the `google_apis` image (the app was killed when Play services died), then API 34 (WebView Chrome 113 without `Promise.withResolvers`), then API 36 (Chrome 133 without the features above) | the same causes | resolved by the FileProvider route, the AOSP API 36 image and the skip of DEC-263; run times stay unmeasured while the tests are skipped |

## Settings and app bundle

Rows marked `release.env` are not secret and are set in `.github/release.env`, not in GitHub (DEC-269). Besides the APK the workflow builds the signed app bundle for Google Play, checks the signature and keeps it for 14 days as the artifact `codexmusicae-<free|pro>-aab` (builds of `main` and manual runs). See `docs/release-checklist.md`.
