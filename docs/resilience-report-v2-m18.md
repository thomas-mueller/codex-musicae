# Resilience run, V2-M18 S3 (local, Chromium)

`npm run e2e:resilience` (project `resilience`, development build, one worker, no retries) on the owner's machine (4 cores, 7 GB), 2026-12-19. Result: **22 passed, 7 failed, 42.7 minutes.** Budgets were not relaxed. The log is `tmp/e2e-m18/resilience.log`. Not run: `resilience-webkit`, the Android emulator jobs (no emulator fits this machine), the corpus detection table (`--project=detection`, only on request).

## Failed

| Test | Measured | Budget | Note |
| --- | --- | --- | --- |
| open to first slide, largest PDF | 10433 ms | 10000 ms | 4 % over; the same PDF passed in the heavy test (9315 ms in the render profile) |
| open to first slide, Beethoven sonatas (281 pages) | 10066 ms | 10000 ms | 1 % over |
| sonatas, parallel: stroke added latency during detection | 30.4 ms | 16 ms | slide change p95 139.7 ms and long task 821 ms were within budget |
| `mu.98.pdf`, parallel: slide change p95 | 249.2 ms | 200 ms | stroke latency 3.2 ms and long task 388 ms within budget |
| sonatas and `mu.98.pdf`, "resources" test | not run | | the test needs the outcome of the parallel scenario above and fails with it |
| TST-021: 40 PDFs on the weakest tablet class | `fileChooser.setFiles` timed out after 15 s | | the open of one file did not finish in the CI open timeout at 6x CPU slowdown; which of the 40 is not logged. The pass conditions were not relaxed |

## Passed (selection of the numbers)

| Item | Result | Budget |
| --- | --- | --- |
| open to first slide, scan / standard score / `mu.98.pdf` | 9897 / (6.2 s test) / 5427 ms | 10000 ms |
| slide change, regular PDF with most pages, p95 | 179.8 ms | 200 ms |
| slide change at 4x CPU, p95 (report only) | 554 ms | |
| longest long task during detection | 635 ms | 2000 ms |
| stroke added latency during detection | 2.7 ms | 16 ms |
| JS heap / bitmap cache, heavy PDF | 21.9 MiB / 145.8 MiB | 400 / 320 MiB |
| JS heap / bitmap cache, scan | 14.7 MiB / 9.5 MiB | 400 / 320 MiB |
| full screen 3840x2160, 2560x1440 at 1.5, 1920x1080 at 2: heap, cache | 15 MiB, 294.8 MiB | 320 MiB |
| stress seeds 3 and 5, regression seed 4 | pass | |

## Second run of the failing tests (same day)

| Test | 1st run | 2nd run |
| --- | --- | --- |
| open to first slide, largest PDF | 10433 ms | 12037 ms |
| open to first slide, sonatas | 10066 ms | 10180 ms |
| sonatas, parallel: stroke added latency | 30.4 ms | 70.5 ms |
| `mu.98.pdf`, parallel: slide change p95 | 249.2 ms | 131.2 ms (passed) |
| 40 PDFs (TST-021) | file chooser timeout | file chooser timeout |

Owner decision: `openToFirstSlideMs` raised from 10000 to 12500 ms (`docs/changelog.md`). The stroke latency budget and TST-021 are open (`docs/questions.md`).

## Open

- Stroke latency during detection on the sonatas and the 40-PDF timeout: `docs/questions.md`.
- TST-021 stays `todo` until the 40-PDF test passes.
- `docs/android-ci.md` runtime table stays empty: no emulator run.
