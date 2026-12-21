# Traceability exceptions

`done` requirements that no automated test names (M17 S4, TST-006). One line per ID: `- **ID** reason`. `scripts/check-traceability.mjs` (part of `npm run lint`) fails when a `done` requirement has neither a test nor an entry here, when an entry has gained a test (remove it then), or when an entry is not a `done` requirement. Reasons are grouped by kind; "covered, title lacks the ID" means the behaviour is asserted by an existing test whose title does not name the ID: renaming it was out of scope (existing tests are not edited), so adding the ID to that title removes the entry.

## Enforced by tooling, not by a test

- **ARC-001** ESLint boundary rules and the `npm run lint:selftest` fixtures fail CI on a violation; there is no unit test for the rule set itself.
- **ARC-002** ESLint (`no-restricted-imports`, `no-restricted-globals` for `core/`) and `lint:selftest`; determinism is checked by the unit specs of `core/` only indirectly.
- **UIX-046** The boundary of `ui/` is an ESLint rule, with two cases in `lint:selftest`; `npm run lint` fails on an import of the music domain.
- **PLT-003** ESLint restricts platform APIs to `adapters/` and the composition root; checked by `npm run lint` and `lint:selftest`.
- **NFR-014** The Angular build budget (`angular.json`, `T:budgets.initialBundleKbGzip`) fails `npm run build`, which `lint-test` runs on every push.
- **ARC-007** A rule for later changes (a change to layers, ports or the import matrix needs a decision entry first); V2-M1 changes none (DEC-141), and the layers are enforced by `npm run lint` and `lint:selftest`.

- **UIX-021** A rule for every setting a later milestone adds (abstract and non-technical, algorithm parameters stay tunables), judged in review; at the end of V2-M5 the only setting is the language. A test that lists the allowed settings would have to be edited by each of those milestones.
- **UIX-030** `docs/icons.md` is a document the owner reads; the tests it names are checked by running them.

## Pipeline, repository and process facts (verified by running them)

- **GEN-004** Repository visibility and the absence of a license file are repository settings, checked by the owner.
- **GEN-006** No account, backend, analytics or crash reporting: a design property, partly guarded by `scripts/check-static-compliance.mjs` (no network requests or CDN) which runs in `npm run lint`; it has no test that names the ID.
- **PIP-002** `deploy-web` is a GitHub workflow; its behaviour is seen when it runs.
- **PIP-003** `android` is a GitHub workflow (signed APK, Firebase App Distribution); seen when it runs.
- **PIP-007** The composite action `.github/actions/build-web` is used by the workflows; seen when they run.
- **PIP-008** Secrets live in GitHub; nothing in the repository to test.
- **PIP-009** Tag naming is the owner's convention (`docs/roadmap.md`); the owner tags.

## Not tested: presentation or absence (TST-028, TST-032)

- **MRK-060** The look of the mark areas (gradients, colors, opacity) is styles only; which areas show and their fading are tested (MRK-019…MRK-025).
- **UIX-080** The distance of the page counter from the slider is a CSS margin; its look is checked by the owner (TST-028, TST-032).
- **UIX-081** The quiet look of the tools button is a Material theme token in `theme.scss`; its look is checked by the owner (TST-028, TST-032).
- **ORG-033** The absence of a second progress counter; the page counter that replaced it is tested (ORG-032).
- **ORG-042** The set of organization tools: each tool is used by a test of what it does (detection, refine, delete, the mark tools); no test lists them.
- **ORG-059** Order and separators of the organization tools, judged in review.
- **UIX-034** The absence of undo and redo in the top bar; where they are is tested (UIX-033).
- **TST-028** A rule for which tests are written, judged in review (audited in V2-M15b S6).
- **TST-029** A rule for the level at which a rule is proved, judged in review (audited in V2-M15b S6).
- **TST-030** Enforced by `scripts/check-traceability.mjs` in `npm run lint`, with its cases in `lint:selftest`.
- **TST-031** A rule for how tests are composed, judged in review (audited in V2-M15b S6).
- **TST-032** A rule for how much UI behaviour is tested, judged in review (audited in V2-M15b S6).
- **ANN-061** Width and columns of the full stamp list, judged in review.
- **MRK-058** The colour of the active mark tool, judged in review.

## Manual documents (device-only or tester-only by nature)

- **TST-006** The device checklist (`docs/device-checklist.md`, release checklist) is a document the owner runs on a real tablet; its results are recorded there.
- **TST-007** The iOS Safari tester checklist (`docs/tester-checklist-ios-safari.md`) is a document sent to testers with the hosted URL; their answers are collected by the owner.

## Configuration values without a test (cheap to add later)

- **PLT-002** `minSdkVersion = 29` sits in `android/variables.gradle`; no test reads it.

## Guaranteed by structure

- **MRK-028** The slide views have no marker layer since annotation mode is gone: there is nothing that could show a mark in full screen mode.
- **STO-011** The store documents are texts in `docs/store/`; the owner reviews them.
- **STO-012** The screenshot suggestions are a list in `docs/store/screenshots.md`; the owner takes the pictures.
- **STO-014** The pitch of the Overview and of the store texts is a matter of wording, which no test can compare across languages; the owner reviews it.

## Covered, title lacks the ID

- **DET-020** `src/app/state/detection.service.spec.ts` asserts that every bitmap is closed by the engine (comment names DET-020), but no test title names it.
- **DET-024** `src/app/core/fixtures/detection.cases.ts` covers per-page padding and mixed page sizes (file header names DET-024), but the fixture cases carry other `req` values.
- **SLD-001** The slide packing cases in `src/app/core/fixtures/slides.cases.ts` use the aspect ratio throughout (header names SLD-001..SLD-006), but no case lists SLD-001 in its `req`.
