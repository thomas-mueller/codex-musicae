# Release notes — Codex Musicae 2.0

Made from `docs/release-notes-template.md`. Fields left as `____` are for the owner: they depend on runs and checks on GitHub, on devices and on the release date.

## Version

- Version string: `____` (`git describe --tags --always --long`; the info icon of the app shows the same text)
- Tags: `v1.19.0` (milestone V2-M19) and, on the same commit, the annotated tag `v2.0.0`
- Date: ____
- Editions: Codex Musicae Free `app.web.codexmusicaefree` and Codex Musicae Pro `app.web.codexmusicae`; both built from this tag? ____ (the web app is the free edition)

## What changed (since version 1)

Codex Musicae 2.0 keeps what 1.0 did, stepping through scores system by system with a playing order and notes saved into the PDF, and adds:

- **Playing order and marks** (V2-M4, M10, M15): marks sit on music systems, with jumps and repeats, pass numbers, labels, bookmarks, start marks, sheet breaks and stops, also across files.
- **Detection** (V2-M8, M9, M17): a parameter popup with new filters, rerun for one page, progress shown on the page slider, and the refine, add and delete tools to correct systems by hand.
- **Annotations** (V2-M7, M11, M12, M17): pen, highlighter, text and music stamps with stylus or finger, a mover, undo and redo in every mode, saved into the PDF and shown in organization mode.
- **Files** (V2-M6, M15): several music booklets at once, recent files, cross-file jumps, sending the document through the share sheet.
- **Slides and zoom** (V2-M13): aspect ratio and sheet break control, side fill, organization zoom, gestures, dead time.
- **Layout and design** (V2-M15b, M16, M17, M19): Angular Material throughout, first-run hints, settings, help and info pages, a new layout with a sidenav and full screen mode, a color theme from the new icon.
- **Languages** (V2-M18): German, English, Spanish, French, Italian, Dutch and Brazilian Portuguese, with formal address.
- **Quality** (V2-M1 to M3b, M14, M18): corpus of real scans, performance on large scans and 4K displays, two editions, a native Android suite on an emulator, stress and low-memory runs.
- **Publishing** (V2-M19): app icons and colors from one source (STO-008, STO-009, UIX-073), the two variants named free and pro (GEN-021), store texts in seven languages and store documents (STO-010 to STO-012, STO-014), a privacy page served by the web app (STO-015), a one-page flyer (STO-013), signed Android bundles as workflow artifacts and release settings in `.github/release.env` (PIP-021, DEC-269).

The full list with requirement IDs is in `docs/changelog.md`.

## Known limitations touched

- `LIM-037` — On Android and iOS detection pauses while the app is in the background and continues when you return, because the system suspends background apps. Keep the app open while a large book is being analyzed.
- `LIM-032` — A file is recognized by its name only: two different files with the same name share their per-file choices, and renaming a file that other files refer to breaks those jumps.
- `LIM-008` — Browsers other than Chromium cannot save into the file itself; "save as new file" downloads a copy. The free edition and the web app never save into files.
- `LIM-007` — If another PDF editor strips the data the app embedded, detection runs again and manual marks are lost.
- `LIM-044`, `LIM-045`, `LIM-048` — Text annotations hold only Western European characters; annotations that another program rewrites may no longer be editable in the app.
- The native iOS app has been compiled by CI only and is `UNVERIFIED(ios)` until testers have reported (`docs/ios-unverified.md`). Five of the seven languages are machine-assisted and wait for a native review (`docs/i18n-status.md`).

All limitations: `docs/limitations.md`.

## Checks behind this version

Run by the agent on the working tree of V2-M19 S5:

- Lint, unit tests (3258 passed, 1 skipped), build: green locally on the working tree of V2-M19 S5 (`lint-test` on GitHub: ____)
- Web suite locally, only the specs affected by V2-M19 (21 spec files): Chromium 88 passed, 1 skipped; one spec rerun after a timeout under load (passed), one expectation updated to the maskable icons; Chromium tablet `@smoke`/`@device`: 41 passed, 1 skipped. Not the full suite.
- Web suite (`e2e`: `chromium`, `firefox`, `webkit` full; the tablet and phone projects `@smoke` and `@device`): ____
- Detection suite (`e2e` job `detection`): ____
- Resilience suite (`resilience` job): ____
- Native suite (`native-app-flow` and `native-detection` jobs of `e2e`, Android emulator): ____
- Traceability (`docs/traceability.md` generated, exceptions unchanged?): ____
- Device checklist (`docs/device-checklist.md`, release checklist `docs/release-checklist.md`): device ____, class ____, date ____, result ____
- iOS: testers ____, items answered ____; Safari testers ____

## Upgrade notes

Metadata schema version 4. Files of version 1 keep opening through the migration of the data model (existing files are never rejected for an older schema). An app version older than V2-M9 does not know hand-edited pages (`LIM-041`).
