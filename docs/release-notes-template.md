# Release notes — template

Copy this file into the GitHub release (or a note next to the tag) and fill it in. Keep it short.

## Version

- Version string: `____` (`git describe --tags --always --long`; the info icon of the app shows the same text)
- Tag: V1 `v0.<n>.0` (milestone) or `v0.<n>.<p>` (fix); V2 `v1.<n>.0` for milestone `V2-M<n>` (fixes `v1.<n>.<p>`); the release of V2 additionally gets the annotated tag `v2.0.0` on the same commit (`docs/roadmap-v2.md`)
- Date: ____
- Editions: free app `app.web.codexmusicaefree`, paid app `app.web.codexmusicae`; both built from this tag? ____

## What changed

Requirement IDs, taken from `docs/changelog.md` since the last tag, and the milestones delivered. One line each; say what a user can now do or what works differently.

- `ID` — ____

## Known limitations touched

IDs from `docs/limitations.md` that this version changes or that users are likely to meet. Say what the user sees. Add what is still unverified: the native iOS app stays `UNVERIFIED(ios)` until a tester has reported (`docs/ios-unverified.md`).

- `LIM-nnn` — ____

## Checks behind this version

- Lint, unit tests, build (`lint-test`): ____
- Web suite (`e2e`: `chromium`, `firefox`, `webkit` full; the tablet and phone projects `@smoke` and `@device`): ____
- Detection suite (`e2e` job `detection`: the 16 corpus PDFs on Chromium; failures per PDF): ____
- Resilience suite (`resilience` job: budgets vs `T:budgets`, seeded stress, 40-file low memory; numbers in `docs/baseline.md`): ____
- Native suite (`native-app-flow` and `native-detection` jobs of `e2e`: app flow and detection on the 11 inch tablet emulator; runtime in `docs/android-ci.md`): ____
- Traceability (`docs/traceability.md` generated, exceptions unchanged?): ____
- Device checklist (`docs/device-checklist.md`: "V2 items by milestone" and the release checklist): device ____, class ____, date ____, result ____
- iOS: testers ____, items 1 to 19 and the corpus table of `docs/ios-unverified.md` answered: ____; Safari testers (`docs/tester-checklist-ios-safari.md`): ____

## Upgrade notes

Metadata schema version (`schemaVersion`) and whether existing files keep opening: ____
