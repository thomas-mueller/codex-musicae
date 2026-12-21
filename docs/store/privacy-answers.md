# Privacy answers

Same answers for Free and Pro (STO-006). Basis: the app has no accounts, analytics, advertising or tracking and makes no network
request besides loading its own assets (`e2e/no-external-requests.spec.ts`).

## Google Play, Data safety

| Question | Answer |
|---|---|
| Does the app collect or share any of the required user data types? | No |
| Is all user data encrypted in transit? | Not asked when nothing is collected |
| Can users request that data is deleted? | Not asked when nothing is collected |
| Contains ads | No |
| App access | All functions available without login |

The Android manifest declares only the `INTERNET` permission (needed by the web view). `allowBackup` is on: the device backup may
hold the app's settings; this is a function of the device, not a collection by the publisher.

## Apple, App Privacy

| Question | Answer |
|---|---|
| Do you or your third-party partners collect data from this app? | No, "Data Not Collected" |
| Tracking | No |
