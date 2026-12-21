# Requirement changelog — Codex Musicae

Every change to a requirement, decision or tunable that affects behavior is logged here. Before v1 is released the log stays empty except for the owner's review changes; from `v1.0.0` on, every change is logged.

To implement changes, tell the agent: "Implement the requirement changes listed in `docs/changelog.md` since `<tag>`." The agent reads the git diff of `docs/` and this file, then follows the v2 workflow (DEC-064).

## Rules

- IDs are never reused. A removed requirement gets status `dropped`; a modified one gets status `changed` and keeps its ID; a new one gets a new ID.
- Each entry: date, ID(s), what changed, why, affected milestone/tests.
- Freeze: at `v1.0.0` the requirement files are tagged in git, so v1 can always be diffed against the current state.
- Compatibility: the embedded PDF metadata schema changes only through a new `schemaVersion` with a migration; v1 files must keep opening.

## Entries

| Date | ID(s) | Change | Reason | Affected |
|---|---|---|---|---|
| 2026-10-21 | PLY-002, PLY-007 | A jump may start at junction N; the replay checks jumps before ending at N | Found while verifying fixtures: D.C. at the end of a piece could never fire | M6, fixtures O05–O07, O19–O21 |
| 2026-10-21 | DET-005, DET-006 | Zero-size rectangles are ignored; equal areas give threshold 0; tie rules specified | Edge cases found while writing the contract | M5, fixtures D08, D14 |
| 2026-10-30 | PIP-001, PIP-002, PIP-003 | `lint-test` ignores tag pushes; `deploy-web` and `android` run after a successful `lint-test` on any branch, not only `main`; PIP-003 says APK instead of APK/AAB | Owner tests every branch and commit during implementation; tags would only redeploy an already deployed commit; M3 forbids an AAB | M1, M3, workflows |
| 2026-10-31 | ORG-016 | A new jump starts at (number of existing jumps from the same origin) + 1 instead of 1 | Owner review: repeats with several endings need the occurrence index to count up | M11, `jump-pass` specs, E2E |
| 2026-10-31 | ORG-011, ORG-012 | Playing-order numbers move from the bars to the music systems: label centered on the system, digits 80 % of its height, bar color and transparency; the bars keep only break line and stop | Owner review: numbering the real systems is easier to read than numbered bars | M11, `system-labels`, `bar-rows`, E2E |
| 2026-10-31 | ORG-018, ORG-019, ORG-020 | Jump badges on the bars become markers on the systems: start at the right of the source system (jump icon rotated 180°), end at the left of the system after the target (merge icon); labels are system numbers instead of page·bar; fallback to the bar at junctions 0 and N | Owner review: the old labels were not intuitive | M11, `jump-markers`, E2E |
| 2026-10-31 | ORG-021 | The jump list becomes the marks list: jumps, slide breaks and stops in playing order, unreached items last; icon key `jumpList` → `markList` | Owner review: breaks and stops belong in the overview, ordered as they are played | M11, `mark-list`, E2E |
| 2026-10-31 | PIP-001 | E2E: built once, one job per engine, serve-only web servers, two workers, two retries, longer timeouts, shared helpers | E2E runs failed with timeouts on the GitHub runners | workflow `lint-test`, `playwright.config.ts`, `e2e/support` |
| 2026-11-01 | PIP-001 | E2E moves out of `lint-test` into the separate, temporarily optional workflow `e2e` with nine parallel one-project jobs that build for themselves; no artifacts, no report uploads; `deploy-web` and `android` no longer depend on E2E | `upload-artifact` hit the free-account storage quota and failed `lint-test`, blocking deploy and APK builds | workflows `lint-test`, `e2e`, `playwright.config.ts`, DEC-100 |
| 2026-11-01 | ORG-012 | The system numbers are horizontally centered on the page and use a light font weight (`T:layout.systemLabelFontWeight`) | Owner review: too heavy and dominant; centered on the page | `system-labels` |
| 2026-11-01 | ORG-018, ORG-021 | Jump markers and list rows show "<previous> → <next> ×<pass>" with playing-order numbers; slide breaks "<previous> \| <next>", stops "<previous>"; system numbers in PDF order are no longer shown anywhere | Owner review: the PDF order is not intuitive, the numbers on the systems are | `mark-positions`, `jump-markers`, `mark-list` |
| 2026-11-01 | ORG-021 | In expanded layouts the marks list opens beside its button (strip side), not at the opposite edge, and never over the scroll bar | Owner review | `tool-area`, `popup-host` |
| 2026-11-02 | FIL-016 | `FileAccess` gains `requestWriteAccess(ref)`; a write that finds the permission in the `prompt` state without a user gesture answers `needs-user-gesture` instead of `denied`; the tab shows an "Allow saving" control (also triggered by selecting or closing the tab) instead of becoming read-only | Owner test in Chrome: files without a granted permission were never saved because an autosave cannot show the permission prompt | M15 S3, `WebFileAccess`, `SessionStore`, `tab-item` |
| 2026-11-04 | PIP-003, PIP-010 | Firebase uploads go to the owners group (`FIREBASE_OWNERS_TESTER_GROUPS`) on every run and to the Android / iOS tester group only for builds of `main` | Owner wants every branch build for themself but fewer builds for the wider tester groups | workflows `android`, `ios`, docs |
| 2026-11-08 | PLT-004, PLT-016 | New PLT-016: fullscreen request fallback chain, exit by document state, one retry on the next gesture, failure reason on the console | Owner test: presentation mode did not enter fullscreen in Edge on Windows | `WebFullscreen`, `PresentationPlatform`, `NavigationHandler`, DEC-126, E2E |
| 2026-11-20 | 263 new `v2` IDs; 54 V1 IDs `changed`, 2 `dropped` | V2 requirements entered as atomic entries; V1 entries that V2 changes keep their text with a pointer to the successor | V2 (`docs/v2-requirements.md`, `docs/roadmap-v2.md`), V2-M0 S1 | V2-M1…M19; tables below |
| 2026-11-20 | MRK-044…MRK-050 (+7 IDs, 270 `v2` IDs in total; MRK-050 restores the long press to the other end, MRK-032 now edits text on a selected mark; MRK-047…MRK-049 split MRK-045/MRK-046 after the S2 review), ORG-020, ORG-021; R-60a-e | Owner decisions in V2-M0 S2: a tap on a marker (no tool active) selects the mark, a selected jump offers pass, change target and delete, other marks offer delete; marks-list placement of start mark and bookmarks; the undefined term "break hints" is removed from R-60a-e and V2-M13 | Open points found in V2-M0 S1 (`docs/questions.md`) | V2-M10, V2-M13 |
| 2026-11-20 | EDN-006, EDN-009, EDN-013 | S2 review: two feature files kept (owner decision); the pro build is the native file with every switch forced on by the composition root; EDN-013 distinguishes shared and web-only switches | V2-M0 S2 review (`docs/review-report.md`, findings 1, 2) | V2-M3 |
| 2026-11-25 | TST-015, TST-023…TST-027 | V2-M3b done: TST-015 becomes `changed` (successors TST-024, TST-025); the load suite also runs the high-resolution scan (tiff2pdf) and the 98-page score besides the 281-page file; the Firefox/WebKit "first three entries" smoke rule is dropped (every detection entry runs on every engine of its `engines` list); the WebKit run of `IMSLP30601-PMLP01586-bs5fp.pdf` (page 7: 11 instead of 12 systems) stays red, no deviation recorded | Owner decisions of V2-M3b S1 to S3: keep all engines for the tiff2pdf scan, leave the Firefox and the bs5fp differences for M8, add `load` to two entries | V2-M3b, `expected.json`, `e2e/detection-corpus.spec.ts`, `e2e/perf/load.spec.ts`, `e2e.yml` |
| 2026-11-26 | SAV-016, MRK-012 | V1 jumps from junction 0 or to junction N are converted to a start mark or a stop only where the playing order stays identical, else dropped; a bookmark may hold a cross-file target (DEC-153) | The migration rule had no system for these jumps; the shape of a cross-file bookmark was not stated | V2-M4, `migrate-v1` and `marks` fixtures; V2-M4 S3: the V1 chips can no longer create such jumps |
| 2026-11-26 | DET-015 → MRK-014; SAV-015…SAV-017 | The app stores and saves marks on systems (schema 2). A detection re-run deletes marks page by page instead of by the total system count; DET-015 is `changed`. A new jump from the first bar or to the last bar is rejected. V1 marks of a file without detection appear when detection has finished (DEC-154…DEC-156) | V2 data model | V2-M4 S3, `state/`, `core/edits`, `core/metadata` |
| 2026-11-26 | Tests (V2-M4 S3) | Changed existing tests. `core/metadata.spec` and its fixtures, merged with the S2 `metadata-v2` tests: PM04 says version 3 for "newer", PM16 and PM17 expect the upgraded document; SM1–SM4 and the schema 1 round trip are removed with the schema 1 writer (successors SV01–SV05), RM1–RM3 (successors RV1–RV3); the older-reader test checks the written version, as the schema 1 reader is no longer public. `metadata-v2.property.spec` is now `metadata.property.spec`. Both build schema 1 text with `src/testing/schema1-text.ts` | The schema 1 writer and the temporary `metadata-v2` file are gone | V2-M4 S3 |
| 2026-11-26 | Tests (V2-M4 S3) | `core/edits.spec` runs the fixtures on marks on systems and compares the junction view. Fixtures AJ3, RJ1, RJ2, UJ1–UJ5 and JX1–JX4: the second jump starts at gap 1 instead of gap 0; UJ2 retargets to gap 2 instead of gap N; JX1 expects nothing starting at gap 0; JX4 looks at the empty gap 4. New AJ7, AJ8, UJ6 reject edge jumps. RC1 and RC2 (DET-015 total count) are removed | A jump from gap 0 or to gap N has no system form (DEC-153) | V2-M4 S3 |
| 2026-11-26 | Tests (V2-M4 S3) | `state/document.store.spec`: the playing-order cases O08, O10, O12, O13, O17, O18, O20, O21 and the numbers case N3 leave the three store loops; a new test checks that each of their edge jumps is rejected (owner approved during S3; not foreseen in the S3 plan) | Same | V2-M4 S3 |
| 2026-11-26 | Tests (V2-M4 S3) | `state/document.metadata.spec`, `save.service.spec`, `session.store.spec`: schema 1 shaped metadata and `replaceMarks` inputs are schema 2; one assertion reads `systemMarks` because there is no junction view without systems; the "newer" case writes version 3. `save-pipeline.spec` and `e2e/support/saving.ts`: `parseMetadata` takes the length cap. `detection-redetect.spec`: the setup also accepts system counts page by page. `e2e/organization-marks.spec`: ORG-019 jumps from bar 1 to bar 21 instead of the first to the last bar. `marks.spec` and `mark-positions.spec` only gained tests | Schema 2 and DEC-153 | V2-M4 S3 |
| 2026-11-26 | MRK-015 | Moved from V2-M4 to V2-M6; the text is unchanged and the status stays `todo` (owner decision) | V2-M4 keeps cross-file references, but only the resolution of V2-M6 can decide that one is unresolved | V2-M4, V2-M6 |
| 2026-11-26 | UIX-025, UIX-026, UIX-034 | Settings mode and settings registry built. UIX-034 moves from V2-M7 to V2-M5: undo and redo leave the compact top bar; the compact annotation tool popup holds them (the compact part of UIX-033, which stays `todo` for V2-M7) | With the settings button the compact top bar needed 352 px, more than the minimum width of 320 px (owner decision, DEC-159) | V2-M5, V2-M7, `features/shell` |
| 2026-11-26 | UIX-022 | Moved from V2-M5 to V2-M6; the text is unchanged and the status stays `todo` (owner decision) | No V2-M5 step covers it, and V2-M6 replaces the open button, the only control with a right-click action | V2-M5, V2-M6 |
| 2026-11-26 | EDN-006 | "every feature has an on/off switch with a comment" becomes "every switch has a comment". The rule that every new feature needs a switch and a test per configuration is removed; the existing switches and the EDN-013 check stay (DEC-158) | Owner decision | `AGENTS.md`, `docs/roadmap-v2.md`, V2-M17 |
| 2026-11-26 | Tests (V2-M5 S1) | Changed existing tests, both approved by the owner. `e2e/shell-controls.spec`: the UIX-004/005 top-bar lists end in the settings button and the compact one has no undo or redo; the compact FIL-007 test opens the tool popup first. `features/shell/app-shell.spec`: the shared setup of the ink controls sets the wide viewport after the first render (before it, the size observer replaced it with 0x0, so the tests ran the compact layout); no assertion changed | Undo and redo left the compact top bar | UIX-004, UIX-005, FIL-007, ANN-006, ANN-013 |
| 2026-11-26 | UIX-023, UIX-024 | "Reset all settings" is built (UIX-024 `done`). Clarification, text unchanged: "all user settings" means the listed items; the default aspect ratio per orientation and the stylus values are not reset (DEC-160). UIX-023 stays `todo` until the language setting exists | Owner decisions | V2-M5, `state/settings-registry`, `state/settings-reset` |
| 2026-11-26 | UIX-010 | No text change. Fix: on a first visit, icons added after the first render stayed blank for seconds; the sprite is now loaded once into the document (DEC-161). New tunables `iconSprite` | Bug found in V2-M5 S2 | `features/shell/icon`, `adapters/web/icon-sprite`, `app.config`, `e2e/icons.spec` |
| 2026-11-26 | GEN-013, I18-003, I18-004, UIX-023 | Languages built: seven files, system language with English fallback, changeable under General and covered by "Reset all settings"; all four `done`. Process changes, no requirement text changed: the German texts are drafted by the agent and reviewed by the owner (amends DEC-134), and a new string goes into all seven files (`docs/roadmap-v2.md`). New tunables `i18n` and `testing.longTextExtraRatio` (DEC-162) | V2-M5 S3, owner decisions | `assets/i18n`, `docs/i18n-status.md`, `core/language`, `state/language.store`, V2-M16 |
| 2026-11-27 | UIX-021, UIX-027…UIX-030 | Tooltips stay inside the screen and wrap; an icon-usage test and `docs/icons.md`; all five `done` (UIX-021 and UIX-030 by review, see the traceability exceptions). Fix: tooltips of disabled controls were dimmed and hidden behind their neighbours. New tunables `layout.tooltipMaxWidthPx` and `layout.tooltipEdgeGapPx` (DEC-163). V2-M5 is complete | V2-M5 S4, owner decision | `core/tooltip-position`, `features/shell/tooltip.directive`, `styles.css`, `icon-button.css`, `tab-item.css`, V2-M14, V2-M18 |
| 2026-11-27 | UIX-015 → UIX-035; UIX-036 (+2 `v2` IDs) | The expanded top bar loses its More button: "save a copy" becomes a top-bar button, and the version moves to the settings mode in every layout, so the info popover goes (DEC-164). Requirements and milestone texts only, not yet built | Owner request, preparation of V2-M6 | V2-M6 S1, V2-M15 S2 |
| 2026-11-27 | FIL-021, FIL-022, FIL-025, FIL-026 (not built before); UIX-002 → UIX-037 (+1 `v2` ID) | Reworded before they were built. Old FIL-021: "…the file name, a status marker and a close icon." Old FIL-022: "The status marker of the file entry shows modified (unsaved changes), error, read-only lock or needs-re-open, always at the same position; in free and web it is the only change indicator." Old FIL-025: "A "+" button right of the next-file button opens the file picker; it replaces the V1 open-file control." FIL-026 said "+" for the button. New: red "*", lock after the name, all statuses, a pale blue pill (a tab highlight and a down arrow were built first and rejected on sight), leftmost open-file button, one mode button below 600 px, no previous/next buttons and no close icon in the top-bar entry below 600 px (DEC-165) | Owner decisions in V2-M6 S1 | V2-M6 S1 |
| 2026-11-27 | Tests (V2-M6 S1) | Changed existing tests. `tabs.spec` → `files/files.spec` and `tab-item.free.spec` → `file-item.free.spec` (tab bar, shrinking and "all tabs" cases removed; right-click inverted; marker order). `popup-host.spec`, `popup-host.free.spec` (compact More menu), `version-wiring.spec` (settings view), `shell-text.spec` (ignored selector), `settings-editions.spec` and `language-switch.spec` (approved by the owner during S1). New cases in `mode-switch.spec`, `settings-view.spec`, `long-press.directive.spec`, `layout.spec`; new `top-bar.spec`, `file-entry.spec`. E2E: `files-tabs.spec` → `files.spec` (the recent-files case runs on the pro build); `session-restore`, `organization-viewer`, `resource`, `free-edition`, `web-storage`, `support/fit` (file selectors); `shell-controls`, `tooltips`, `saveCopyDownload` (no More button on wide screens); every mode click goes through `support/modes` | Same | V2-M6 S1 |
| 2026-11-27 | UIX-038 (+1 `v2` ID) | All app text uses a modern sans-serif font of the device; before, most text fell back to the browser's serif default and some numbers were monospace. No font file, no dependency. New tunable `typography.fontFamily` | Owner request during V2-M6 S1 | V2-M6 S1, `styles.css`, `testing/font.spec` |
| 2026-11-27 | FIL-021…FIL-028, UIX-022, UIX-035…UIX-038 | V2-M6 S1 is built; all `done`. Tests changed after the entry above: `e2e/support/modes` repeats the tap on the mode button until the choice shows; `tooltips.spec` waits for the mode popup to close | V2-M6 S1 | V2-M6 |
| 2026-11-27 | FIL-017, SAV-011, PLT-010 → FIL-037; UIX-036; TST-007 | The "save a copy" button is removed from the top bar and from the phone More menu (DEC-167). "Save as new file" (overwrite question, close question, lock notice) is the only way to write elsewhere; in Safari and Firefox it downloads. The More button shows in the compact annotation layout only. Old UIX-036: "…"save a copy" is a top-bar button next to the settings button, disabled without a document or when its feature switch is off." Old TST-007 said "save a copy". The `saveCopy` feature switch stays and now stands for "save as new file" | Owner: the button is not needed | V2-M6 S2 |
| 2026-11-27 | Tests (removal of "save a copy") | `top-bar.spec` and `popup-host.spec` check that the button is gone; `popup-host.free.spec` removed (it tested only that button; the free edition is covered by the lock and close-question specs); `session.store.spec` and `free-edition.spec` go through "save as new file". E2E: `saveCopyDownload` downloads through the lock notice; `free-edition`, `shell-controls`, `tooltips` | Same | V2-M6 S2 |
| 2026-11-27 | FIL-020, FIL-022, FIL-033…FIL-041, FIL-046, FIL-047; FIL-049, FIL-050 (+2 `v2` IDs); SAV-012; LIM-029, LIM-034 | V2-M6 S2: overwrite question, "save as new file", notice for unwritable files, close question whenever changes would be lost, none of them in presentation mode. Reworded before built: FIL-022 (old: the lock "is a control that saves a copy"), FIL-039 (old: "…shows one warning per file per session offering "Save as new file"; the modified marker stays."). SAV-012: finished detection no longer marks a file as changed where it cannot be written. LIM-029 lifted; LIM-034 new (DEC-166) | Owner decisions in V2-M6 S2 | V2-M6 S2 |
| 2026-11-27 | Tests (V2-M6 S2) | Changed existing tests: `testing/provide-test-ports` (overwrite question off by default), `session.store.spec` (its preferences likewise; the read-only close answers the close question), `free-edition.spec` (closing a changed file asks), `feature-persistence.spec` (per-file choices persist), `files.spec` and `file-item.free.spec` (the lock shows the notice), `reset-confirm.spec` (the question is switched off again after the reset). New: `save-rules`, `file-prompts`, `overwrite-choices`, `session.saving`, `features/saving/saving` specs, cases in `save.service` and the file adapters, E2E `save-dialogs` | Same | V2-M6 S2 |
| 2026-11-27 | Process (no requirement) | Local E2E runs only after the last step of a milestone, on desktop Chromium only; when a requirement may be marked `done` before that (DEC-168) | Owner: the E2E runs take too long | `AGENTS.md` and its generated copies, `docs/roadmap-v2.md`, `docs/milestones/V2-M06.md` |
| 2026-11-27 | FIL-020, FIL-033…FIL-039, FIL-041, FIL-046, FIL-047, FIL-049, FIL-050 | V2-M6 S2 is built; `done` on unit tests with the E2E specs written, to be confirmed by the E2E run after S4 (DEC-168). FIL-040 stays `todo` until S3 | V2-M6 S2 | V2-M6 |
| 2026-11-27 | FIL-026; EDN-017 (+1 `v2` ID) | Free and pro differ only in saving and persisting. Old FIL-026: "…in free and web the list is switched off (EDN feature switch)." The switches `shareIn` and `crossFileAutoOpen` are removed (DEC-169) | Owner decisions | V2-M6 S3 |
| 2026-11-27 | FIL-029, FIL-030, FIL-031, FIL-040, NFR-020, EDN-017 | V2-M6 S3 is built: share-in, and inactive files release their rendered data (DEC-170); `done` on unit tests with the E2E specs written, to be confirmed after S4. FIL-032 stays `todo` until S4 | V2-M6 S3 | V2-M6 |
| 2026-11-27 | Tests (V2-M6 S3) | Changed existing tests: `free-edition.spec` (incoming files open in free), `files.spec` unit and E2E (recent list in free), `feature-file-access.spec` (reopen and forget pass through), `session.store.spec` (NFR-010 case now checks the release on leaving). New: cases in `features.spec`, `platform-rules.spec`, `working-resolution-renderer.spec`, `region-renderer.spec`, `detection.service.spec`, `session.store.spec`; E2E `memory.spec` | Same | V2-M6 S3 |
| 2026-11-27 | PLY-017, FIL-051, FIL-052, MRK-016 | V2-M6 S4: a cross-file jump ends the order of its file; the next page turn continues in the other file at the target line, and turning back returns one jump at a time. MRK-016 now covers every case in which the jump cannot lead on. Fixture G03 of `playing-order-start.cases` now expects a cross-file jump as an exit instead of ignoring it | Owner decision ("continue in file B", DEC-171) | M6 S4; `core/playing-order`, `core/cross-file`, `state/cross-file*`, `e2e/cross-file.spec` |
| 2026-11-27 | FIL-032, FIL-042–FIL-045, MRK-015, MRK-017 | Built: referenced files open in the background from the open and recent files; warnings as notices below the top bar; the "don't show again" of the close warning is a setting | V2-M6 S4 (DEC-171) | `features/saving/cross-file-notice` |
| 2026-11-27 | DEC-168 | The local E2E run at the end of a milestone also runs the `@smoke` tests on the Chromium tablet (`chromium-galaxy-tablet`) | Owner decision | `AGENTS.md`, `docs/roadmap-v2.md` |
| 2026-11-28 | Tests (V2-M7 S2) | One existing test changed, approved by the owner: `e2e/shell-controls.spec`, UIX-006 expanded: the expected tool strip of organization mode ends in undo and redo (UIX-033). Existing unit tests are unchanged; tests were added to `core/history.spec` and `state/detection-redetect.spec`. |
| 2026-11-28 | ANN-014, ANN-017 | Moved from V2-M7 to V2-M9: both include editing and deleting systems, which arrive there. V2-M7 built the histories and the mark half of a system deletion | Owner decision (V2-M7 S3 planning) | `docs/milestones/V2-M07.md`, `docs/milestones/V2-M09.md` |
| 2026-11-28 | SAV-019, DET-025, DET-026, DET-029, DET-030 (V2-M8 S2) | New SAV-019: schema 3 saves the detection parameters of the file and of single rerun pages in place of the level; stored levels are converted. DET-025, DET-026, DET-029 and DET-030 now say which values a rerun uses, what the popup shows, and how undo and a failed page behave. Tunables: the three levels are gone; `detection.fullWidthSystemRatio`, `adaptiveC` and `paramLimits` are new | Owner decisions (DEC-175, DEC-176) | `core/metadata`, detection, organization tools |
| 2026-11-28 | Tests (V2-M8 S2) | Approved by the owner: the tests tied to the detection levels or to schema 2 were rewritten to parameter sets or deleted (the DET-014 dialog tests, "asking for the active level starts nothing", the two level tests of `OrgViewStore`, "Back cancels a pending level change"). One V1 expectation changed: a save during a rerun now holds the current results. Expected values of `metadata.cases.ts` changed to schema 3 with parameter sets (newer is now 4); the corpus profile `v1-fine` is removed | Owner decision (DEC-176) | unit and E2E specs, `e2e/corpus/profiles.json` |
| 2026-11-28 | DET-027, ORG-004, ORG-032 (V2-M8 S3) | DET-027 now says how a hidden web tab is rendered (print intent, exception to the milestone's "do not"); ORG-032 says x can be above n; ORG-004 is `changed` to ORG-032. Tunables: `detection.pauseWhenHidden` is a rule per platform; `layout.progressSeparator` and `progressGapPx` are gone | Owner decisions (DEC-177) | `core/scheduler`, pdf.js adapter, bottom bar |
| 2026-11-28 | Tests (V2-M8 S3) | Approved by the owner: two tests of `detection.service.spec` that relied on a hidden app pausing now set the native rule; in `bottom-bar.spec` ORG-004 finishes detection first and the two DET-016 tests of the removed counter are replaced by ORG-032 and ORG-033 tests; E2E specs that waited on the removed counter read the "+" of the page counter | Owner decision (DEC-177) | unit and E2E specs |
| 2026-11-28 | ORG-008, ORG-025…ORG-031 (V2-M8 S4) | ORG-025 moves to V2-M10; ORG-026…ORG-028 say their defaults, and ORG-027 what "off" keeps; ORG-029 is a contrasting color; ORG-008 is `changed` to ORG-027. Tunables: `colors.systemFill`, `colors.systemNumberOnFill`, `layout.systemLabelWeight`, `systemLabelAdvanceEm` and `systemLabelMinFontPx` are new; `numberSeparator` and `systemLabelFontWeight` are gone | Owner decisions (DEC-178) | organization viewer, settings |
| 2026-11-28 | Tests (V2-M8 S4) | Approved by the owner: `system-labels.spec` rewritten for the numbers on the page; the label checks of `organization-marks` E2E updated; `v1-migration` E2E checks V1's playing order through the marks list | Owner decision (DEC-178) | unit and E2E specs |
| 2026-11-28 | DET-030, ORG-026–ORG-029, ORG-031, ORG-049, MRK-009, MRK-010, MRK-051, MRK-052 (V2-M8 S6) | The popup shows percent with texts and − / + buttons (steps of 5 % and 10 dpi; any whole number can be typed, `paramLimits` has a `precision` of its own); a size preview on the page is new (ORG-049); highlight in light blue without soft edge, numbers cut out of it; systems are numbered in playing order again, centered on the page; the mark labels of M10 follow (MRK-009, MRK-010 are `changed`; `core/labels` stays until M10). Tunables: `colors.orgHighlight`, `orgNumber`, `detectionParamsPreview`, `layout.percentSign` and `numberSeparator` are new; `systemFill`, `systemNumberOnFill`, `orgBar.opacity` and `provisionalOpacity` and the five parameter icons are gone; the size step of `detection.paramLimits` is 0.05 | Owner decisions (DEC-180) | organization viewer, parameter popup |
| 2026-11-28 | ORG-049 (V2-M8 S6) | With exactly one minimum of 0 the preview shows only the limits of the other direction; the test of ORG-049 that expected an empty inner rectangle for the defaults was replaced | Owner decision | `core/detection-params` |
| 2026-11-28 | ORG-026, ORG-027, ORG-029 (V2-M8 S6) | The two highlight switches are one choice "Highlight" (nothing, systems, vertical-space bars); numbers have one color. `colors.orgNumber.onHighlight` is gone. `org-display.store.spec`, `organization-display.spec`, `system-labels.spec` and the E2E spec `organization-display` were changed to match | Owner decision (DEC-180) | settings, organization viewer |
| 2026-11-28 | Tests (V2-M8 S6) | Approved with the plan: `detection-tool.spec`, `system-fill.spec`, `system-labels.spec`, `organization-display.spec`, `bars-tint.spec` and `css-vars.spec` rewritten to the new behavior; E2E specs `detection-rerun`, `organization-display`, `organization-marks` and `v1-migration` updated. In `core/fixtures/detection-rerun.cases` the limits got a precision and WP06 expects 154 dpi to stay 154 (was 150), since any whole number can be typed | Owner decision (DEC-180) | unit and E2E specs |
| 2026-11-28 | DET-025 | The choice of the detection tool has no cancel button any more | Owner: it closes like every other menu, by a tap elsewhere or Back | `detection-choice`, `detection-tool` spec, `detection-rerun` E2E |
| 2026-11-28 | UIX-014 | After a long press by touch the tooltip stays for `T:layout.tooltipTouchLingerMs` (3000 ms) after release, or until the next touch | Owner: on mobile devices it vanished too soon to be read | `tooltip.directive`, `tunables`, `tooltip` spec |
| 2026-11-28 | DET-025 | The choice of the detection tool shows the current page first, then all pages | Owner request | `detection-choice`, `detection-tool` spec |
| 2026-12-01 | ORG-032 | During detection the page counter is `x / p+ / n`, with the number of pages at the end; compact layouts leave that number out | Owner request | `core/indicator`, `bottom-bar` |
| 2026-12-01 | DET-025; DET-029 → DET-038; SAV-020 (+2 `v2` IDs) | The choice has a cancel button again, now cancelling a running detection; the choice opens during a run. Skipped pages are saved (DEC-183) | Owner request | detection tool, detection service, metadata |
| 2026-12-01 | FIL-039, FIL-047; SAV-021 (+1 `v2` ID) | The modified marker shows after every detection in every build; closing without saving asks only after a rerun or an edit (DEC-184) | Owner: the marker appeared only with the next change | `save.service`, `core/save-rules` |
| 2026-12-01 | PIP-022 (+1 `v2` ID) | Unused private members and parameters fail the build; rule in `AGENTS.md` (DEC-185) | Owner request | `tsconfig.json`, `core/palm`, `AGENTS.md` and copies |
| 2026-12-01 | Tests (V2-M8 closing changes) | Changed with the rules, approved with the plan: `indicator`, `bottom-bar`, `detection-tool` and `save.service` specs (the DET-029 test and the "detection alone is no change" tests are replaced), `core/fixtures/save-rules.cases` (new input `needsAsking`), E2E `support/detection`, `detection-rerun` and `save-dialogs` | Same | unit and E2E specs |
| 2026-12-04 | UIX-032, UIX-041, FIL-028, FIL-053, NFR-023, NFR-024 | Before V2-M14: new UIX-041 (menus inside the window) and FIL-053 (reorder open files, FIL-028 `changed`); NFR-024 dropped, NFR-023 to the backlog, TST-017 stays; UIX-032 `done` with the existing tooltip test | Owner refinements (DEC-217) | V2-M14, `e2e/tooltips.spec.ts` (test name) |

## V2 changes to V1 requirements

Recorded by V2-M0 S1 (2026-11-20). The V1 text stays in `requirements.md` with status `changed` or `dropped` and a pointer to its V2 successor; it is copied here verbatim as the frozen V1 wording.

| ID | V1 status | V1 text | V2 status | Successor | Milestone |
|---|---|---|---|---|---|
| GEN-002 | v1·done | The Android applicationId and Capacitor appId are `T:identity.appId`. | changed | GEN-011 | V2-M3 |
| GEN-003 | v1-optional·todo | The iOS bundle ID is `T:identity.appId`. | changed | GEN-011 | V2-M3 |
| GEN-009 | v1·done | Every control is an icon from the icon set; visible text is limited to numbers, the version string and error codes. | changed | GEN-013 | V2-M5 |
| I18-002 | v1·done | A second language can be added by adding one translation file, without code changes. v1 ships English only. | changed | I18-003 | V2-M5 |
| FIL-003 | v1·done | Each tab shows the file name, a close icon and a status marker (unsaved dot, error icon, read-only lock icon, needs-re-open icon). | changed | FIL-021 | V2-M6 |
| FIL-004 | v1·done | In expanded layout the tabs are a tab bar; in compact layout one button shows the current tab name and opens the list of all tabs. | changed | FIL-023 | V2-M6 |
| FIL-008 | v1·done | A recent-files list (max `T:resources.recentFilesMax`, newest first) opens from the open-file control; selecting an entry reopens it, or asks to re-pick the file if access is lost. | changed | FIL-026 | V2-M6 |
| FIL-012 | v1·done | After startup the mode is annotation mode, even if the app was closed in presentation mode. | changed | FIL-048 | V2-M16 |
| FIL-016 | v1·done | If a file cannot be written, its tab shows the read-only lock icon and offers "save a copy"; ink, jumps and breaks stay editable in memory. | changed | FIL-039 | V2-M6 |
| SAV-004 | v1·done | The JSON contains: `schemaVersion`, `appVersion`, `pageCount`, detection level, system rectangles per page, jumps, breaks, stops, and optional aspect-ratio overrides per orientation. | changed | SAV-015 | V2-M4 |
| DET-003 | v1·done | A page is rendered to a bitmap at the level's `renderScale`; if width×height exceeds `T:resources.maxCanvasPixels` the scale is reduced to fit. | changed | DET-030 | V2-M8 |
| DET-004 | v1·done | The bitmap is converted to gray and binarized with the adaptive mean threshold (`THRESH_BINARY_INV`, ink = foreground; block size and constant per level, `T:detection.levels`); the bounding rectangle and the pixel area of every 4-connected component are collected. The background component (label 0) is not collected. | changed | DET-033 | V2-M8 |
| DET-013 | v1·done | Three levels `fast`, `standard`, `fine` each define `minSystemWidthRatio`, `fullWidthSystemRatio`, `renderScale`, `adaptiveBlockSize` and `adaptiveC` (`T:detection.levels`); the default is `T:detection.defaultLevel`. `renderScale` is bitmap pixels per PDF point, written as dpi / 72: `fast` 100 dpi, `standard` 150 dpi, `fine` 200 dpi (ASM-09). | changed | DET-030 | V2-M8 |
| DET-014 | v1·done | Organization mode offers a level selector (three icon steps); choosing a level asks for confirmation and then re-runs detection. | changed | DET-030 | V2-M8 |
| DET-016 | v1·done | Organization mode shows detection progress (processing icon, processed/total pages); slide modes show the slide count as "n+" until detection is complete. | changed | ORG-032 | V2-M8 |
| DET-017 | v1·done | Detection pauses while the user interacts (resumes after `T:detection.idleBeforeResumeMs` without input), while the app is hidden, and under battery saver where detectable. | changed | DET-027 | V2-M8 |
| PLY-002 | v1·done | The playing order is generated by this replay: set position = 0 and all arrival counts = 0; repeat: increment the arrival count at the position; if a jump exists with origin = position and pass = arrival count, set position = its target and repeat; otherwise, if position = N stop; otherwise append system position+1 to the order and set position = position+1. | changed | PLY-015 | V2-M4 |
| PLY-003 | v1·done | Pass n of a jump means the n-th arrival at its origin junction, counting the start at junction 0, forward steps and jump arrivals. | changed | PLY-015 | V2-M4 |
| PLY-007 | v1·done | A jump has an integer pass ≥ 1; its origin and its target may be any junction 0..N, and the target differs from the origin. A jump from junction N fires when the end is reached on that pass (D.C. at the end of a piece). | changed | PLY-016 | V2-M4 |
| PLY-012 | v1·done | With no jumps, breaks or stops, the playing order is systems 1..N in print order. | changed | PLY-015 | V2-M4 |
| ORG-003 | v1·done | Zoom: default on open is fit-page; the minimum is fit-page; the maximum is `T:zoom.max` × the fit-width scale; the reset button returns to fit-page; content smaller than the viewport is centered; zoom buttons step by `T:zoom.buttonStep`. | changed | ORG-047 | V2-M13 |
| ORG-010 | v1·done | Bars use `T:colors.orgBar.tint` at `opacity`; a selected junction uses `selectedOpacity`, on both bars of a page change. | changed | ORG-025 | V2-M8 |
| ORG-011 | v1·changed | Each bar shows one compact row with the stop symbol and the break scissors line. The playing-order numbers are not on the bars but on the music systems (ORG-012); jump markers sit on the systems too (ORG-018). There is no numbering toggle. *(Changed after review: the numbers and jump badges moved from the bars to the systems.)* | changed | MRK-001 | V2-M4 |
| ORG-012 | v1·changed | Every music system shows its playing-order numbers (PLY-010), ascending and comma separated ("3, 9"), as a label at the height of the system and horizontally centered on the page. The digits cover `T:layout.systemLabelHeightRatio` of the system height, in the light weight `T:layout.systemLabelFontWeight`, with the color and transparency of the bars (`T:colors.orgBar`). A system that is never played has no label. The bars show no numbers. System numbers in the original PDF order are not shown anywhere. *(Changed after review: formerly the numbers of the system above each bar.)* | changed | ORG-028 | V2-M8 |
| ORG-013 | v1·done | Tapping a bar selects its junction; tapping empty space, Esc or back deselects. Taps in organization mode never navigate. | changed | ORG-025 | V2-M8 |
| ORG-014 | v1·done | A selected junction shows a chip with icons: jump, slide break, stop, delete (delete only if the junction holds an item). | changed | ORG-042 | V2-M10 |
| ORG-015 | v1·done | Jump creation: select the origin, tap the jump icon, all other bars become tappable targets with a hint bar and a cancel icon; page navigation and zoom stay active; tapping a bar creates the jump; Esc or back cancels. | changed | MRK-022 | V2-M10 |
| ORG-016 | v1·changed | After creation a stepper opens to set the pass number (integer ≥ 1). A new jump starts at the number of the existing jumps with the same origin plus one (first jump of a bar 1, second 2, …). *(Changed after review: the default was always 1.)* | changed | MRK-023 | V2-M10 |
| ORG-017 | v1·done | Several jumps may sit on one junction; two jumps with the same origin and pass are allowed (PLY-006). There are no plausibility checks. | changed | MRK-002 | V2-M4 |
| ORG-018 | v1·changed | Jump markers sit on the music systems. The start is at the right edge of the source system (system `origin`), vertically centered, with the jump icon rotated by `T:layout.markerRotationDeg` (the split points toward the end of the PDF); the end is at the left edge of the system after the target junction, vertically centered, with a merge icon (arrows coming from the beginning of the PDF). Both carry the label "<previous> → <next> ×<pass>": the playing-order numbers of the system played just before the jump and the one played right after it (the numbers shown on the systems, ORG-012); a number that does not exist (start or end of the playing order) or a jump that is never reached shows `T:layout.unknownNumber`. Both ends have one color from `T:colors.jumpPalette`; several markers on a system stack from the edge. At junction 0 (no source system) the start and at junction N (no next system) the end sit on the bar of that junction. *(Changed after review: formerly badges on the bars with page·bar labels, then print numbers.)* | changed | MRK-009 | V2-M4 |
| ORG-019 | v1·changed | A long press (`T:layout.longPressMs`) on a jump marker scrolls to the other end of the jump. | changed | MRK-050 | V2-M10 |
| ORG-020 | v1·changed | Tapping a jump marker selects the jump; the chip then offers pass, change target and delete. | changed | MRK-044, MRK-045 | V2-M10 |
| ORG-021 | v1·changed | A marks-list button opens the list of jumps, slide breaks and stops in the order of the final playing order: an item is placed where the playing position first meets it (a jump where it fires, a stop where it ends the order). Items that are never reached follow at the end, dimmed: jumps in creation order, then breaks, then stops. Labels use playing-order numbers: jump "<previous> → <next> ×<pass>" with its color, slide break scissors icon and "<previous> \| <next>", stop the stop icon and "<previous>". Compact layouts show a sheet; expanded layouts show a panel beside the button on the side of the tool strip, which never covers the viewer's scroll bar. Tapping an entry navigates to it and selects it; a swipe to the left or a trash icon deletes it. *(Changed after review.)* | changed | MRK-040, MRK-046, MRK-048, MRK-049 | V2-M10 |
| ORG-022 | v1·done | The break icon toggles a slide break on the selected junction; a break shows as a solid line in `T:colors.breakLine` with a scissors icon at the left edge. | changed | MRK-003 | V2-M4 |
| ORG-023 | v1·done | The stop icon toggles a stop on the selected junction; it shows the stop icon on the bar. | changed | MRK-003 | V2-M4 |
| ORG-024 | v1·done | Deleting a jump, break or stop is immediate and has no undo. | changed | ANN-014 | V2-M7 |
| SLD-009 | v1·done | Filler that overlaps the padded area of a system not on this slide is covered, over the full slide width and the vertical extent of that area, by `T:colors.canvasGrey` at `T:colors.overlayOpacity`. | changed | SLD-029 | V2-M13 |
| SLD-014 | v1·done | The global default ratio is stored per orientation; its first value is the presentation-mode viewport ratio captured at the first presentation entry in that orientation, before that the device screen ratio; rounded to `T:aspectRatio.roundDecimals` and clamped. | changed | SLD-020 | V2-M13 |
| SLD-017 | v1·done | "Show more" and "show less" buttons are in the bottom bar (expanded) or the overflow menu (compact), in annotation mode. | changed | SLD-019 | V2-M13 |
| ANN-001 | v1·done | Tools are pen, highlighter, eraser. The active tool's button has the toggled look (UIX-011). | changed | ANN-031 | V2-M12 |
| ANN-003 | v1·done | Each tool remembers its last color and width index in the preferences store; defaults `T:annotation.defaultPen` and `defaultHighlighter`. | changed | ANN-024 | V2-M11 |
| ANN-004 | v1·done | Pen and highlighter each offer 6 color presets and 3 widths (`T:colors.penPresets`, `highlighterPresets`, `T:annotation.penWidthsPt`, `highlighterWidthsPt`); the highlighter uses opacity `T:annotation.highlighterOpacity` with multiply blending. | changed | ANN-022 | V2-M11 |
| ANN-006 | v1·done | Undo and redo cover added and erased strokes per document, up to `T:annotation.undoDepth` steps, and are cleared when the document closes. | changed | ANN-014 | V2-M7 |
| NAV-002 | v1·done | Keys (`T:keymap`): next = PageDown, ArrowRight, ArrowDown, Space; previous = PageUp, ArrowLeft, ArrowUp, Shift+Space; first = Home; last = End. Keys with Ctrl, Alt or Meta are ignored. | changed | NAV-021 | V2-M7 |
| UIX-001 | v1·done | The modes are organization, annotation and presentation; the current mode is global state. | changed | UIX-025 | V2-M5 |
| UIX-002 | v1·done | A segmented three-icon control switches modes, in the same place in both layouts; the active mode is filled, the others outlined; it is hidden in presentation mode. | changed | UIX-037 | V2-M6 |
| UIX-004 | v1·done | Compact annotation layout: top bar with tab switcher, open-file, mode switch, undo, redo; bottom bar with previous, "slide x of n", next, zoom −, zoom +, zoom reset; one floating button expands to pen, highlighter, eraser; aspect-ratio buttons and the version info sit in the overflow menu. | changed | FIL-021 | V2-M6 |
| UIX-005 | v1·done | Expanded annotation layout: tab bar on top; vertical tool strip on `T:layout.toolStripSide` with pen, highlighter, eraser, undo, redo; popup next to it; the same bottom bar plus the aspect-ratio buttons. | changed | FIL-021 | V2-M6 |
| UIX-006 | v1·done | Organization layout uses the same frame; the tool strip is replaced by level selector, marks-list button and overflow; the bottom bar shows "page x of n", previous, next and zoom buttons. In compact layout the organization controls sit behind one overflow button that opens a sheet. | changed | ORG-042 | V2-M10 |
| UIX-015 | v1·done | An info icon shows the version string (PIP-005) in a small popover. | changed | UIX-035 | V2-M6 |
| FIL-017 | v1·todo | "Save a copy" writes the modified PDF to a new file. _P: web download or save picker; Android document-create intent._ | changed | FIL-037 | V2-M6 |
| SAV-011 | v1·todo | Where the platform allows, saving writes to the same file. _P: web in-place only in Chromium (File System Access); Safari and Firefox offer "save a copy" only._ | changed | FIL-037 | V2-M6 |
| PLT-010 | v1·done | Safari and Firefox have no in-place save; saving offers "save a copy". | changed | FIL-037 | V2-M6 |
| PLT-011 | v1·todo | On every push the E2E suite runs on Chromium, Firefox and WebKit, including Android and iPad/iPhone device profiles. | changed | TST-018 | V2-M18 |
| NFR-009 | v1·done | Inactive tabs release their bitmaps and keep only lightweight document data. | changed | NFR-020 | V2-M6 |
| PIP-001 | v1·changed | Pipeline `lint-test` runs on every push to every branch (not on tag pushes): lint, lint self-test, unit tests and the production build. E2E on three engines runs in the separate workflow `e2e` on every push, one job per Playwright project (nine in parallel), each building for itself; it is temporarily optional: `deploy-web` and `android` do not wait for it (DEC-100). No artifacts are used (free-account storage quota). | changed | PIP-012 | V2-M1 |
| PIP-005 | v1·done | The version string is `git describe --tags --always --long` (checkout with full history), injected at build time and shown in the app (UIX-015). | changed | PIP-018 | V2-M1 |
| PIP-006 | v1·done | Android `versionName` is the version string and `versionCode` is the commit count. | changed | PIP-019 | V2-M1 |
| STY-001 | v1-optional·done | The first pointer event with `pointerType` `pen` sets a persisted flag `stylusSeen`. | dropped | ANN-019 | V2-M11 |
| STY-002 | v1-optional·done | With `stylusSeen`, the pen draws and fingers zoom, pan, tap and swipe but never draw; tap zones and swipes work with a tool active. | changed | ANN-018 | V2-M11 |
| STY-003 | v1-optional·done | A setting "allow finger drawing" in the pen popup (default `T:stylus.allowFingerDrawingDefault`) lets fingers draw even with `stylusSeen`. | dropped | ANN-019 | V2-M11 |
| NAV-004 | v1·done | Auto-repeated key events are ignored (`T:gestures.allowKeyRepeat`). | changed | NAV-029 | V2-M13 |
| UIX-014 | v1·done | Tooltips appear after `T:layout.tooltipHoverDelayMs` hover or `longPressMs` long press. After a long press by touch the tooltip stays for `T:layout.tooltipTouchLingerMs` after release, or until the next touch. | changed | UIX-039 | V2-M13 |
| SLD-010 | v1·done | The slide is fitted (contain) into the available area; remaining area shows canvas grey. Annotation and presentation mode use the same stored aspect ratio. | changed | SLD-021 | V2-M13 |

## V2 requirement map

From the identifiers of `docs/v2-requirements.md` (`R-xxx`, `D-n`, idea `#n`) to the entries of `requirements.md` (V2-M0 S1). An ID may serve several sources; each entry belongs to one V2 milestone (in brackets). V1 IDs marked "unchanged" already state the V2 behavior. "DEC (M0 S2)" = a decision without its own requirement, recorded in `docs/decisions.md`.

| V2 source | Requirement IDs (V2 milestone) |
|---|---|
| R-UX1 | DET-033 (V2-M8), UIX-021 (V2-M5) |
| R-1a | FIL-020 (V2-M6) |
| R-1b | FIL-025 (V2-M6) |
| R-1c | FIL-021 (V2-M6), FIL-022 (V2-M6) |
| R-1d | FIL-022 (V2-M6) |
| R-1e | FIL-023 (V2-M6) |
| R-1f | FIL-024 (V2-M6) |
| R-1g | FIL-025 (V2-M6), FIL-026 (V2-M6) |
| R-1h | FIL-027 (V2-M6) |
| R-1i | FIL-028 (V2-M6) |
| R-1j | FIL-029 (V2-M6), FIL-030 (V2-M6), FIL-001 (V1, unchanged) |
| R-1k | FIL-031 (V2-M6) |
| R-1l | NFR-020 (V2-M6) |
| R-1m | FIL-032 (V2-M6) |
| R-1n | TST-021 (V2-M18) |
| R-2a | STO-008 (V2-M19) |
| R-2b | STO-009 (V2-M19) |
| R-4b | SLD-019 (V2-M13) |
| R-4c | SLD-020 (V2-M13), SLD-021 (V2-M13), SLD-022 (V2-M13) |
| R-5a-d | UIX-029 (V2-M5), UIX-030 (V2-M5) |
| R-6a | ANN-002 (V1, unchanged) |
| R-6b | ANN-020 (V2-M11) |
| R-6c | ARC-004 (V1, unchanged) |
| R-6d | ANN-019 (V2-M11), UIX-023 (V2-M5), UIX-024 (V2-M5) |
| R-6e | UIX-022 (V2-M6) |
| R-7a | ANN-022 (V2-M11) |
| R-7b | ANN-023 (V2-M11) |
| R-7c | ANN-024 (V2-M11) |
| R-7d | ANN-025 (V2-M11) |
| R-7e | ANN-026 (V2-M11) |
| R-7f | ANN-026 (V2-M11) |
| R-7g | ANN-027 (V2-M11) |
| R-8a | GEN-012 (V2-M3), GEN-006 (V1, unchanged) |
| R-8b | EDN-014 (V2-M3), EDN-015 (V2-M3), EDN-016 (V2-M3) |
| R-8c | STO-006 (V2-M19), GEN-005 (V1, unchanged) |
| R-8d | NFR-017 (V2-M1), NFR-018 (V2-M1) |
| R-10a-h | ORG-030 (V2-M8), ORG-031 (V2-M8) |
| R-11a | TST-009 (V2-M1), TST-018 (V2-M18), BKL-022 (device farms: later) |
| R-11b | TST-019 (V2-M18) |
| R-12a | GEN-013 (V2-M5), UIX-025 (V2-M5), BKL-009 (pedal remapping: V3) |
| R-12b | UIX-026 (V2-M5) |
| R-12c | ARC-008 (V2-M1) |
| R-12d | ARC-009 (V2-M3) |
| R-13a | TST-010 (V2-M2) |
| R-13b | TST-011 (V2-M2) |
| R-13c | TST-012 (V2-M2) |
| R-13d | TST-013 (V2-M2), TST-014 (V2-M2) |
| R-13e | TST-015 (V2-M2) |
| R-13f | TST-015 (V2-M2) |
| R-13g | DET-032 (V2-M8), TST-002 (V1, unchanged) |
| R-14a | TST-016 (V2-M2) |
| R-14b | ARC-007 (V2-M1) |
| R-14c | PIP-013 (V2-M1), PIP-014 (V2-M1), PIP-015 (V2-M1) |
| R-15a | PIP-016 (V2-M1) |
| R-15b | PIP-017 (V2-M1) |
| R-16a | PIP-018 (V2-M1) |
| R-16b | PIP-020 (V2-M1) |
| R-16c | PIP-020 (V2-M1) |
| R-16d | PIP-021 (V2-M19), PIP-005 (V1 source of the version, unchanged) |
| R-16e | PIP-020 (V2-M1) |
| R-16f | PIP-019 (V2-M1) |
| R-17a | NAV-025 (V2-M13) |
| R-17b | NAV-025 (V2-M13) |
| R-17c | NAV-026 (V2-M13) |
| R-17d | NAV-027 (V2-M13) |
| R-18a | DET-001 (V1, unchanged) |
| R-18b | DET-023, SAV-005 (V1, unchanged) |
| R-18c | DET-025 (V2-M8), DET-026 (V2-M8) |
| R-18e | DET-027 (V2-M8), DET-028 (V2-M8) |
| R-18f | DET-029 (V2-M8) |
| R-18g | DET-002, DET-019, DET-021, NFR-003 (V1, unchanged) |
| R-19a | DET-030 (V2-M8) |
| R-19b | ORG-042 (V2-M10) |
| R-19c | DET-030 (V2-M8), DET-031 (V2-M8), DET-032 (V2-M8), DET-033 (V2-M8) |
| R-19d | ORG-026 (V2-M8), ORG-027 (V2-M8) |
| R-19f | ORG-042 (V2-M10) |
| R-19g | ORG-025 (V2-M8) |
| R-19i | ORG-028 (V2-M8) |
| R-19j | ORG-029 (V2-M8) |
| R-19m-t | GEN-013 (V2-M5), HNT-001 (V2-M16), HNT-002 (V2-M16), HNT-003 (V2-M16), HNT-004 (V2-M16), HNT-005 (V2-M16), HNT-006 (V2-M16), HNT-007 (V2-M16), HNT-008 (V2-M18) |
| R-20a | SAV-018 (V2-M12), ANN-031 (V2-M12), ANN-045 (V2-M12) |
| R-20b | ANN-032 (V2-M12) |
| R-20c | ANN-033 (V2-M12) |
| R-20g | ANN-043 (V2-M12) |
| R-20h | ANN-044 (V2-M12) |
| R-20i | ANN-021 (V2-M12) |
| R-20j | GEN-013 (V2-M5), ANN-039 (V2-M12), ANN-040 (V2-M12) |
| R-20m | ANN-041 (V2-M12) |
| R-20n | ANN-042 (V2-M12) |
| R-20p | ANN-034 (V2-M12), ANN-035 (V2-M12), ANN-036 (V2-M12) |
| R-21a | EXP-001 (V2-M15), EXP-002 (V2-M15) |
| R-21b | EXP-003 (V2-M15) |
| R-21c | EXP-004 (V2-M15) |
| R-21d | EXP-006 (V2-M15) |
| R-21e | EXP-005 (V2-M15) |
| R-21f | EXP-001 (V2-M15) |
| R-21g | EXP-007 (V2-M15) |
| R-22a | EDN-001 (V2-M3), EDN-002 (V2-M3) |
| R-22b | EDN-003 (V2-M3) |
| R-22c | EDN-004 (V2-M3) |
| R-22d | ORG-048 (V2-M13), EDN-005 (V2-M3) |
| R-22e | EDN-006 (V2-M3), EDN-007 (V2-M3), EDN-008 (V2-M3) |
| R-22g | EDN-010 (V2-M3), STO-001 (V2-M19) |
| R-22h | STO-002 (V2-M19) |
| R-22i | GEN-011 (V2-M3), STO-003 (V2-M19) |
| R-22j | TST-020 (V2-M18), EDN-011 (V2-M3), EDN-012 (V2-M3) |
| R-22k | TST-020 (V2-M18), EDN-013 (V2-M3) |
| R-22l | EDN-009 (V2-M3) |
| R-23a-f | SLD-029 (V2-M13), SLD-008, UIX-009 (V1, unchanged) |
| R-26a | ORG-047 (V2-M13) |
| R-26b | NAV-023 (V2-M13) |
| R-26c | NAV-023 (V2-M13) |
| R-26d | NAV-024 (V2-M13), NAV-017 (V1, unchanged) |
| R-27a | NFR-021 (V2-M14) |
| R-27b | NFR-021 (V2-M14) |
| R-28a | MRK-018 (V2-M10) |
| R-28b | MRK-019 (V2-M10) |
| R-28c | MRK-020 (V2-M10), MRK-021 (V2-M10) |
| R-28d | MRK-022 (V2-M10) |
| R-28e | GEN-013 (V2-M5), MRK-009 (V2-M4), MRK-031 (V2-M10) |
| R-28f | MRK-009 (V2-M4) |
| R-28g | MRK-024 (V2-M10) |
| R-28h | MRK-024 (V2-M10) |
| R-28i | MRK-025 (V2-M10) |
| R-28j | MRK-026 (V2-M10) |
| R-28k | MRK-002 (V2-M4), MRK-003 (V2-M4), MRK-004 (V2-M4), MRK-005 (V2-M4), MRK-006 (V2-M4), MRK-007 (V2-M4) |
| R-28l | MRK-010 (V2-M4), MRK-011 (V2-M4), MRK-032 (V2-M10) |
| R-28m | MRK-027 (V2-M10), MRK-028 (V2-M10) |
| R-28n | ORG-043 (V2-M10), ORG-044 (V2-M10), ORG-045 (V2-M10) |
| R-28o | MRK-019 (V2-M10) |
| R-28p | MRK-029 (V2-M10) |
| R-28q | MRK-029 (V2-M10) |
| R-28r | MRK-030 (V2-M10) |
| R-29 | MRK-007 (V2-M4) |
| R-29a-f | MRK-033 (V2-M10), MRK-034 (V2-M10), MRK-035 (V2-M10) |
| R-30a | MRK-009 (V2-M4) |
| R-30b | MRK-037 (V2-M10) |
| R-30c | MRK-038 (V2-M10) |
| R-30d | MRK-039 (V2-M10) |
| R-30e | MRK-009 (V2-M4) |
| R-30f | FIL-042 (V2-M6) |
| R-30g | FIL-043 (V2-M6) |
| R-30h | MRK-016 (V2-M6), MRK-017 (V2-M6) |
| R-30i | FIL-044 (V2-M6) |
| R-30j | FIL-045 (V2-M6) |
| R-30k | FIL-002 (V1, unchanged) |
| R-32a | STO-004 (V2-M19), STO-005 (V2-M19) |
| R-34a | STO-010 (V2-M19) |
| R-34b | STO-011 (V2-M19) |
| R-34c | STO-012 (V2-M19) |
| R-34d | no requirement (branding decided later by the owner) |
| R-35a | STO-013 (V2-M19) |
| R-36a | ORG-034 (V2-M9), ORG-041 (V2-M9) |
| R-36b | ORG-035 (V2-M9), ORG-036 (V2-M9) |
| R-36c | ORG-037 (V2-M9) |
| R-36d | DET-034 (V2-M8), ORG-039 (V2-M9) |
| R-36h | ORG-038 (V2-M9) |
| R-36i | ORG-040 (V2-M9) |
| R-37a | ORG-032 (V2-M8) |
| R-37b | ORG-032 (V2-M8) |
| R-37c | ORG-033 (V2-M8) |
| R-38a | UIX-031 (V2-M14) |
| R-38b | UIX-031 (V2-M14) |
| R-39b | ORG-047 (V2-M13) |
| R-39c | ORG-048 (V2-M13) |
| R-40a | MRK-040 (V2-M10) |
| R-40b | MRK-041 (V2-M10) |
| R-40c | MRK-042 (V2-M10), MRK-043 (V2-M10) |
| R-44a | PIP-011 (V2-M1), PIP-012 (V2-M1) |
| R-46a | UIX-014 (V1, unchanged) |
| R-46b | UIX-027 (V2-M5) |
| R-46c | UIX-028 (V2-M5) |
| R-46d | UIX-032 (V2-M14) |
| R-47b | I18-003 (V2-M5) |
| R-47g | I18-004 (V2-M5) |
| R-47i | I18-005 (V2-M18), I18-006 (V2-M18), I18-007 (V2-M19) |
| R-52a-c | ANN-028 (V2-M11) |
| R-53a | ANN-029 (V2-M11), ANN-030 (V2-M11) |
| R-53b | ANN-010 (V1, unchanged) |
| R-54a | FIL-033 (V2-M6), FIL-035 (V2-M6) |
| R-54b | FIL-036 (V2-M6), FIL-037 (V2-M6) |
| R-54c | FIL-038 (V2-M6) |
| R-54d | FIL-034 (V2-M6) |
| R-54e | PLT-017 (V2-M18) |
| R-54f | FIL-039 (V2-M6), FIL-040 (V2-M6) |
| R-54h-k | FIL-041 (V2-M6) |
| R-55a | NAV-021 (V2-M7), NAV-022 (V2-M7), ANN-014 (V2-M9), ANN-015 (V2-M7), ANN-016 (V2-M7), ANN-017 (V2-M9) |
| R-57a | PLT-004, PLT-016 (V1, unchanged) |
| R-57b | PLT-004, PLT-016 (V1, unchanged) |
| R-58a | NFR-022 (V2-M14) |
| R-58b | NFR-023 (V2-M14) |
| R-58c | NFR-023 (V2-M14) |
| R-58d | TST-017 (V2-M14) |
| R-58e | NFR-024 (V2-M14) |
| R-59a | MRK-036 (V2-M10) |
| R-60a | SLD-023 (V2-M13) |
| R-60b | SLD-024 (V2-M13), SLD-025 (V2-M13) |
| R-60c | SLD-026 (V2-M13) |
| R-60d | SLD-027 (V2-M13), SLD-028 (V2-M13) |
| R-60e | SLD-023 (V2-M13) |
| R-61 | ORG-046 (V2-M12) |
| D-1 | FIL-041 (V2-M6), MRK-012 (V2-M4), FIL-002 (V1, unchanged); DEC (M0 S2) |
| D-2 | DEC (M0 S2); values set in the implementing milestone |
| D-3 | I18-007 (V2-M19), DEC (M0 S2) |
| D-4 | STO-002 (V2-M19), STO-005 (V2-M19), DEC (M0 S2) |
| D-5 | FIL-035 (V2-M6) |
| D-6 | FIL-046 (V2-M6), FIL-047 (V2-M6), FIL-006 (V1, unchanged) |
| D-7 | EDN-008 (V2-M3), EDN-014 (V2-M3), DEC (M0 S2) |
| D-8 | MRK-017 (V2-M6) |
| D-9 | EDN-015 (V2-M3) |
| D-10 | MRK-008 (V2-M4), MRK-010 (V2-M4), MRK-023 (V2-M10) |
| D-11 | ORG-042 (V2-M10) |
| D-12 | ORG-028 (V2-M8), MRK-009 (V2-M4), MRK-010 (V2-M4) |
| D-13 | PLY-015 (V2-M4), MRK-006 (V2-M4) |
| D-14 | MRK-040 (V2-M10) |
| D-15 | DET-030 (V2-M8), DET-031 (V2-M8) |
| D-16 | DET-027 (V2-M8), DET-028 (V2-M8) |
| D-17 | ANN-018 (V2-M11), ANN-019 (V2-M11), STY-004 (V1, unchanged) |
| D-18 | SLD-020 (V2-M13), SLD-013, SLD-015 (V1, unchanged) |
| D-19 | UIX-031 (V2-M14) |
| D-20 | FIL-026 (V2-M6) |
| D-21 | ANN-037 (V2-M12), ANN-038 (V2-M12), DEC (M0 S2, Bravura dependency) |
| D-22 | TST-016 (V2-M2) |
| D-23 | TST-009 (V2-M1), TST-019 (V2-M18) |
| D-24 | ANN-017 (V2-M9), MRK-013 (V2-M4), MRK-014 (V2-M4), MRK-015 (V2-M6) |
| D-25 | FIL-048 (V2-M16) |
| D-26 | MRK-011 (V2-M4), MRK-032 (V2-M10) |
| D-27 | ORG-046 (V2-M12) |
| D-28 | DEC (M0 S2); BKL-025 |
| D-29 | DEC (M0 S2); BKL-008 |
| D-30 | DEC (M0 S2); BKL-013 |
| D-31 | SAV-015 (V2-M4), SAV-016 (V2-M4), SAV-017 (V2-M4), PLY-014 (V2-M4), PLY-016 (V2-M4), MRK-001 (V2-M4), MRK-012 (V2-M4), DEC (M0 S2) |
| D-32 | EDN-008 (V2-M3), EDN-011 (V2-M3) |
| #24 | dropped (no requirement) |
| #42 | NFR-019 (V2-M1), STO-007 (V2-M19) |
| #48 | NFR-019 (V2-M1) |
| #49 | PIP-015 (V2-M1) |
| #50 | MRK-036 (V2-M10) |
| #51 | merged into R-58a…e (see those rows) |
| #55 | BKL-025 (V3) |
| #56 | ANN-018 (V2-M11) |
| #57 | PLT-004, PLT-016 (V1, unchanged) |
| #59 | MRK-036 (V2-M10) |
| BKL-008 | V3 (limitations.md) |
| BKL-013 | V3 (limitations.md) |
| BKL-023 | dropped (limitations.md); see D-27 |
| Owner decision (V2-M0 S2) | MRK-044 (V2-M10), MRK-045 (V2-M10), MRK-046 (V2-M10), MRK-047 (V2-M10), MRK-048 (V2-M10), MRK-049 (V2-M10), MRK-050 (V2-M10) |
| Owner decision (V2-M2b, 2026-11-22) | NFR-026 (V2-M2b), NFR-027 (V2-M2b), TST-022 (V2-M2b) |
| Owner decision (V2-M3b, 2026-11-24) | TST-023 (V2-M3b), TST-024 (V2-M3b), TST-025 (V2-M3b), TST-026 (V2-M3b), TST-027 (V2-M3b); TST-015 becomes `changed` when V2-M3b is done |
| Owner decision (V2-M6 preparation, 2026-11-27) | UIX-035 (V2-M6), UIX-036 (V2-M6) |
| Owner decision (V2-M6 S1, 2026-11-27) | UIX-037 (V2-M6), UIX-038 (V2-M6) |
| Owner decision (V2-M6 S2, 2026-11-27) | FIL-049 (V2-M6), FIL-050 (V2-M6) |
| Owner decision (V2-M6 S3, 2026-11-27) | EDN-017 (V2-M6) |
| Owner decision (V2-M6 S4, 2026-11-27) | PLY-017 (V2-M6), FIL-051 (V2-M6), FIL-052 (V2-M6) |
| Owner decision (V2-M8, 2026-11-28) | SAV-019 (V2-M8) |
| Owner decision (V2-M8 S5, 2026-11-28) | DET-036 (V2-M8), NFR-025, NFR-028, DET-035 |
| Owner decision (V2-M8 S6, 2026-11-28) | ORG-049 (V2-M8), MRK-051 (V2-M10), MRK-052 (V2-M10) |
| Owner decision (V2-M13 preparation, 2026-12-04) | SLD-030 (V2-M13), NAV-030 (V2-M13), NAV-031 (V2-M13) |

## V2-M8: detection from a scan's pixels (2026-11-29)

- **DET-037** (new): a page that shows only its scan is detected from the pixels pdf.js decodes, without rendering the page. Faster on the two scans it applies to, and Bassoon page 2 now gives 15 systems in Firefox and WebKit (DEC-181).
- **DET-036, DET-035, NFR-025** adjusted for it. The first look before reading a page has no upper resolution limit any more; it excludes pictures estimated above `T:detection.originalResolution.maxScanPixels`. `maxPageOverhang` is removed.
- **Fixtures changed** (`core/fixtures/scan-resolution.cases.ts`, reason: the new first look): FL03 and FL07 changed their inputs and meaning (a finer scan now qualifies; the upper limit is the picture's size), FL10 and the pixel-route cases PX01 to PX11 are new, the rules gained `maxScanPixels` and lost `maxPageOverhang`.
- **Tests changed** for the new port method `scanImage` (before `pageScan`): `detection-original.spec.ts`, `pdfjs-renderer.scan.spec.ts`; new cases there, in `page-scan.spec.ts` and `scan-resolution.spec.ts`.

## V2-M8: picture handling in libraries (2026-11-30)

- **NFR-028, NFR-025, DET-037** changed: the same pdf.js options in every browser; plain scans are detected and displayed from their samples through OpenCV (DEC-182). New limitation LIM-039.
- **Reviewed count changed** (owner decision, after the split was verified): `IMSLP35622-…-Trumpet.pdf` page 1 from 12 to 13 systems, in `e2e/corpus/expected.json` and in the snapshot of `corpus-schema.spec.ts`.
- **Tests removed** with the WebKit rule: `may-use-image-decoder.spec.ts`, `pdfjs-renderer.image-decoder.spec.ts`; `e2e/webkit-image-decoder.spec.ts` became `e2e/scan-samples.spec.ts`. **Tests changed:** `pdfjs-renderer.scan.spec.ts` and `detection-original.spec.ts` (samples instead of bitmaps), `opencv-detection-engine.spec.ts` (the worker also rasterizes). New: `pdfjs-renderer.source-options.spec.ts`, `working-resolution-renderer.scan-raster.spec.ts`, `picture-pixels.spec.ts`.
- **`e2e/memory.spec.ts`:** Chromium's heap option is passed to Chromium only; WebKit did not start with it, before the test could skip itself. Its checks are unchanged.
- The corpus spec prints a `corpus-fault` line (raster probe counts, console messages) with wrong counts; the diagnosis tool no longer reports `imageDecoder`.


## V2-M10 S1: mark tools replace the bar chip (2026-12-02)

- **ORG-025, ORG-042…045, MRK-018…021** done: marks are created with tools on the ends of systems; bars are display only.
- **Tests removed** with the junction edit functions of `core/edits` and `nextPass` (DEC-191): their cases in `edits.spec.ts` and `fixtures/edits.cases.ts` (the junction view and color cases stay, expected values unchanged) and `jump-pass.spec.ts`. Adding and deleting marks stays covered by `marks.spec.ts`, the new `updateJump` by `mark-tools.spec.ts`.
- **Tests changed** (owner decision, 2026-12-02) only as far as the new calls and controls require: specs of `state/`, `input/`, `features/` and the E2E specs that tapped a bar or the chip; UIX-006 lists the new organization controls.

## V2-M10 S2: jump candidates (2026-12-02)

- **MRK-022…026** done: a half-defined jump highlights the chosen end and offers faded candidates; new Display setting for the fading. MRK-024, MRK-025 and MRK-026 reworded (DEC-192).
- **Test changed:** the S1 case "a rejected target leaves the jump half-defined" now expects no candidate there and a cancel on tap.

## V2-M10 S3: labels, colors, markers (2026-12-02)

- **MRK-029, MRK-030, MRK-033…036, MRK-051, MRK-052** done; **MRK-053** new (gap lines). MRK-051 and ORG-027 reworded (DEC-193).
- **Fixtures replaced** (`core/fixtures/labels.cases.ts`, reason: DEC-180 and MRK-051/052): the cases of the `<file>:<page>:<system>` labels (L01…L18) are replaced by cases of the playing-order labels.
- **Tests replaced** with the code they covered: `jump-markers` (now `mark-markers`), `bar-rows`, the icon rows of `bars-layer`, `mark-labels` (now `core/labels`). E2E specs look for the lines instead of the bar icons; a stop at a page change now shows one line.

## V2-M10: refinements after S3 (2026-12-02)

- **MRK-004** changed to one stop per file; **MRK-003** (stops no longer toggle) and **MRK-051** reworded; **MRK-054, MRK-055** new; **MRK-032, MRK-044…049** done (DEC-194).
- **Fixtures changed** (reason: DEC-194): `marks.cases.ts` A23, A25, A26, A31 (a stop replaces, the start and stop keep their text on their own system); `labels.cases.ts` L07…L09, L15, L16 (numbers of start mark and bookmark).
- **Tests changed:** the marks list selects stops and breaks too; the test helper `toggleStop` removes through `removeMark`.

## V2-M10 S4: cross-file jumps, marks list, visibility (2026-12-02)

- **MRK-027, 028, 031, 037…043, 050** done; MRK-027, 037…041 and 050 reworded (DEC-195).
- **Code and tests moved:** `core/edits` (the junction view) is removed; its cases are now `fixtures/position-input.cases.ts`, tested with `mark-positions` and `mark-markers`. Specs read `positionInput()` instead of `marks()`.
- **Expected values changed** (reason: the replay now takes a jump into another file as the end of the order): such a jump appears in the replay input as an exit, and its label shows the number before it instead of "–".

## V2-M10: mark controls beside the chip (2026-12-03)

- **MRK-056** new (owner request): the controls of a selected mark open beside its tapped chip instead of at the right of its system.
- **MRK-057** new (owner request): the chip fill is slightly transparent, the degree in the tunables.
- **MRK-029 fixed** (found by the E2E run): the hint of a half-defined jump took its own row, which shrank the viewer and rescaled the fit-page view. It floats over the viewer now (formerly ORG-015: its own row).
- **MRK-058** new (owner request): the active mark tool takes the color of its next mark. The jump and bookmark palettes hold one color each (the cycling stays), jumps orange so that no other mark shares their color; start, stop and slide break chips and lines already shared one color each.

## Unused and empty translation keys (2026-12-03, owner request)

- **PIP-023** new: lint fails on unused, missing and empty translation keys. Unused and empty keys are removed from all seven files.
- The detection parameter names and "Reset all settings" have no tooltip any more; their visible texts name the controls and number fields.
- **Tests changed:** an icon no longer needs a name and a tooltip by being an icon (the GEN-010 case in `icons.spec` is removed, the UIX-029 case checks written label keys only); specs find the reset button by its visible text; the long-tooltip E2E case uses the organization tools button.

## V2-M11 S1: pen and finger (2026-12-03)

- ANN-018 and ANN-019 `done` (the STY rows above); new **NAV-028**: two fingers zoom and pan organization mode.
- The annotation-mode pan during a pinch, planned in NAV-023 (V2-M13), is built already; NAV-023 and NAV-024 stay with V2-M13 (DEC-196).
- **Tests changed (owner approved beyond the milestone's list):** policy fixtures PP01–PP08, PP12, PP15 lose the removed fields, PP09–PP11, PP13, PP14 and PP16 are removed; `pointer-input.spec` (the stylus cases, and the NAV-014 two-pointer case now expects a pan too); `stylus.store.spec`; the two finger-toggle cases of `tool-popup.spec`; `e2e/stylus.spec` is now `e2e/pen-finger.spec`.

## V2-M11 S2: thickness and cursor (2026-12-03)

- ANN-022 to ANN-027 `done` (DEC-197).
- **Tests changed (owner approved; the milestone lists changes for S1 only):** `tool-settings.store.spec` and `tool-popup.spec` (thickness instead of the three presets), the highlighter width in `ink-input.spec`, the width picking in `e2e/ink.spec` (its reload case now names ANN-024) and `e2e/web-storage.spec`.

## V2-M11 S3: color chooser and highlighter (2026-12-03)

- ANN-020 and ANN-028 `done` (DEC-198): two sliders change a palette color of the pen or the highlighter; the highlighter opacity is 0.45.
- ANN-021 moves from V2-M11 to V2-M12; the text is unchanged and the status stays `todo` (owner decision).
- No existing test changed.

## V2-M11 S4: drawing rules, thickness maxima, pen cursor (2026-12-03)

- ANN-026 `changed` → **ANN-046**: the pen cursor is a pencil with a dot of the stroke size; the highlighter keeps circle and crosshair (owner request, DEC-199).
- Tunables `annotation.penWidth.max` 5 → 8, `annotation.highlighterWidth.max` 32 → 28; a stored wider highlighter is lowered when read.
- **Tests changed** (all added earlier in V2-M11): the stage cursor case of `pointer-input.spec`, the ANN-046 names in the cursor and stroke-width specs, and the cursor case of `e2e/thickness.spec`.
- ANN-029 and ANN-030 `done`; V2-M11 is complete apart from ANN-021 (moved to V2-M12).
- Fixed, found by the E2E run: a two-finger pan at a zoom limit changed the zoom (DEC-200). The thickness E2E helper no longer races the disabled button.
- E2E, local, affected specs only (owner): 17 specs on desktop Chromium (86 passed, 1 skipped, 2 failed, then fixed; the 4 specs rerun: 18 passed), 4 smoke specs on the Chromium tablet (11 passed).


## V2-M12 S2: text tool (2026-12-03)

- Text annotations: write, edit, delete by clearing, undo and redo, saved as `/FreeText` and read back (DEC-201, DEC-202). ANN-039…ANN-042 `done`; SAV-018, ANN-021 and ANN-031 stay `todo` until the later steps.
- `PdfWriter.listInk` → `listAnnotations`; `PdfEdits.addText`; `DeviceInfo.visibleBottom` and `onVisibleBottomChange`.
- **Tests changed:** the tool lists of `e2e/shell-controls.spec` and `e2e/settings.spec` (the new tool); `pdf-writer.spec`, `session.store.spec` and the writer fake (the renamed port method, same assertions).
- E2E: `e2e/text.spec.ts` is written and has not run.

## V2-M12 S3: stamps (2026-12-03)

- Stamp tool with a menu of the latest used stamps and the full list, size, cursor preview, undo, saved as `/Stamp` and read back (DEC-203).
- ANN-034, ANN-037, ANN-038 `changed` → ANN-047, ANN-048, ANN-049 (owner). ANN-021, ANN-032, ANN-033, ANN-035, ANN-036, ANN-047…ANN-049 and SAV-018 `done`; ANN-031 stays `todo` until the mover.
- New dev dependency `opentype.js`; new script `npm run build:stamps`; the font and its license in `third_party/bravura/`.
- **Tests changed:** the tool lists of `e2e/shell-controls.spec` and `e2e/settings.spec` (the new tool); `session.store.spec` and the writer fake (`stamps` in the reader's result).
- Initial-bundle budgets raised to 750 kB (warning) and 800 kB (error), DEC-204.
- E2E: `e2e/stamps.spec.ts` is written and has not run.

## V2-M12 S4: moving and erasing texts and stamps (2026-12-03)

- Texts and stamps are moved by dragging them with the text or stamp tool; the eraser removes them too; both are undone in one step (DEC-205).
- ANN-031, ANN-043 `changed` → ANN-050, ANN-051 (owner: no mover tool, strokes are not moved, LIM-047). ANN-044, ANN-045, ANN-050, ANN-051 `done`.
- No existing test changed. E2E: `e2e/move.spec.ts` is written and has not run.

## V2-M12 S5: annotations in organization mode (2026-12-03)

- Strokes, texts and stamps are shown read-only on the pages of organization mode (DEC-206). ORG-046 `done`.
- Milestone: a step S6 (refinements) is added; the E2E run follows it (owner).
- No existing test changed. E2E: `e2e/org-annotations.spec.ts` is written and has not run.

## V2-M12 S6: annotation refinements (2026-12-03)

- Mover tool, move instead of stamping over a stamp, new tool order, 1 to 5 stamp tools, cresc. and decresc. and a reordered stamp list, palette in the text and stamp menus, one switch for the colors, no number field in the text menu (DEC-207).
- ANN-021, ANN-049, ANN-050, ANN-051 `changed` → ANN-056, ANN-058, ANN-053, ANN-052. ANN-052…ANN-058 `done`. LIM-047 lifted; LIM-048.
- Tests of the whole milestone completed: coverage gaps in unit tests and in E2E (pdf.js rendering of a saved copy, touch smoke, free defaults, reset) filled; two round-trip property tests no longer time out under coverage.
- **Tests changed:** see DEC-207 (11).

## V2-M12: selection ring (2026-12-04)

- The selected color and stamp in the tool menus have a thin dark ring in place of the blue one (ANN-059, DEC-208).

## V2-M13 preparation: ratio reset, fit page and fit width (2026-12-04, owner request)

- **SLD-030** (new, `v2`): a button beside the aspect-ratio buttons resets the ratio of the current orientation to the screen value.
- **ORG-047** (still `todo`, made precise): the reset button of organization mode becomes "fit page"; fit width, already planned, is a button of its own beside it.
- **SLD-019** (still `todo`, owner decision): the ratio buttons are on the bottom bar in the expanded layout only; the compact layout keeps all of them behind the More button, because they do not fit a narrow phone. This matches UIX-036, which is unchanged.
- `docs/milestones/V2-M13.md` follows. Documents only, nothing built.

## V2-M13 preparation: held and double triggers (2026-12-04, owner request)

- **NAV-029** (new): in annotation and organization mode a held next or previous trigger repeats; replaces **NAV-004** (`changed`), which now holds for slide mode only.
- **NAV-030, NAV-031** (new): setting "double action goes back" for slide mode, off by default. Owner: the first action waits for the double interval, so no slide shows in between, at the price of a delayed page turn while the setting is on.
- **UIX-039** (new): replaces **UIX-014** (`changed`); the bottom bar previous/next buttons repeat when held and show a tooltip on hover only (owner).
- **NAV-027** (still `todo`): the dead time affects slide mode only; the auto-repeat part moved to NAV-029.
- `docs/milestones/V2-M13.md` follows. Documents only, nothing built.

## V2-M13 S1: ratio reset and page-break modes

- Built: reset button for the slide ratio, the screen ratio as start value, dark strips beside the slide, the highlight after a ratio change, the page-break setting with off, auto and 1 to 4 slides per page (DEC-209).
- **SLD-026** made precise (owner): a slide is one complete fixed part of a page, also on repeats.
- **SLD-010** (`changed`): the area around the slide is dark gray (SLD-021) instead of canvas gray.
- SLD-019…SLD-028 and SLD-030 `done`.
- Tests changed: the SLD-014 tests of `aspect-ratio.service`, `document.slides` and `preferences.store` (replaced or removed), the UIX-018 test of `navigation-handler`, `settings-reset`, the UIX-036 test of `popup-host`; with the owner's approval, the expanded bottom bar list of `e2e/shell-controls.spec` and the bottom right control of `e2e/tooltips.spec`.
- E2E: `e2e/page-break.spec.ts` (new) and a test in `e2e/slides.spec.ts` are written and have not run.

## V2-M13 S2: side fill

- Built: where the slide is narrower than its area on screen, the page content continues beside it (DEC-210).
- **SLD-029** made precise (owner: the strips beside the slide) and `done`; **SLD-021**: dark gray only where no page content continues.
- Margins inside the slide were already undimmed; no existing test changed.
- E2E: `e2e/side-fill.spec.ts` is written and has not run.

## V2-M13 S3: zoom

- Built: organization zoom controls (fit page, fit width, percentage choice), the zoom restore with the restored tabs, and the annotation pinch that keeps the content under the fingers (DEC-211).
- **ORG-047, ORG-048, NAV-024** made precise (owner) and, with **NAV-023**, `done`. ORG-047 now holds the zoom range that ORG-003 had: the maximum is at least 400 %, and on large windows the minimum is 50 %.
- Tests changed with the owner's approval: the clamp fixtures CP1, CP2, CP3 (the pan may be off center) and the call in `view.spec`; the pinch expectations of `pointer-input.spec` (one `Pinch` command); the ORG-003 range test of `org-view.store.spec`, now ORG-047.
- E2E: `e2e/zoom-controls.spec.ts` (new), a test in `e2e/session-restore.spec.ts` and one assertion in `e2e/shell-controls.spec.ts` are written and have not run.

## V2-M13 S4: dead time, held triggers, page skip, number format

- Built: the dead time of slide mode, held next and previous triggers in annotation and organization mode, and the hover-only tooltip of the two bottom bar buttons (DEC-212).
- **NAV-026** made precise (range 0 to 3 s, 0 = off), **NAV-029** made precise (never into another file); with NAV-025, NAV-027 and **UIX-039** `done`.
- **NAV-030, NAV-031** moved to `backlog` (owner: the double action is dropped for now; BKL-026).
- **ORG-050** (new, `done`): the organization view skips no page where several small pages fit above the middle (a defect of S3 found while planning S4).
- **I18-008** (new, `done`, owner): number fields write the decimal separator of the app language. They are text fields now; arrow up and down still step.
- On owner request the dead time, and every other `seconds` setting, has minus and plus buttons; a typed value outside the limits is now moved into them instead of ignored.
- The tunable `gestures.allowKeyRepeat` is removed: the app times the repetition itself.
- Tests changed with the owner's approval: the NAV-004 test of `keyboard-input.spec`, the number setting test of `settings-view.spec` (stepper, then text field), `e2e/tooltips.spec` (the previous button by hover only), and waits for the dead time in `e2e/keyboard-navigation.spec`, `e2e/pointer-navigation.spec` and `e2e/perf/render-profile.spec`.
- E2E: `e2e/slide-triggers.spec.ts` is new.
- E2E run (affected specs): the progress line assertion of `e2e/side-fill.spec.ts` was wrong (no width on the first slide) and is changed with the owner's approval; **SLD-029** is `done`.

## V2-M13 S4: dead time default (owner, after the step)

- **NAV-026**: the default dead time is 1 s instead of 0.5 s. A stored choice stays.
- **I18-008**: a number field shows as many decimals as can be set, so the dead time reads 1.0 or 1,0.
- Tests changed with it: the default in `dead-time.spec`, the written values in `settings-view.spec`.

## V2-M13 S4: organization zoom menu and screen steps (owner, after the step)

- **ORG-047**: the percentage button stands between the zoom buttons and fit page / fit width, carries a small arrow, and its choice opens on it instead of as a panel or sheet. New icon `dropUp`.
- **NAV-032** (new): next and previous move by one screen height where the page is higher than the view; **NAV-005** and **ORG-005** are `changed`.
- Standing rule added to `AGENTS.md`: every menu is anchored at the control that opens it.
- Tests changed with it: where `bottom-bar.spec` and `e2e/zoom-controls.spec` look for the choice.
- E2E (affected specs) passes on desktop Chromium and the tablet `@smoke`; `e2e/session-restore.spec` also looks for the choice at its new place. Under load, a spec that opens a score can run out of time while detection is still working; the two such specs pass with one worker.

## V2-M13 preparation: slide rectangles and anchored menus (2026-12-04, owner request)

- **ORG-051…ORG-055** (new, step S5): slide rectangles on the pages of organization mode and the choice of numbers. **ORG-028** is `changed`.
- **UIX-040** (new, step S6): menus open at their controls; the file list and the large compact sheets are exceptions. The rule in `AGENTS.md` names them.
- `docs/milestones/V2-M13.md` follows. Documents only, nothing built.

## V2-M13 S5: slide rectangles in organization mode

- Built: a rectangle for every slide on the pages, the Display setting "Show slides", and the choice of system numbers, slide numbers or none in place of the "Number systems" switch, whose stored value carries over (DEC-215). **ORG-051…ORG-055** `done`.
- **ORG-056** (new, `done`, owner during the step): coming from annotation mode, organization mode shows the current slide, zoomed so that an area of the slide's size fits the view.
- Owner, during the step: rectangles outline only the systems of a slide (ORG-052); slide numbers 28 pt instead of 14 pt and slightly transparent (ORG-055); annotation and slide mode have one light gray around the slide again; the dark gray, its tunable and `SlideComposition.slideArea` are gone (SLD-021, SLD-029).
- Tests changed with it: `composition.spec` and its wide fixtures, `tile-composition.spec` (the slide-area test removed), `draw-composition.spec`, `slide-view.spec` (the strip-color test removed) and `e2e/side-fill.spec`.
- Tests changed with it (ORG-028 → ORG-055): `org-display.store.spec`, the numbers test of `organization-display.spec`, and the number setting and test name in `e2e/organization-display.spec`.
- E2E: `e2e/slide-frames.spec.ts` is new; it and the changed spec have not run. The `NFR-008` test of `e2e/organization-viewer.spec` now leaves through the settings (owner's OK), because ORG-056 moves the view on coming from annotation mode; not run.

## V2-M13 S6: anchored menus, and the way back to the slides

- The More menu, the mode choice, the recent files and the detection and refine choices open touching their buttons; on compact layouts the organization sheet stays open under a choice (DEC-216, **UIX-040**).
- Owner, during the step: organization mode zooms to the current slide only after the user has moved in the slides (**ORG-056**); "Show slides" is off by default (**ORG-051**).
- **ORG-057** (new, owner during the step): after scrolling, paging or zooming in organization mode, annotation and slide mode show the first slide with the first system in view.
- Tests changed with it: `popup-host.spec`, `bottom-bar.spec`, `org-display.store.spec`, `organization-display.spec`, and in E2E `files`, `icons`, `shell-controls`, `tooltips`, `page-break` and `slide-frames`.
- E2E: `anchored-menus.spec.ts` is new. Fixed with the owner's OK after the run: `drawing.spec` (ANN-010 starts on grey beyond the page, since the page continues beside the slide, SLD-029), `i18n-fit.spec` (waits for the mode choice to close), `zoom-controls.spec` (waits for detection to finish) and a count read too early in `slide-frames.spec`.
| 2026-12-05 | UIX-031, UIX-042, UIX-043 | UIX-031 becomes `changed`: organization mode shows no vertical scroll bar (UIX-042). New UIX-043: the browser's context menu opens in text fields only | Owner (V2-M14 S3) | `organization-viewer`, `app-shell`, `e2e/scrollbar.spec`, `e2e/context-menu.spec` |
| 2026-12-05 | UIX-041 | A panel beside the tool strip opens downward from its control, upward where there is too little room; menus and panels are limited to the room at their control | Owner (V2-M14 S4) | `core/tooltip-position`, `anchored-menu.directive`, `popup-host`, `e2e/menus-in-window.spec` |
| 2026-12-05 | FIL-053 | New tunables `layout.dragScrollEdgePx` and `layout.dragScrollPxPerFrame`: a file dragged near the top or bottom of the list scrolls it | V2-M14 S5 | `file-reorder.directive`, `session.store`, `e2e/file-reorder.spec` |
| 2026-12-05 | UIX-044, UIX-045, UIX-046 | New: Angular Material wherever possible, one theme, app-independent UI in its own layer. New milestone V2-M15b (`v1.15.1`), which also changes or drops the requirements that only describe library behaviour (its sections 6 and 9) | Owner: standard components, and a template for future apps (DEC-222) | `docs/milestones/V2-M15b.md`; no code yet |
| 2026-12-05 | UIX-007, UIX-011, UIX-012, UIX-027, UIX-028, UIX-032, UIX-039, UIX-047, UIX-048, UIX-049 | V2-M15b S2: buttons, toggles and tooltips are Material's. UIX-007, 011, 039 changed → UIX-047, 048, 049; UIX-012, 027, 028, 032 dropped. Esc closes a shown tooltip first; tooltips keep their dark colours | Owner: standard components (DEC-222), Esc and colours 2026-12-05 | `ui/`, bars, all buttons; DEC-228…230 |
| 2026-12-05 | EXP-001, EXP-002, EXP-003, EXP-008, EXP-009, EDN-018, EDN-019 | No flattening (EXP-001 `dropped`); the document itself is sent (EXP-002 → EXP-008) through the share sheet, which also saves locally (EXP-003 → EXP-009). Reading the embedded app data becomes a switch, off in free and web (EDN-018); EDN-019 will replace EDN-017 | Owner refinements before V2-M15 (DEC-223) | `docs/milestones/V2-M15.md`; no code yet |
| 2026-12-05 | EDN-017, EDN-018, EDN-019, DET-023, SAV-005 | Built: switch `readMetadata`, off in free and web. EDN-017 → EDN-019. DET-023 and SAV-005 apply only where the switch is on; MRK-017 is unchanged (marks made in the session). A feature file that saves or sends without it fails the check | Owner (DEC-223, V2-M15 S1) | `session.store`, `features-check`, `cross-file-state.spec`, `e2e/free-edition.spec`, `e2e/cross-file.spec` |
| 2026-12-05 | FIL-021, FIL-054 | File entry and list rows: name, close icon, markers, then the new send icon; the narrow top bar has neither icon. "Send to" is built for Android (EXP-004…009 stay `todo` until the device check and part B) | Owner (V2-M15 S2, DEC-224) | `file-item`, `session.store`, `cap-send-file`, `DocumentAccessPlugin`, `SaveToDeviceActivity` |
| 2026-12-05 | UIX-013, UIX-040, UIX-041, UIX-050 | Menus, popups and sheets are Material's and the CDK's; compact sheets stand at the bottom edge over the bottom bar; placement is the library's | V2-M15b S3a, DEC-231 | `ui/menu`, `ui/popover`, `ui/sheet`, `popup-host`; E2E `overlays` |
| 2026-12-05 | UIX-033, UIX-051 | The compact annotation tools are a sheet; with a tool active the floating button switches it off first; a pick closes the sheet | Owner review of S3a | `tool-area`, `popup-host` |
| 2026-12-05 | UIX-025, UIX-037, UIX-052 | The narrow top bar has one menu with the three modes and the settings, with names | Owner review: the mode menu did not look good | `mode-switch`, `top-bar` |
| 2026-12-05 | DET-025, DET-038, DET-039 | Two detection buttons instead of one with a choice; the running one cancels | Owner review: the menu covered the tool strip | `detection-tool` |
| 2026-12-05 | UIX-047 | Tool buttons have no outline | Owner review | `ui/theme` |

| 2026-12-05 | FIL-055 | The file name is a button, tonal for the current file; the close icon stands left of it; it fills the room between the icons | V2-M15b S3b; owner review | `file-item` |
| 2026-12-05 | FIL-056 | Hovering a shortened name shows it whole in a tooltip, over several lines where needed | Owner request | `file-item`, `ui/theme` |
| 2026-12-05 | FIL-053 | Reordering is CDK drag and drop: a held row lifts only once it moves | V2-M15b S3b; owner decision | `file-list` |
| 2026-12-05 | ANN-059, ANN-060 | The chosen colour in a tool menu has a check mark on a larger circle instead of a thin ring; the chosen stamp has Material's selected box | V2-M15b S3c; owner decision | `color-palette`, `stamp-popup`, `tunables.layout.swatchDotPx` |
| 2026-12-05 | MRK-042, MRK-059, ORG-021 | The marks list has no swipe-to-delete | V2-M15b S3c; Material list | `mark-list`, tunable `markListSwipeMinPx` removed |
| 2026-12-05 | UIX-053 | On small screens the floating button shows that an annotation tool is active, in the tool's colour | Owner report | `tool-area`, `tool-button` |
| 2026-12-05 | ANN-061 | In a bottom sheet the full stamp list uses the sheet's width, with as many columns as fit, instead of five | Owner review | `stamp-popup`, `popup-host` |
| 2026-12-05 | FIL-057 | The notices about a read-only file and about referenced files are snackbars below the top bar | V2-M15b S4a; owner decision | `ui/notice`, `save-notice`, `cross-file-notice`, `ui/theme` |
| 2026-12-05 | FIL-036, FIL-049, DET-014, ORG-041, UIX-023 | The questions are Material dialogs; their buttons are Material buttons and checkboxes | V2-M15b S4a | `ui/confirm-dialog`, the four dialogs, tunables `saveDialogWidthPx` and `dialogRadiusPx` removed |
| 2026-12-05 | UIX-026, DET-030, ORG-016, MRK-032 | Settings have slide toggles and outlined selects; numbers and mark texts have Material fields; controls on a page are cards | V2-M15b S4b | `ui/settings-page`, `ui/number-stepper`, organization controls |
| 2026-12-05 | UIX-020, DET-016, FIL-055, SLD-007, MRK-022 | Spinners replace the hourglass; the progress line is a Material progress bar above the safe area; the hint is a Material toolbar | V2-M15b S4b | `presentation-view`, `organization-viewer`, `slide-view`, `file-item`, `ui/theme` |
| 2026-12-05 | NAV-033 | Ctrl/Cmd with plus or minus zooms one step and with 0 returns to fit, as in other PDF viewers | Owner request | `keyboard-input`, `navigation-handler`, tunables `keymap` |
| 2026-12-05 | UIX-054, ORG-058 | Narrow windows have no zoom in and out buttons, and annotation mode there no fit-page button | Owner request | `bottom-bar` |
| 2026-12-05 | UIX-006 | The floating button of the organization tools shows a gear | Owner request | tunables `icons.orgTools` |
| 2026-12-05 | ORG-058 | Fit page and fit width are entries of the zoom menu, above the percentages, instead of buttons | Owner request | `bottom-bar`, translations |
| 2026-12-05 | UIX-055, NAV-034 | Annotation mode has the zoom menu of organization mode; its zoom range reaches every percentage | Owner request | `bottom-bar`, `slide-nav.store` |
| 2026-12-05 | SLD-031 | Ratio buttons left of the zoom controls; new icon and arrow for their compact button | Owner request | `bottom-bar`, translations, icons |
| 2026-12-05 | UIX-056 | The compact page and slide slider opens above the bottom bar | Owner request | `bottom-bar`, `popup-host` |
| 2026-12-05 | UIX-042 | No horizontal scroll bar where the pages fit | Owner report | `org-view.store`, `organization-viewer` |
| 2026-12-05 | ORG-059 | Organization tools in three separated groups; the marks list leads the marks group | Owner request | `tool-area`, `popup-host` |
| 2026-12-05 | UIX-020 | Slide mode progress line twice as high (6 px) and in a lighter, brighter green (`#2ECC40`) | Owner request | `tunables` |
| 2026-12-05 | TST-028…TST-032, UIX-044, UIX-045 | Rules for worthwhile tests; test audit added to V2-M15b S6; UIX-044 and UIX-045 dropped | Owner request | documents only |
| 2026-12-05 | TST-028…TST-032 | Unit test audit: tests of retired IDs renamed to their successors, duplicate and presentation tests removed, logic specs run in node | V2-M15b S6a | specs, `vitest.config.ts` |
| 2026-12-05 | TST-028…TST-032 | E2E audit: tests of retired IDs, presentation and unit-proved behaviour removed, tests on the same score merged; `npm run lint` fails on a test that names only retired IDs; the five requirements are `done` | V2-M15b S6b | `e2e/`, `scripts/check-traceability.mjs`, `scripts/lint-selftest.mjs`, traceability |
| 2026-12-05 | UIX-046 | `done`. Cleanup after the Material migration: unused icons, members and a CSS variable removed; tunables renamed (`reorderAnimationMs`, `sampleRadiusPx`, `gapPx`); `docs/template/`; Material Symbols in the notices | V2-M15b S6c | `config/tunables`, `ui/`, docs |
| 2026-12-05 | FIL-057, FIL-023, I18-006, UIX-016 | Fixes: a notice takes pointer events only itself; the file list closes for good with the last file; settings choice fields and notice actions fit long texts | V2-M15b S6c E2E | `ui/theme`, `file-bar`, `settings-page`, `notice.css` |
| 2026-12-06 | NFR-016 | Budget `openToFirstSlideMs` raised from 8000 to 10000 ms (owner decision): the overnight run measured 8043 ms for the largest real PDF | V2-M15b S6c E2E | `src/config/tunables.ts` |
| 2026-12-19 | NFR-016 | Budget `openToFirstSlideMs` raised from 10000 to 12500 ms (owner decision): the resilience run measured 10433 and 12037 ms for the largest real PDF and 10066 and 10180 ms for the sonatas, twice each | V2-M18 S3 | `src/config/tunables.ts` |
| 2026-12-06 | UIX-057…UIX-064, UIX-035 | V2-M16 gets two steps: settings page reworked (menu icon and divider, narrow layout, web-page look, four sections, title with reset) and help and info pages (edition "pro", what free/web lack); the version moves to the info page; translations become S4 | Owner request, DEC-240 | V2-M16 |
| 2026-12-06 | HNT-001, HNT-002, HNT-004…HNT-007, HNT-009, HNT-010, EDN-005, EDN-014 | Hints show once per app version and can be cancelled; the hint memory is the one key free and web keep between starts (amends EDN-005 and EDN-014); the placement function in `core/` is dropped for the library's placement | Owner request, DEC-241 | V2-M16 S1 |
| 2026-12-06 | HNT-001, HNT-003, HNT-007, HNT-008, HNT-011, FIL-012, FIL-048 | Ten hints (none for the detected systems), the app starts in organization mode, no ring but a hovered look for a single button, a free margin to the window border | Owner request, DEC-241 (6) | V2-M16 S1 |
| 2026-12-06 | UIX-026 (text), UIX-057…UIX-061 | The settings have four sections by mode (general, organization, annotation, slide mode) instead of General, Display, Slide mode and Files; title with the reset button; white column on grey; divider in the narrow menu; tunable `layout.settingsMaxWidthPx` renamed `layout.pageMaxWidthPx` | Owner request, V2-M16 S2 | V2-M16 S2 |
| 2026-12-06 | MRK-025, NAV-026, FIL-058, UIX-035, UIX-065 | The candidate fading is a tunable, no longer a setting; two dead times (touch 0 s, other input 1 s); new setting "Overwrite files without asking" (off; switched on by "do not ask again" for all files; disabled with `persistFileChoices`); settings in two columns with equal narrow dropdowns; the version leaves the settings (comes back in S3) | Owner request, V2-M16 S2 | V2-M16 S2 |
| 2026-12-06 | HNT-004, HNT-005, EDN-005, EDN-014 | "Show hints" is stored and configurable in every edition (the one such setting): a new version switches it on, seeing all hints switches it off, the user can switch it on to see them all again | Owner request, DEC-241 | V2-M16 S1 |
| 2026-12-06 | HNT-002, HNT-004, HNT-005 | While "Show hints" is on, every app start shows all hints; only the version is stored, not what was seen | Owner request, DEC-241 | V2-M16 S1 |
| 2026-12-06 | HNT-001, HNT-004, HNT-011 | A change of "Show hints" takes effect at the next complete start; bubbles in the pale primary colour with an x/n counter; the explained control gets a pulsing ring | Owner request | V2-M16 S1 |
| 2026-12-06 | HNT-004, EDN-019 | Feature switch `firstRunHints` (true in both feature files) for the hints and their keys; a "Show hints" the user switched on does not go off by itself | Owner request, DEC-241 | V2-M16 S1 |
| 2026-12-06 | UIX-062, UIX-063, UIX-064, UIX-057, UIX-025 | Help and info pages opened like settings (top bar and menu entries); help with closed expansion panels, info with version, edition and what pro adds; the settings entry is a gear, the narrow menu button keeps the three lines | Owner request | V2-M16 S3 |
| 2026-12-07 | HNT-001, HNT-007 | The hints of the floating tool buttons stand above them; in a two-column tool strip a hint stands beside the strip; the jump and break tool look hovered under their hint | The overlap test found bubbles over controls on phones and in low windows | V2-M16 |
| 2026-12-07 | I18-005, I18-006, HNT-008, PLT-017, TST-018…TST-021, UIX-067…UIX-073, ORG-060…ORG-064, DET-040, ANN-062, SLD-032, SLD-033, MRK-060, NAV-035, HNT-015 | V2-M17 is the layout restructuring (new IDs, `todo`); hardening moves to V2-M18 with the translations as its first step; V2-M19 gets a color theme step. The requirements replaced by the new ones are marked in the step of V2-M17 that changes the behavior | Owner request, DEC-242 | V2-M16…V2-M19 |
| 2026-12-07 | SLD-022, SLD-023, SLD-030…SLD-034, SAV-021, SAV-022, UIX-036, HNT-001 | The slide ratio and the slides per page move into the Document area and into the file (schema 4: expected values of the metadata fixtures changed from 3 to 4, the "newer version" cases from 4 to 5). The ratio is a number field between higher and wider; the outline of a change is on the page, without a number, for 3 s; the breaks made by the slides per page show on the pages; the ratio hint is gone. The aspect-ratio step cases now run against `nextStep` (`stepAspectRatio` removed, values unchanged) | Owner requests, V2-M17 S2 | V2-M17 S2 |
| 2026-12-07 | ORG-026…ORG-029, ORG-051…ORG-055, ORG-060…ORG-065, SLD-028, SLD-034, SLD-035, MRK-060, DET-021, UIX-074 | The Document area gets boxes for highlighting and numbering systems or slides and for showing marks; the settings "Highlight", "Show slides" and "Page numbers", the gap highlight, the slide outlines, the provisional bars and the settings section Organization are gone. Slides and systems are filled in two alternating colors; mark areas are gradients. Automatic slide breaks have no chip, and manual ones apply with n slides per page (page-break fixture PB27 changed). Jump candidates stay grey; while marks are placed nothing is filled (ORG-066). A format change previews the highlighted slides for a time instead of switching them on (ORG-063) | Owner requests, V2-M17 S3 | V2-M17 S3 |
| 2026-12-07 | ANN-062, ORG-067, ORG-007, ORG-046, ANN-007, ANN-015, ANN-016, NAV-028, UIX-033, LIM-016 | The drawing tools work on the pages of organization mode, with their own strip on the right and one undo history per file (undo and redo in both strips on wide layouts). With a tool the page is clean and one finger draws without moving it | Owner requests, V2-M17 S4, DEC-246 | V2-M17 S4 |
| 2026-12-07 | UIX-042 | Organization mode has no horizontal scroll bar either; the E2E expectations on the bars changed | Owner request | V2-M17 S4 |
| 2026-12-07 | UIX-056 | A panel beside a tool strip always opens on the side of the document; the settings of the drawing tools opened over the open sidenav | Owner request | V2-M17 S4 |
| 2026-12-07 | UIX-069, UIX-071, ORG-064, DET-040, ORG-032, DET-039, ANN-053, HNT-001 | A tool strip higher than the window slides by drag, finger or wheel; the two-column strip is gone. The compact tool button is at the bottom right. The spinners on the pages are green; a green spinner circles the icon of the running detection button instead of the crossed-out icon. The page counter stays "x / n"; the rail of the page slider (compact: a line above the bottom bar), in the green of the full screen progress line, shows the detection of all pages and stays full for 1 s afterwards. The hint of the detection progress names the bar; the E2E helpers read the spinner instead of the counter | Owner requests, V2-M17 S5, DEC-247 | V2-M17 S5 |
| 2026-12-07 | UIX-067, UIX-070 (done); UIX-077 (changed); SLD-016, SLD-018, NAV-012, NAV-020, NAV-023, NAV-024, NAV-034, UIX-055, MRK-027 (dropped); FIL-048, ORG-056, ORG-057, NAV-006, NAV-009, NAV-015, NAV-029, SLD-029, HNT-001, HNT-014 and others (amended) | Annotation mode removed: two modes, a Full screen button in the bottom bar, every file opens on the pages | Drawing works on the pages since V2-M17 S4; owner decisions, DEC-248 | V2-M17 S6 |
| 2026-12-07 | NAV-035 (done) | Slide changes in full screen mode are animated: a setting chooses none, sideways or page turn (default), 0.3 s; none with reduced motion | V2-M17 S7, DEC-249 | V2-M17 S7 |
| 2026-12-07 | UIX-072 (done); UIX-068 (amended) | Privacy note per edition in the Info area. The sidenav title is the app icon and name with edition and version. The web app calls itself Web, not free (UIX-076). Formal address in every language (I18-009, new). The settings have two sections, General and Full screen, in a fixed order, with short names, explanations below them and full-width dropdowns (UIX-074). Units stand close to their numbers, also in the detection parameters (DET-030). The sidenav beside the app is about 15% narrower (UIX-068). The free app drops the references to opened files at its start (EDN-005) | V2-M17 S8, DEC-250 | V2-M17 S8 |
| 2026-12-07 | HNT-015 (done); HNT-007, NFR-007, NFR-021, ANN-009, UIX-068, FIL-057 (amended); ANN-010 (dropped) | Hint bubbles point at their control with a triangle. Hint and help texts describe the sidebar, the tool strips and the two modes. NFR-007 and NFR-021 no longer name zoomed slides, gone since S6. The drawing tools work on pages only: the handling of slide layouts in their input is removed with its tests. The sidenav of wide windows is remembered, in pro also between app starts. Strokes drawn with a mouse are no longer lost after an earlier drag had selected the page. Notices stand beside the tool strip and no longer cover the drawing tools; the stamp tools and dead times fit narrow settings; the animation setting is called "Animation" | V2-M17 S9, DEC-251 | V2-M17 S9 |
| 2026-12-07 | ORG-056 (amended) | Returning from full screen never zooms past fit-width: the whole width of the pages stays visible, also when the window changes its size right after | owner request, DEC-252 | V2-M17 |
| 2026-12-07 | UIX-067 (amended) | F11 enters and leaves full screen mode | owner request | V2-M17 |
| 2026-12-07 | ORG-056, ORG-057 (amended) | Changing between the modes keeps the place: returning puts the first system of the slide at the top (centred, the end of the slide before showed and could be picked on the way back); a view without a system takes the closest one; a repeat keeps its pass | owner report, DEC-253 | V2-M17 |
| 2026-12-08 | NAV-038 (new); PLT-007 (amended) | With an editing tool active, Android Back and Backspace undo that tool's steps one by one | owner request, DEC-254 | V2-M17 |
| 2026-12-08 | UIX-070 (amended) | "Full screen" is a floating button at the bottom right over the pages, no longer in the bottom bar. The bar keeps some room at its right end | owner request | V2-M17 |
| 2026-12-08 | ORG-056, ORG-057 (amended) | Without a slide turn the pages come back to exactly where they were; a position set during layout is no longer overwritten by the one before; the place is applied again when the view changes its size; a view past the detected pages keeps the slide | owner report, DEC-254 | V2-M17 |
| 2026-12-08 | UIX-068, HNT-009 | Fixed: the sidenav title icon is built into the app (it showed as a broken image on Android); "close all" of the hints closed only one when pressed for longer than a frame. The number fields are narrower | owner request, GitHub E2E, DEC-254 | V2-M17 |
| 2026-12-08 | UIX-068, NAV-036, NAV-037 (amended) | The sidebar lies over the app and starts closed at every width, on larger windows as wide as before; its open state is no longer remembered. The title icon comes from a file that is in the repository | owner request, DEC-254 | V2-M17 |
| 2026-12-08 | ORG-058 (amended) | Fit page and fit width are at the bottom of the zoom menu, below the percentages | owner request | V2-M17 |
| 2026-12-08 | UIX-070, ANN-055 (amended) | Both floating buttons always show, disabled without a file, with larger icons; the jump tool icon is turned as on the chips; up to 8 stamp tools | owner request | V2-M17 |
| 2026-12-08 | GEN-010 (texts) | Wording: a slide is a "music sheet" (short "sheet"; German "Notenblatt", "Blatt"), a document a "music book" ("Notenheft"), detecting systems is "finding music systems". Requirement texts and code keep slide, document and detection | owner request | V2-M17 |
| 2026-12-08 | DET-032 (amended) | By default a system is between 2 % and 50 % of the page high | owner request, DEC-254 | V2-M17 |
| 2026-12-15 | ANN-046, ANN-036 (amended) | The drawing cursors and the stroke preview lie in front of all layers of the pages | owner request | V2-M18 refinements |
| 2026-12-15 | SLD-036 (new), SLD-009 (amended) | The dimming lies above the ink in full screen mode (own canvas), also in the picture of the page turn | owner request | V2-M18 refinements |
| 2026-12-15 | ORG-002 (amended) | Tiles of a page start nearest to the viewport first, so that scrolling back is as ready as scrolling forward; the number of pages around is unchanged and equal for both sides | owner request | V2-M18 refinements |
| 2026-12-15 | SLD-008 (amended), SLD-037 (new), SLD-009, ANN-012 (amended) | Space above and below a slide shows the neighboring slides in playing order, dimmed; PDF areas only before the first and after the last slide; ink is placed only where its content is shown | owner request | V2-M18 refinements |
| 2026-12-15 | SLD-037 (changed), SLD-038 (new), SLD-021 (amended) | Neighbor fill: where the adjacent system is on the same page, the page continues as for the slide, else the regions of the neighboring slides; the picture fills the stage height too (wide ratios), so the space is always filled where there is material | owner review of the first version | V2-M18 refinements |
| 2026-12-15 | SLD-037 (amended) | The page continues into the space only where the system played before/after is the print neighbor; after a jump the neighboring slide's system is shown | owner review: the playing order was not respected | V2-M18 refinements |
| 2026-12-17 | MRK-064 (new) | A long press (or right click) on the bookmark, start, stop, jump or slide break tool opens the marks list filtered to that kind; nothing opens without such a mark | owner request | V2-M18 refinements |
| 2026-12-17 | UIX-022 (amended) | A right click is the desktop equivalent of a long press (not for the previous and next buttons, whose hold repeats) | owner request | V2-M18 refinements |
| 2026-12-17 | ORG-068 (new) | The page slider shows a tick in the bookmark's color at every page that holds a bookmark (not in the popup slider of compact layouts) | owner request | V2-M18 refinements |
| 2026-12-17 | FIL-058 (amended) | Switching "Overwrite without asking" off asks again for every file; the stored `all` of before the setting existed no longer switches it on again at every start | owner report from the Android app | V2-M18 refinements |
| 2026-12-17 | NAV-026 (amended) | The dead times are "Keys, pedal" and "Touch, mouse": mouse clicks, swipes and the wheel follow the touch setting (default 0 s) | owner request | V2-M18 refinements |
| 2026-12-17 | MRK-044 (amended) | A tap on a chip selects its mark while a mark tool is still active, as with no tool; the refine and delete tools and a half-defined jump keep the chips inert. The slider ticks of bookmarks (ORG-068) are drawn behind the bar and show the bookmark's text as a tooltip; a tap on one goes to its page | owner request | V2-M18 refinements |
| 2026-12-17 | NAV-036 (amended) | With nothing to close, Esc switches the active organization or drawing tool off | owner request | V2-M18 refinements |
| 2026-12-19 | TST-009 (amended), TST-018 (amended) | Device projects: two reference phones and six tablets of different size, age and power (Firefox device projects and the second Android phone dropped); the E2E tests are split by purpose (web UI suite, detection suite, resilience suite) instead of the whole suite on every project; the standard test score is fetched from `urls.txt` again | owner decision | V2-M18 S2, DEC-259 |
| 2026-12-19 | TST-021 (amended), TST-017 (amended), TST-008 (amended) | Performance, stress and low-memory tests form one resilience suite; low memory opens 40 PDFs (was 30) on the weakest tablet class; the large scan and the many-pages file are covered by the budget and stress tests alike | owner decision | V2-M18 S3, DEC-260 |
| 2026-12-19 | TST-019 (amended) | The Android emulator job becomes the native suite on an ~11 inch tablet with two separate parts: the app flow and the detection of the 16 corpus PDFs | owner | V2-M18 S4 |
| 2026-12-19 | TST-017 (amended), TST-019 (amended) | The full stress run is part of the resilience job and the native suite is part of the e2e workflow, so both start automatically with it | owner | V2-M18 |
| 2026-12-20 | UIX-073 (amended), STO-008, STO-009 | Color theme round 2 (option D): bars and canvas pure grays, gold of the icon for selected and open controls, jumps, the full-screen button and detection progress and the full-screen progress line (was green), tile blue for slide breaks, slider and other progress, a pale indigo tint for the current file, hints and the sidenav; app icons recolored with the owner's windmill relief; no color named in the detection hint | owner | V2-M19 S1/S2, DEC-266 |
| 2026-12-20 | STO-015 (new), STO-010, STO-011, STO-012, STO-014 | Store texts, store documents and screenshot list in `docs/store/`; the web app serves the privacy policy at `privacy.html` | owner | V2-M19 S3 |
| 2026-12-20 | GEN-021 (new, replaces GEN-001), STO-003, PIP-021 | Variants named free and pro; the name written "Codex Musicae"; home-screen labels per edition; app bundles (AAB) as artifacts; release settings in `.github/release.env`; iOS privacy manifest and encryption declaration | owner | V2-M19 S4 |
| 2026-12-20 | STO-013 | One-page flyer as PDF and JPG in the seven store languages (`docs/store/flyer.<lang>.*`) with two pictures of the app in tablet frames; release note of V2 in `docs/release-notes-v2.0.0.md`; V2 closed | owner | V2-M19 S5 |
| 2026-12-21 | ORG-060, ORG-063, ORG-069 (new), MRK-033, UIX-080 (new), UIX-081 (new) | Bookmarks gold, jumps indigo; no numbers or highlight at the start, system numbers temporarily while a strip tool is picked or a detection runs; page counter distance; quiet tools button on compact layouts | owner | V2-M19 refinements S1 |
| 2026-12-21 | MRK-051, MRK-005 | Labels of marks name pages ("p. 3", "S. 3"); a stop may be set on the last system | owner | V2-M19 refinements S2 |
| 2026-12-21 | ORG-057 | Pages to slides always takes the closest played system with a slide (unplayed-only view, view past the detected pages, untouched view) | owner | V2-M19 refinements S3 |
| 2026-12-21 | ANN-039, ANN-057, UIX-082 (new) | Text menu shows its palette at once and opens downward; tooltips lie on the topmost layer and hide by themselves when another layer opens | owner | V2-M19 refinements S4 |
| 2026-12-21 | STO-013 | Wording music book (app) and music booklet (one file) in all languages; free edition text shortened; flyer edition boxes in the colors of their icons | owner | V2-M19 refinements S5 |
| 2026-12-21 | STO-008 | Icon drafts and the palette comparison page removed from `docs/branding` | owner | V2-M19 refinements S6 |
| 2026-12-21 | ORG-069 | The temporary system numbers during a detection stay as long as the progress bar is shown (one condition for both, `OrgViewStore.detectionLine`) | owner | V2-M19 refinements |
| 2026-12-21 | ANN-058, ANN-048 | Note name stamps: English names added; sharp and flat as the symbols of the music font in the English and French names | owner | V2-M19 refinements |
| 2026-12-21 | STO-013, ANN-058 | Flyer: gold bar at the bottom with the free icon; ♯ and ♭ of note name stamps larger | owner | V2-M19 refinements |
| 2026-12-21 | MRK-051, ORG-021 | The label of a slide break is the page of the system before the cut (no "p. x \| p. y") | owner | V2-M19 refinements |
| 2026-12-21 | STO-013 | Flyers renamed to codex-musicae-<language>.pdf/.jpg and served by the web app next to privacy.html | owner | V2-M19 refinements |
| 2026-12-21 | ORG-061 | Slide numbers in the corners of the slide areas have one constant size (2.5 × text) and weight | owner | V2-M19 refinements |
