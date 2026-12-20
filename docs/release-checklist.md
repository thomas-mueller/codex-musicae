# Release: what the owner does on GitHub and Firebase

## Once, with the change of V2-M19 S4

1. **Settings file:** copy the values from GitHub (Settings → Secrets and variables → Actions → tab *Variables*) into `.github/release.env` before you push. The variables without suffix (`FIREBASE_ANDROID_APP_ID`, `FIREBASE_IOS_APP_ID`) go to the `_PRO` lines. Empty required values fail the `android` and `deploy-web` runs.
2. **Merge to `main` soon.** GitHub takes the `android`, `ios` and `deploy-web` workflow files from `main`, but the code from your branch. Until the merge, the old `android` and `ios` workflows run against the new script names and fail for the pro app.
3. **Delete the variables** in GitHub only after one successful run from `main`.
4. **Secrets stay as they are.** `IOS_PROVISIONING_PROFILE_BASE64` (no suffix) is the pro app, `_FREE` the free app.
5. **Required status checks** (only if you use them: Settings → Branches or Rules → the rule for `main`): replace the checks of the `android` and `ios` jobs by the new ones, which name `pro`.
6. **Firebase:** nothing is required, the app IDs are unchanged. Optional: Project settings → General → Your apps → rename the nicknames to "Codex Musicae Free" and "Codex Musicae Pro".
7. **Your computer:** the scripts are now `npm run android:debug:pro` and `npm run cap:sync:pro`.

## For the release build

1. Tag the commit: `v1.19.0` as a plain tag, then `v2.0.0` annotated, so that the version reads `v2.0.0`.
2. Tags start no build. GitHub → Actions → `android` → *Run workflow* → *Use workflow from*: tag `v2.0.0`. The same for `ios`.
3. Download the artifacts `codexmusicae-free-aab` and `codexmusicae-pro-aab` (kept 14 days) and upload them in the Play Console; enroll in Play App Signing, your keystore is then the upload key.
4. iOS: see `docs/ios-distribution.md`, "App Store upload".
