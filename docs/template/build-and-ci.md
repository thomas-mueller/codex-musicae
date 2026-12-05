# Build and CI/CD

## Toolchain

| What | Choice |
|---|---|
| Node | version pinned in `.nvmrc`, used by CI too |
| Build | Angular CLI (`ng build`), service worker, budgets in `angular.json` |
| Unit tests | Vitest through `ng test`; `vitest.config.ts` runs specs without a DOM as one block |
| E2E | Playwright; `playwright.config.ts` builds and serves with `scripts/serve-static.mjs` |
| Native | Capacitor; Android with JDK 21 (`source ./init.sh` sets up Java and the SDK), iOS with Xcode |
| Hosting | Firebase Hosting (`firebase.json`); testers through Firebase App Distribution |
| Large files | Git LFS (workflows check out with `lfs: true`) |

## Build variants

- Angular configurations pick a feature-switch file by `fileReplacements` and set build constants with `define`; each bundle holds only its own variant.
- Here: web, native free and native paid. `scripts/apply-edition.mjs` writes the application ID for Gradle and Xcode; `capacitor.config.ts` reads `CAP_EDITION`.
- A check verifies that configurations, IDs and workflows agree, and that built bundles hold what their variant should.

## Versions

`git describe` is the only source. `scripts/lib/version.mjs` turns it into the display version `vX.Y.Z` and the platform version name; `generate-version.mjs` runs before build and test; workflows use `version-info.mjs` (name, code = commit count, full). A check keeps web, Android and iOS equal. Tags are set by the owner and deploy nothing by themselves.

## Lint: more than ESLint

`npm run lint` chains ESLint and small Node scripts; logic worth testing sits in `scripts/lib/` with unit tests:

| Check | Fails on |
|---|---|
| ESLint | layer boundaries, platform globals, magic numbers, colors, console |
| `check-templates` | untranslated text in templates |
| `check-material` | hand-built controls, styling of Material internals |
| `check-static-compliance` | network requests and CDN references |
| `check-ios-config`, `check-workflows`, `check-versions`, `check-editions`, `check-features` | drift in native projects, workflow triggers, versions, variants and switches |
| `check-unused-code`, `check-unused-dependencies`, `check-translations` | unused files, exports, packages and text keys |
| `check-licenses` | production licenses outside the allow-list |
| `check-tunables-comments` | numbers without explanation |
| `sync-agent-instructions --check` | stale copies of the agent instructions |
| `check-traceability --check` | requirements without tests, tests of retired requirements, silent skips, a stale table |

`npm run lint:selftest` feeds the checks deliberate violations and expects each to fail, so a check cannot silently stop working.

## Tests in CI and locally

- Unit tests run on every push with coverage; the summary is an artifact, no threshold.
- E2E projects: desktop Chromium, Firefox and WebKit run everything; phones and tablets run `@smoke` only.
- The performance project (`PERF=1`) and the stress suite (`STRESS=1`) are separate.
- CI builds once per job and only serves; locally Playwright builds first. A server left over from a killed run is reused locally and serves an old build.
- Use `--reporter=list` where the HTML report folder must survive.

## Workflows

| Workflow | Starts on | Does |
|---|---|---|
| `lint-test` | every branch push, manually | lint, self-test, unit tests, build, bundle and variant checks |
| `e2e` | pull request to `main`, tags `v*`, manually | Playwright matrix, then performance |
| `stress` | manually | full stress seeds |
| `deploy-web` | after a green `lint-test`, manually | build, deploy to Firebase Hosting |
| `android` | after a green `lint-test`, manually | signed release APK per variant, checked with `aapt2`, to testers |
| `ios` | after a green `lint-test`, manually | simulator build; signed build and upload only if the signing secrets exist |

Patterns worth keeping:

- Every workflow can be started by hand.
- Slow tests are their own workflow, so nothing waits for them.
- Follow-up workflows use `workflow_run` and build exactly the validated commit (`head_sha`).
- A composite action (`.github/actions/build-web`) holds the shared "install and build".
- Missing signing secrets skip a step with a note instead of failing.
- Credentials are decoded into the runner's temporary directory and deleted at the end, also on failure; only secret **names** are in the repository.
- Least permissions (`contents: read`); `concurrency` cancels outdated E2E runs.

## Secrets and signing

The owner creates keys and sets secrets and variables; nobody else reads them. Key files are git-ignored. For the names and the keystore steps see `docs/android-ci.md` and `docs/ios-distribution.md` of this project. A new app needs its own Firebase project, app IDs, signing keys and tester groups.
