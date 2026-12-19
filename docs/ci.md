# CI workflows and triggers (PIP-011, PIP-012)

Every workflow can be started by hand (`workflow_dispatch`, Actions tab → workflow → Run workflow). `scripts/check-workflows.mjs` (part of `npm run lint`) checks the triggers below; its self-test cases are in `scripts/lint-selftest.mjs`.

| Workflow | Branch push | Pull request to `main` | Tag `v*` | After successful `lint-test` | Manual |
|---|---|---|---|---|---|
| `lint-test` (lint, lint self-test, unit tests, build) | every branch (not tags) | – | – | – | yes |
| `e2e` (Playwright: three desktop engines, two reference phones, six tablets, and the `detection` job) | no | yes | yes | – | yes |
| `deploy-web` | – | – | – | yes (`workflow_run`) | yes |
| `android` | – | – | – | yes (`workflow_run`) | yes |
| `ios` | – | – | – | yes (`workflow_run`) | yes |

- `e2e` is a separate workflow, so no other workflow waits for it (DEC-100).
- A manual run of `deploy-web`, `android` or `ios` builds the commit of the selected ref (`github.sha`); a `workflow_run` run builds the validated commit (`workflow_run.head_sha`). A manual `deploy-web` run deploys to the live channel.
- Tag pushes run `e2e` only; they do not run `lint-test`, so a tag deploys nothing (PIP-009).
- Android details: `docs/android-ci.md`. iOS: `docs/ios-distribution.md`.
- The `e2e` suite includes the request test (`e2e/no-external-requests.spec.ts`, NFR-017, NFR-018) on the production build in Chromium, Firefox and WebKit: it records every request while a PDF is opened, detected, shown in two modes, drawn on and saved, and fails on any request outside the app's own origin (`data:` and `blob:` excepted). The phone and tablet profiles run only `@smoke` and skip it.
- `lint-test` runs the unit tests with coverage (`@vitest/coverage-v8`, DEC-140), writes the table per kind of test to the job summary and uploads `coverage/coverage-summary.md` as the artifact `coverage-summary`; no threshold fails a build. After the production build it runs `node scripts/check-versions.mjs --built` (display version in the bundle, no source maps, minified).
- The version `vX.Y.Z` of web, Android and iOS comes from `scripts/lib/version.mjs` (DEC-141); the workflows call `node scripts/version-info.mjs`.
- Device projects (V2-M18 S2, TST-009, TST-018): the two reference phones `chromium-small-phone` (360 × 640, the minimum width) and `webkit-iphone`, and six tablets: `tablet-small-old`, `tablet-small-new` (Galaxy Tab S9), `tablet-large-weak`, `tablet-large-new` (Chromium; size, pixel ratio, CPU slowdown and heap limit in `e2e/support/device-classes.ts`) and `webkit-ipad-small` (iPad Mini), `webkit-ipad-large` (iPad Pro 11). They run the `@smoke` and `@device` tests (screen size, touch, pixel ratio, CPU). Firefox has no device project.
- Detection suite (V2-M18 S2): the Playwright project `detection` (`e2e/detection/`, desktop Chromium, development build) runs the 16 corpus PDFs once per entry and profile in its own `e2e` job. Firefox and WebKit no longer run the corpus. The same PDFs run on an Android tablet emulator in S4.
- E2E tools (`e2e/tools/`) are not tests: they are listed and run only with `TOOLS=1`.
- The standard test score is listed in `e2e/corpus/urls.txt`; `lint-test` fetches the corpus (`node scripts/corpus.mjs --no-expected`) before the unit specs, and a missing score fails the specs that need it.
- `scripts/check-workflows.mjs` also checks the coverage steps of `lint-test` (PIP-016, PIP-017) and the small-phone projects of `e2e` (TST-009); the matching unit specs are in `src/testing/workflow-rules.spec.ts`.
- Resilience suite (V2-M18 S3, `e2e/resilience/`; `npm run e2e:resilience`): the performance budgets and load suite (TST-008, TST-025), the seeded stress run (TST-017) and the low-memory test (TST-021: 40 real PDFs one after another on the weakest tablet class, 6x CPU slowdown, 512 MB heap). Playwright projects `resilience` (Chromium) and `resilience-webkit` (the stress seeds only); both with one worker and no retries; the `resilience` job of `e2e` runs them after the e2e matrix. The corpus roles they use (`pickPerfPdfs`): `largest`, `regular` (most pages below 100), `heavy` (stress file, the 281-page sonatas, also the second file of the stress sequences) and `scan` (the entry tagged `scan` in `expected.json`: the tiff2pdf scan, also the first file of the stress sequences). The full seed set (`STRESS=1`, 20 seeds) runs in the same job, on Chromium and WebKit (DEC-262); the workflow `stress` no longer exists. The native suite (jobs `native-apk`, `native-app-flow`, `native-detection` of `e2e.yml`) runs with it: `docs/android-ci.md`. A failing seed is printed; add it to `regressions` in `e2e/resilience/seeds.json`.
