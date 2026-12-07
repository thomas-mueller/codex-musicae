# Requirements — CodexMusicae

Read only the IDs your milestone file lists (use `grep -n "DET-005" docs/requirements.md`). Do not read this whole file.

## Format

`- **TOPIC-nnn** [target·status·milestone] Statement. _P: platform note._`

- **ID:** never reused or renumbered. Removed items stay with status `dropped`.
- **target:** `v1` | `v1-optional` | `v2` | `backlog` (backlog items live in `docs/limitations.md` until promoted).
- **status:** `todo` | `done` | `changed` | `dropped`. Set `done` only when the tests for the ID pass.
- **milestone:** `M<n>` (see `docs/roadmap.md`; for target `v2` it is a V2 milestone of `docs/roadmap-v2.md`, file `docs/milestones/V2-Mnn.md`). Every ID belongs to exactly one milestone.
- A V1 entry that V2 changes or removes keeps its text and gets status `changed` or `dropped` with the note *(Changed in V2 → ID, V2-Mn.)*; the new behavior is the named `v2` entry. Old texts and the map from the V2 requirement IDs (`docs/v2-requirements.md`) to these IDs are in `docs/changelog.md`.
- `T:path` refers to a value in `src/config/tunables.ts`.
- Statements are testable. If you find one that is not, add it to `docs/questions.md` and stop; do not guess.

## Glossary

- **System:** one detected rectangle containing one line of music (all staves of that line). Systems are numbered 1..N in print order across all pages that have systems.
- **Page display space:** the pdf.js scale-1 viewport of a page (CropBox and `/Rotate` applied), origin top-left, unit PDF points. All stored geometry uses it.
- **Junction:** a cut point between consecutive systems. Junction 0 is before system 1, junction k (1..N-1) is between system k and k+1, junction N is after system N.
- **Bar:** the translucent horizontal band that represents a junction on one page in organization mode. A junction has one bar, or two when it lies on a page change (bottom bar of page p and top bar of page p+1).
- **Padding:** the median vertical gap between consecutive systems on a page. **Padded area:** a system's box expanded by the padding on all sides, clamped to the page.
- **Playing order:** the sequence of **entries**; each entry is one occurrence of a system. **Arrival:** the playing position being at a junction (at start, after a forward step, or after a jump). **Pass n:** the n-th arrival at a junction.
- **Region:** the merged padded areas of consecutive entries that are adjacent in print order on the same page.
- **Slide:** a group of consecutive entries shown together. **Fit scale:** the scale at which the slide (annotation, presentation) or page width (organization) fits the available area.
- **Orientation:** landscape if viewport width ≥ height, else portrait.

V2 terms (target `v2` entries):

- **System side:** the left side (start) or the right side (end) of a system. Marks are stored on a system side; `core/` derives the junctions from them (right side of system k = junction k, left side of system k = junction k−1).
- **Mark:** start mark, jump start, jump target, bookmark, stop or slide break, stored on one system side. **Start mark:** the mark where the playing order begins. **Bookmark:** a labelled mark without effect on the playing order.
- **System on page:** the 1-based number of a system among the systems of its page, in reading order (top to bottom, then left to right).
- **Cross-file reference:** a jump target or bookmark in another file, stored in the source file as target file name, page and system on page.
- **File entry:** the top-bar control for the current file that replaces the V1 tabs; "tab" in V1 entries means an open file.
- **Normal mode** (from V2-M17): the one working mode with the full pages; "organization mode" in older entries. **Full screen mode:** the slides alone; "presentation mode" or "slide mode" in older entries.
- **Edition:** free (Android, iOS), paid (Android, iOS) or web (behaves as free). **Feature switch:** an on/off value per feature in the feature-configuration file of a build.

---

## GEN — General

- **GEN-001** [v1·done·M1] The app title, PWA name and launcher name are `T:identity.appName`.
- **GEN-002** [v1·changed·M3] The Android applicationId and Capacitor appId are `T:identity.appId`. *(Changed in V2 → GEN-011, V2-M3.)*
- **GEN-003** [v1-optional·changed·M18] The iOS bundle ID is `T:identity.appId`. *(Changed in V2 → GEN-011, V2-M3.)*
- **GEN-004** [v1·done·M0] The GitHub repository is private and has no license file; only built apps (web, Android, optionally iOS) are distributed.
- **GEN-005** [v1·done·M8] PDF content is processed on the device only; no network request carries PDF content or PDF-derived data.
- **GEN-006** [v1·done·M1] The app has no account, no backend beyond static hosting, no analytics and no crash reporting.
- **GEN-007** [v1·done·M7] The app has a single light theme; there is no dark mode.
- **GEN-008** [v1·done·M7] Every area not covered by PDF content (around the slide, filler outside the page, the empty state) uses `T:colors.canvasGrey`.
- **GEN-009** [v1·changed·M7] Every control is an icon from the icon set; visible text is limited to numbers, the version string and error codes. *(Changed in V2 → GEN-013, V2-M5.)*
- **GEN-010** [v1·done·M7] Every icon-only control has an accessible label from the translation files.
- **GEN-011** [v2·done·M3] The free and the paid app have distinct application IDs (Android `applicationId`, Capacitor `appId`, iOS bundle ID), both in `src/config/tunables.ts` (`T:identity.appId` for free plus one value for paid).
- **GEN-012** [v2·done·M3] A static check fails when an analytics or crash-reporting package is a dependency.
- **GEN-013** [v2·done·M5] Controls stay icons; visible text is limited to numbers, the version string, error codes, file names, mark labels and user texts, text annotations, the settings mode, dialogs and hint bubbles.

## I18 — Localization

- **I18-001** [v1·done·M1] All user-visible strings come from translation files through the translation layer; a lint rule fails the build on text literals in templates.
- **I18-002** [v1·changed·M1] A second language can be added by adding one translation file, without code changes. v1 ships English only. *(Changed in V2 → I18-003, V2-M5.)*
- **I18-003** [v2·done·M5] The app has translation files for English, German, Spanish, French, Italian, Portuguese (Brazil) and Dutch; a test fails when a key of the English file is missing in another file.
- **I18-004** [v2·done·M5] The language follows the system language, can be changed in the General settings group, and falls back to English when the system language is not available.
- **I18-005** [v2·todo·M18] All seven translation files are complete: no value is copied from English and every parameter placeholder matches the English one.
- **I18-006** [v2·todo·M18] In every language no text is cut off on any screen (top bar, settings, popups, dialogs, hint bubbles) in the phone and tablet profiles.
- **I18-007** [v2·todo·M19] Before release the six non-German languages are reviewed by native speakers; a language without review is published marked as machine-assisted or removed (owner decision).
- **I18-008** [v2·done·M13] Numbers in number fields are written as in the app language (decimal comma or point); a typed comma or point is read as the decimal separator. A number has as many decimals as can be set (the dead time shows 1.0 or 1,0).

## FIL — Files and tabs

- **FIL-001** [v1·done·M8] The open-file control opens the platform file picker for PDFs with multiple selection; each selected PDF opens in its own tab.
- **FIL-002** [v1·done·M8] Opening a PDF that is already open focuses its existing tab. Same file means: `isSameEntry` (web handles), same URI (Android), else equal name, size and last-modified time.
- **FIL-003** [v1·changed·M8] Each tab shows the file name, a close icon and a status marker (unsaved dot, error icon, read-only lock icon, needs-re-open icon). *(Changed in V2 → FIL-021, V2-M6.)*
- **FIL-004** [v1·changed·M8] In expanded layout the tabs are a tab bar; in compact layout one button shows the current tab name and opens the list of all tabs. *(Changed in V2 → FIL-023, V2-M6.)*
- **FIL-005** [v1·done·M8] Switching tabs keeps the global mode, tool and tool settings; per tab are position, zoom, aspect-ratio override, undo history and document data.
- **FIL-006** [v1·done·M15] Closing a tab saves it first; if saving fails the tab stays open and shows the error icon.
- **FIL-007** [v1·done·M7] With no tab open, all chrome stays visible, the PDF area shows only canvas grey, controls that need a document are disabled, open-file and recent files stay enabled.
- **FIL-008** [v1·changed·M8] A recent-files list (max `T:resources.recentFilesMax`, newest first) opens from the open-file control; selecting an entry reopens it, or asks to re-pick the file if access is lost. *(Changed in V2 → FIL-026, V2-M6.)*
- **FIL-009** [v1·done·M8] An encrypted, damaged or zero-page PDF opens as a tab in error state (error icon, tooltip with reason); it never crashes the app.
- **FIL-010** [v1·done·M15] While a tab has pending changes it shows the unsaved dot; it disappears after a successful save.
- **FIL-011** [v1·done·M16] At startup the app reopens the previous tabs, selects the last active tab and restores each tab's position.
- **FIL-012** [v1·changed·M16] After startup the mode is organization mode, even if the app was closed in presentation mode. *(Changed in V2 → FIL-048, V2-M16: the default mode was annotation.)*
- **FIL-013** [v1·done·M16] A tab whose file access cannot be restored shows the needs-re-open state; one tap re-picks the file or re-grants permission.
- **FIL-014** [v1·done·M16] The persisted position per tab is the playing-order system index of the first entry on the current slide plus the organization-mode page and scroll offset.
- **FIL-015** [v1·done·M8] The preferences store (`T:persistence.keyPrefix`) holds UI state and file references only, never PDF-derived data. _P: web stores file handles in IndexedDB, other values in localStorage; Android uses Capacitor Preferences._
- **FIL-016** [v1·changed·M15] If a file cannot be written, its tab shows the read-only lock icon and offers "save a copy"; ink, jumps and breaks stay editable in memory. *(Changed in V2 → FIL-039, V2-M6.)*
- **FIL-017** [v1·changed·M15] "Save a copy" writes the modified PDF to a new file. _P: web download or save picker; Android document-create intent._ *(Changed in V2 → FIL-037, V2-M6.)*
- **FIL-018** [v1·todo·M16] The Android app is offered for PDF `VIEW` intents ("Open with…") and opens the file in a tab, requesting write access.
- **FIL-019** [v1·done·M16] The PWA manifest registers a PDF file handler. _P: effective only in desktop Chromium._
- **FIL-020** [v2·done·M6] There is no Save button; files are saved by autosave only (SAV-008 triggers).
- **FIL-021** [v2·changed·M6] The top bar shows one entry for the current file containing, in this order, the file name, its status markers and a close icon; on narrow screens (UIX-037) the entry has no close icon, and files are closed from the file list, whose rows each have one. The entry lies on a pale blue pill without a border, and so does the current row of the file list. *(Changed → FIL-054, DEC-224.)*
- **FIL-022** [v2·done·M6] Unsaved changes show as a red "*" directly at the end of the file name; in free and web it is the only change indicator. A read-only file shows a lock after the name and a space, as tall as the name's text; the lock is a control that shows the notice offering "save as new file" (disabled where that is switched off). Load error, failed save, "allow saving" and needs-re-open are icons after these, in this order of importance. Every marker that applies is shown, except that the narrow top bar (UIX-037) shows only the most important of these four icons, and a tap on it opens the file list.
- **FIL-023** [v2·done·M6] A click on the file entry opens the list of all open files; there is no tab bar in any layout.
- **FIL-024** [v2·done·M6] Previous-file and next-file buttons without labels sit left and right of the file entry; each is disabled at the first or last open file. Narrow screens (UIX-037) have neither; files are switched through the file list.
- **FIL-025** [v2·done·M6] An open-file button with a file-opening icon, left of the previous-file button, opens the file picker; it replaces the V1 open-file control.
- **FIL-026** [v2·done·M6] A long press on the open-file button opens the recent-files list (FIL-008 contents and behavior); in free and web the list covers the current run only and nothing of it is stored (EDN-017).
- **FIL-027** [v2·changed·M6] The file entry takes the remaining top-bar width and the file list is full width; a name is shortened with an ellipsis only when it does not fit, and only then is the full name its hover text, on the name itself, so that it never shows together with the tooltip of a marker. *(Changed → FIL-056, V2-M15b.)*
- **FIL-028** [v2·changed·M6] Open files are listed in opening order and cannot be reordered. *(Changed → FIL-053, V2-M14.)*
- **FIL-029** [v2·done·M6] The Android app accepts PDFs shared through `SEND` intents (share sheet) in addition to `VIEW` and opens them like picked files.
- **FIL-030** [v2·done·M6] The iOS app accepts PDFs from the share sheet and "Open with" through the URL-open event (`UNVERIFIED(ios)`).
- **FIL-031** [v2·done·M6] There is no limit on the number of open files and no automatic closing or eviction of open files.
- **FIL-032** [v2·done·M6] Files opened because they are referenced look and behave like every other open file.
- **FIL-033** [v2·done·M6] Before the first write of a file in a session an overwrite dialog is shown; it appears at most once per file per session.
- **FIL-034** [v2·done·M6] Until the overwrite dialog is answered nothing is written; the changes stay in memory and the modified marker stays.
- **FIL-035** [v2·done·M6] The save scheduled after detection (SAV-012) also waits for the overwrite dialog.
- **FIL-036** [v2·done·M6] The overwrite dialog offers Overwrite, Save as new file and Cancel; Cancel writes nothing.
- **FIL-037** [v2·done·M6] "Save as new file" writes to a new location chosen by the user, which then becomes the file of that entry. _P: Safari and Firefox cannot choose a file to keep writing to; there a copy is downloaded and the open file stays as it was._
- **FIL-038** [v2·done·M6] The overwrite dialog can be switched off for the current file or for all files; the choice persists across sessions where persistence is switched on.
- **FIL-039** [v2·changed·M6] A file that cannot be written shows one notice per file per session, offering "Save as new file": a bar below the top bar, where the file list opens, that blocks nothing (where there is a tool strip it starts beside it); the modified marker stays. The result of the first detection alone brings no notice. *(Changed → FIL-057, V2-M15b.)*
- **FIL-040** [v2·done·M6] A shared-in copy without write access opens read-only.
- **FIL-041** [v2·done·M6] Per-file choices are identified by the file name only, stored in the local settings and cleared by "Reset all settings".
- **FIL-042** [v2·done·M6] Opening a file with cross-file marks tries to open every referenced file, looked up by file name among the open files and the files with persisted access (Android URI permission, iOS bookmark, web handle where persistence is on).
- **FIL-043** [v2·done·M6] When a referenced file cannot be opened (no match, several matches or no file access), a warning appears, the metadata stays unchanged and the user can open the file manually.
- **FIL-044** [v2·done·M6] Closing a file that is referenced by another open file keeps the marks and shows a warning at once with "Don't show again" (persisted, cleared by "Reset all settings").
- **FIL-045** [v2·done·M6] Referenced files open in the background; the current file stays current.
- **FIL-046** [v2·done·M6] In free and web, closing a modified file asks for confirmation every time; confirming drops the changes.
- **FIL-047** [v2·done·M6] A file without unsaved changes, including a read-only one, closes without asking; so does one that cannot be saved automatically (free edition, web, read-only, overwrite declined) and whose only unsaved change is the result of the first detection (SAV-021).
- **FIL-048** [v2·done·M16] The app starts in organization mode. A newly opened file without embedded systems opens in organization mode; a file with embedded systems opens in annotation mode.
- **FIL-049** [v2·done·M6] Whenever closing a file would lose changes (free and web, a read-only file, or after Cancel to the overwrite question), a dialog offers Save as new file, Discard changes and Cancel; where "save as new file" is switched off it is visible and disabled.
- **FIL-050** [v2·done·M6] No save question and no save notice appears in presentation mode or while a stroke is drawn; they wait.
- **FIL-051** [v2·done·M6] At the end of an order that a cross-file jump ended, a page turn forward continues in the referenced file at the target line, which plays with its own marks from there; the other file becomes current without any question, and the slide count is that of the current file.
- **FIL-052** [v2·done·M6] At the first slide reached through a cross-file jump, a page turn back returns to the slide the jump was made from; several jumps are undone one by one. Choosing or closing a file, or entering the organization mode, ends this chain, and every file shows its own playing order again. First and last slide stay in the current file. *(Amended in V2-M17: there is no settings mode; opening the sidenav keeps the chain.)*
- **FIL-053** [v2·done·M14] Open files are listed in opening order; in the file list a long press on a file lets it be dragged up or down to another place. Previous-file, next-file and the restored session follow this order.
- **FIL-054** [v2·changed·M15] The top bar shows one entry for the current file containing, in this order, the file name, a close icon directly after the name and its "*", the other status markers and, at the end, a send icon; each row of the file list has the same, and its send icon sends that file. On narrow screens (UIX-037) the entry of the top bar has neither icon. Where room is short only the name is shortened: both icons and the "*" stay visible. The entry lies on a pale blue pill without a border, and so does the current row of the file list. Replaces FIL-021. *(Changed → FIL-055, V2-M15b.)*
- **FIL-055** [v2·done·M15b] The top bar shows one entry for the current file containing, in this order, a close icon, the file name with its "*" as a button, the other status markers and, at the end, a send icon; each row of the file list has the same, and its send icon sends that file. On narrow screens (UIX-037) the entry of the top bar has neither icon. The name's button takes all the room the other parts leave, with the name centred in the top bar and left-aligned in the list; where room is short only the name is shortened. The name of the current file, in the top bar and in the list, is a tonal button; the other names are plain. Replaces FIL-054.
- **FIL-056** [v2·done·M15b] The file entry takes the remaining top-bar width and the file list is full width; a name is shortened with an ellipsis only when it does not fit. Hovering a shortened name, and only such a one, shows the full name in a tooltip, over several lines where needed; it never shows together with the tooltip of a marker, and a touch opens none. Replaces FIL-027.
- **FIL-057** [v2·done·M15b] A file that cannot be written shows one notice per file per session, offering "Save as new file": a snackbar below the top bar that stays until it is dismissed or answered and blocks nothing (where there is a tool strip it keeps that side free); the modified marker stays. The result of the first detection alone brings no notice. Replaces FIL-039.
- **FIL-058** [v2·done·M16] The General settings have a switch "Overwrite files without asking" (off by default). "Do not ask again" for all files in the overwrite dialog (FIL-038) switches it on; while it is on, the dialog is never shown. In the free and web editions the switch is disabled with the feature `persistFileChoices` and keeps its default; an answer to the dialog still holds for the session. "Reset all settings" switches it off.

## SAV — Saving and embedded data

- **SAV-001** [v1·done·M15] App data is embedded as one PDF file attachment named `T:saving.metadataFileName` in the `/EmbeddedFiles` name tree; the PDF stays valid and other viewers ignore it.
- **SAV-002** [v1·done·M15] The embedded JSON has an integer `schemaVersion` (`T:saving.schemaVersion`) and is validated by a schema on read.
- **SAV-003** [v1·done·M15] Older schema versions are upgraded on read by migration functions; a newer unknown version is ignored and never overwritten.
- **SAV-004** [v1·changed·M15] The JSON contains: `schemaVersion`, `appVersion`, `pageCount`, detection level, system rectangles per page, jumps, breaks, stops, and optional aspect-ratio overrides per orientation. *(Changed in V2 → SAV-015, V2-M4.)*
- **SAV-005** [v1·done·M15] If the embedded `pageCount` differs from the PDF, the embedded data is discarded and detection runs again.
- **SAV-006** [v1·done·M15] Strokes are saved as standard PDF Ink annotations (`/Subtype /Ink`) with `/InkList`, color, border width, opacity (highlighter) and an appearance stream, so other viewers display them.
- **SAV-007** [v1·done·M14] A stroke is stored in the PDF user space of the page it belongs to, with the PDF's own transform (CropBox, `/Rotate`) applied inversely.
- **SAV-008** [v1·done·M15] Saving triggers: `T:saving.autosaveIdleMs` after the last change, tab switch, tab close, app hidden or paused. Saving never starts while a stroke is in progress.
- **SAV-009** [v1·done·M15] A save builds the complete file bytes in memory first and only then writes; on failure the in-memory state is kept, the tab shows the error icon and the next trigger retries.
- **SAV-010** [v1·done·M15] Saving runs in a worker and does not block drawing or rendering.
- **SAV-011** [v1·changed·M15] Where the platform allows, saving writes to the same file. _P: web in-place only in Chromium (File System Access); Safari and Firefox offer "save a copy" only._ *(Changed in V2 → FIL-037, V2-M6.)*
- **SAV-012** [v1·done·M15] After detection completes on a writable file, a save is scheduled so that later opens find embedded detection data and skip detection.
- **SAV-013** [v1·done·M15] Existing annotations of other apps and existing attachments are preserved on save, except ink removed by the eraser (ANN-005).
- **SAV-014** [v1·done·M15] Ink annotation edits made in a tab persist across tab switches within the session even if saving failed.
- **SAV-015** [v2·done·M4] A new `schemaVersion` stores marks per system and side, the start mark, bookmarks, user texts of marks and cross-file references.
- **SAV-016** [v2·done·M4] V1 data is migrated on read: a jump origin at junction k goes to the right side of system k, a jump target at junction k to the left side of system k+1, a break or stop at junction k to the right side of system k; V1 files keep opening. A V1 jump with origin junction 0 or target junction N has no system side: a reached pass-1 jump from junction 0 becomes the start mark and a reached jump to junction N becomes a stop, only if all such conversions together keep the V1 playing order and slide breaks; every other such jump is dropped.
- **SAV-017** [v2·done·M4] Saving writes the new schema only.
- **SAV-019** [v2·done·M8] The embedded JSON stores detection parameters in place of the detection level (schema 3): the five parameters (DET-031) of the file, from the last run over all pages, and for a page that a single-page rerun detected with other values its own five. A stored level is converted on read: `fast` 100 dpi and `standard` 150 dpi (minimum width 0.5), `fine` 200 dpi (minimum width 0.4), each with maximum width 1 and heights 0 to 1.
- **SAV-020** [v2·done·M8] A cancelled first detection (DET-038) with at least one processed page is saved with all pages, the others with the state `skipped` (schema 3 only), and opens without a new detection. Without a processed page, or while V1 marks wait, nothing about the detection is saved.
- **SAV-021** [v2·done·M8] The modified marker (FIL-022) shows for everything a save writes that is not saved: ink, marks, aspect-ratio overrides, the slides per page (SAV-022) and detection results (the first detection as it completes or is cancelled, and every applied rerun), in every edition and for read-only files too.
- **SAV-022** [v2·done·M17] The embedded JSON stores the slides per page (SLD-032) as `pageBreak`, `auto` or 1 to 4, and nothing for "off" (schema 4). Files of earlier schemas have "off"; the former app-wide setting is not carried over.
- **SAV-018** [v2·done·M12] Text and stamp annotations are saved as standard PDF annotations with appearance streams, so that other viewers display them, and the app reads them back as editable text and stamps.

## DET — Detection

- **DET-001** [v1·done·M10] When a PDF has no valid embedded data, detection runs automatically for all pages in page order in the background.
- **DET-002** [v1·done·M10] Detection runs in one dedicated web worker, one page at a time, and never blocks the UI thread.
- **DET-003** [v1·changed·M10] A page is rendered to a bitmap at the level's `renderScale`; if width×height exceeds `T:resources.maxCanvasPixels` the scale is reduced to fit. *(Changed in V2 → DET-030, V2-M8.)*
- **DET-004** [v1·changed·M10] The bitmap is converted to gray and binarized with the adaptive mean threshold (`THRESH_BINARY_INV`, ink = foreground; block size and constant per level, `T:detection.levels`); the bounding rectangle and the pixel area of every 4-connected component are collected. The background component (label 0) is not collected. *(Changed in V2 → DET-033, V2-M8.)*
- **DET-005** [v1·done·M5] Selection step 0: without components there are no systems; the pixel areas of all components form the list the threshold is computed from. The function does not modify its input.
- **DET-006** [v1·done·M5] Selection step 1: sort the areas descending and find the first largest gap between consecutive areas (a later equal gap does not replace it); the threshold is the smaller area after that gap, and 0 with a single component. A component qualifies by area if its area is strictly greater than the threshold.
- **DET-007** [v1·done·M5] Selection step 2: a component narrower than `minSystemWidthRatio` × bitmap width is never a system, whatever its area; a width exactly at the limit stays.
- **DET-008** [v1·done·M5] Selection step 3: a component at least `fullWidthSystemRatio` × bitmap width wide is a system whatever its area; otherwise it must qualify by area (DET-006).
- **DET-009** [v1·done·M5] The result is sorted top to bottom (ties left to right); boxes are normalized by the bitmap size and converted to page display space.
- **DET-010** [v1·done·M5] The padding of a page is the median gap between consecutive systems on that page; a page with fewer than two systems uses the median over all pages; if no gap exists, `T:detection.fallbackPaddingPageHeightRatio` × page height.
- **DET-011** [v1·done·M5] A system's padded area is its box expanded by the padding on all four sides, clamped to the page bounds.
- **DET-012** [v1·done·M10] Pages without systems take no part in junctions, slides or the playing order; organization mode shows them as plain PDF pages.
- **DET-013** [v1·changed·M10] Three levels `fast`, `standard`, `fine` each define `minSystemWidthRatio`, `fullWidthSystemRatio`, `renderScale`, `adaptiveBlockSize` and `adaptiveC` (`T:detection.levels`); the default is `T:detection.defaultLevel`. `renderScale` is bitmap pixels per PDF point, written as dpi / 72: `fast` 100 dpi, `standard` 150 dpi, `fine` 200 dpi (ASM-09). *(Changed in V2 → DET-030, V2-M8.)*
- **DET-014** [v1·changed·M11] Organization mode offers a level selector (three icon steps); choosing a level asks for confirmation and then re-runs detection. *(Changed in V2 → DET-030, V2-M8.)*
- **DET-015** [v1·changed·M11] During a re-run the previous results stay active; at completion they are swapped in, and jumps, breaks and stops are kept only if the total system count is unchanged, else cleared. *(Changed in V2 → MRK-014, V2-M4.)*
- **DET-016** [v1·changed·M10] Organization mode shows detection progress (processing icon, processed/total pages); slide modes show the slide count as "n+" until detection is complete. *(Changed in V2 → ORG-032, V2-M8.)*
- **DET-017** [v1·changed·M10] Detection pauses while the user interacts (resumes after `T:detection.idleBeforeResumeMs` without input), while the app is hidden, and under battery saver where detectable. *(Changed in V2 → DET-027, V2-M8.)*
- **DET-018** [v1·done·M10] If a page fails (error or out of memory), it is retried once at `renderScale` × `T:detection.retryScaleFactor`; if it fails again the page is marked not detected and processing continues.
- **DET-019** [v1·done·M10] Slides and organization bars are usable for every page whose prefix of earlier pages is finished while later pages are still processing.
- **DET-020** [v1·done·M10] Bitmaps are released after each page; only rectangles are retained.
- **DET-021** [v1·done·M10] Navigating to an unfinished page in organization mode makes it the next page processed; its bars are drawn provisional (`T:colors.orgBar.provisionalOpacity`, no numbers, not selectable) until all earlier pages are finished.
- **DET-022** [v1·done·M10] Detection results are cached in runtime memory only.
- **DET-023** [v1·done·M15] If valid embedded detection data exists, detection is skipped.
- **DET-024** [v1·done·M5] Page width, padding and thresholds are computed per page; documents with mixed page sizes are supported.
- **DET-025** [v2·changed·M8] A short click on the detection tool offers, in this order: rerun the current page, rerun all pages, cancel (DET-038); a tap elsewhere or Back closes the choice. While a detection runs only cancel is active, otherwise only the reruns are. A rerun uses a change made in the parameter popup and not yet run; without one, all pages are run with the file's parameter set and the current page with the set that produced it (its own, else the file's). *(Changed in V2-M15b → DET-039.)*
- **DET-026** [v2·done·M8] Rerunning the current page replaces only that page's systems and is one undoable step, with the marks the rule of MRK-014 deletes. The older undo steps on the page stay and are reached through it; a later rerun of all pages drops such steps. A page rerun that fails changes nothing and is shown as a rejected edit.
- **DET-027** [v2·done·M8] On the web detection continues while the app is hidden (the browser may throttle it, LIM-037). Because pdf.js draws a display render only in animation frames, which a hidden page does not get, pages are rendered with the print intent while the page is hidden, showing the layers of the screen; a render the page is hidden during starts again that way.
- **DET-028** [v2·done·M8] On Android and iOS detection pauses while the app is in the background and resumes on return.
- **DET-029** [v2·changed·M8] A running detection cannot be cancelled; a short click on the detection tool during a run is ignored. (A long click still opens the parameter popup.) *(Changed in V2-M8 → DET-038.)*
- **DET-030** [v2·done·M8] A long click on the detection tool opens a parameter popup with minimum and maximum system width (unit page width), minimum and maximum system height (unit page height) and resolution in dpi; there are no level buttons. Each parameter has a short text (no icon) and a number with full-size − and + buttons, disabled at the limits; the number can also be typed. The four sizes are shown in percent of the page, 0 to 100, The buttons go to the next multiple of 5 % or of 10 dpi (`T:detection.paramLimits`); any whole number within the limits can be typed. The texts name the system ("Min. system width"); the resolution is labelled "Resolution" with the unit DPI. The popup only edits and always opens with the values that produced the current page (its own set, else the file's). A change is kept for the next rerun when the popup is closed; opening the popup again or scrolling to another page drops it.
- **DET-031** [v2·done·M8] A component is a system only if its width and height lie within the popup limits (in addition to the area rule of DET-006 and the full-width rule of DET-008).
- **DET-032** [v2·done·M8] The default parameters are the V1 `standard` values (150 dpi, `minSystemWidthRatio`); the defaults of the new limits are chosen on the real-PDF corpus and make no corpus entry worse than V1.
- **DET-033** [v2·done·M8] `fullWidthSystemRatio`, the adaptive block size and the adaptive constant stay tunables and are not in the popup.
- **DET-034** [v2·done·M8] The connected-component boxes of each detected page stay in memory until the document closes: per page at most `T:resources.componentBoxesMaxPerPage`, the largest by pixel area, and per document at most `T:resources.componentBoxesMaxPerDocument`. They are not saved into the PDF.
- **DET-036** [v2·done·M8] A page that is one upright scan (one picture covering at least `T:detection.originalResolution.minPageCoverage` of the page's width and height, square pixels) whose resolution is within `T:detection.originalResolution.tolerance` of the detection resolution in use is detected at the scan's own resolution: rendered so that every pixel of the scan is one pixel, and not resized afterwards. The block size follows the resolution used. Where the bitmap would exceed `T:resources.maxCanvasPixels`, and for every other page, detection runs as before. The saved parameters keep the configured resolution. This rendering is used for such a page where DET-037 does not apply, because the page shows more than the picture. Reading a page for its scan makes pdf.js decode the page's pictures, so it is read only where one of the pictures the file lists for it can qualify for DET-036 or DET-037: its pixel width, spread over the page's width, is at least the lowest resolution allowed × `minPageCoverage`, and a picture of that width with the page's proportions has at most `T:detection.originalResolution.maxScanPixels` pixels. Where the list cannot answer (no picture listed, a form, unreadable), the page is read.
- **DET-037** [v2·done·M8] A page that shows nothing but one ordinary picture (besides it only operators that paint nothing, and invisible text; no visible text, drawing, clipping, graphics state, form, stencil or switchable layer), upright, covering at least `minPageCoverage` of the page's width and height, reaching at most one of its pixels beyond the page, with at most `T:detection.originalResolution.maxScanPixels` pixels in the file, is detected from the picture's samples as pdf.js decodes them, handed to OpenCV without passing a canvas, without rendering the page. The resolution that counts is that of the samples: within the tolerance of DET-036 they are used as they are (square pixels, at most `T:resources.maxCanvasPixels`); finer ones are reduced once to the detection resolution inside the engine (area averaging); coarser ones are not used. Transparent parts count as white. Everywhere else, and on a retry or under memory pressure, detection runs as DET-036 and NFR-025 say.
- **DET-038** [v2·done·M8] Cancel (DET-039) ends the running detection at once, without a question. A cancelled rerun is dropped: the results before it stay. A cancelled first detection keeps its finished pages; every other page is skipped: it has no systems, does not hold back the pages after it, and stays undetected, also when the saved file is opened again, until a rerun of it or of all pages. A rerun of a skipped page removes no marks. While pages are skipped, waiting V1 marks are not migrated.
- **DET-039** [v2·done·M15b] The detection tool is two buttons, for the current page and for all pages; a press runs that detection at once, with the parameters as before: a change made in the parameter popup and not yet run, else for all pages the file's set and for the current page the set that produced it. While a detection runs, the button of its scope is crossed out and cancels it (DET-038) and the other is disabled; the first detection of a file is one of all pages. A long press on either opens the parameters (DET-030). Replaces DET-025.
- **DET-035** [v2·done·M2] The systems found on a page do not depend on the browser: detection works on the working raster of the page, reduced to the level's size inside the detection engine (area averaging, the same code in every browser), or on the scan itself where DET-036 or DET-037 applies, and the same corpus PDF gives the same systems per page in Chromium, Firefox and WebKit.
- **DET-040** [v2·todo·M17] While a detection runs, a progress spinner circles the icon of the button of its scope, which cancels it when pressed (DET-038); the other button is disabled. On compact layouts the spinner also circles the floating tool button.

## PLY — Junctions and playing order (pure logic)

- **PLY-001** [v1·done·M5] For N systems the junctions are 0..N as defined in the glossary; each junction maps to its bars (one, or two at a page change).
- **PLY-002** [v1·changed·M6] The playing order is generated by this replay: set position = 0 and all arrival counts = 0; repeat: increment the arrival count at the position; if a jump exists with origin = position and pass = arrival count, set position = its target and repeat; otherwise, if position = N stop; otherwise append system position+1 to the order and set position = position+1. *(Changed in V2 → PLY-015, V2-M4.)*
- **PLY-003** [v1·changed·M6] Pass n of a jump means the n-th arrival at its origin junction, counting the start at junction 0, forward steps and jump arrivals. *(Changed in V2 → PLY-015, V2-M4.)*
- **PLY-004** [v1·done·M6] A jump arrival counts as an arrival at its target, and jumps at the target for that pass fire immediately (chaining).
- **PLY-005** [v1·done·M6] Every jump fires at most once, so generation is finite; a safety cap `T:playingOrder.maxLength` truncates the order and sets a flag.
- **PLY-006** [v1·done·M6] When several jumps share origin and pass, the earliest created wins.
- **PLY-007** [v1·changed·M6] A jump has an integer pass ≥ 1; its origin and its target may be any junction 0..N, and the target differs from the origin. A jump from junction N fires when the end is reached on that pass (D.C. at the end of a piece). *(Changed in V2 → PLY-016, V2-M4.)*
- **PLY-008** [v1·done·M6] Stops: the order is generated ignoring stops, then cut after the last arrival at a stop junction; with several stops the cut giving the shortest order wins; a jump firing at that last arrival is discarded; a stop junction never reached has no effect.
- **PLY-009** [v1·done·M6] A stop may be set at any junction 1..N-1; at most one stop per junction.
- **PLY-010** [v1·done·M6] The numbers of a system are the 1-based positions at which it occurs in the playing order; a system never played has none.
- **PLY-011** [v1·done·M6] A break at junction k forces a slide boundary between two consecutive entries whenever the playing position visited k between them (straight step, jump origin, jump target or chained jump), on every pass.
- **PLY-012** [v1·changed·M6] With no jumps, breaks or stops, the playing order is systems 1..N in print order. *(Changed in V2 → PLY-015, V2-M4.)*
- **PLY-013** [v1·done·M6] A break may be set at any junction 1..N-1.
- **PLY-014** [v2·done·M4] Junctions are derived from system sides: the right side of system k is junction k and the left side of system k is junction k−1; the replay of PLY-002…PLY-008 runs on these junctions.
- **PLY-015** [v2·done·M4] The replay starts at the left side of the system holding the start mark; this start counts as the first arrival there, and systems before it are not played. Without a start mark it starts at junction 0.
- **PLY-016** [v2·done·M4] A jump starts on the right side of a system and targets the left side of a system; it may start on the right side of the last system and target the left side of the first system.
- **PLY-017** [v2·done·M6] A cross-file jump takes part in the replay: when it fires, on its pass and by the same rules as every jump (PLY-006, PLY-008), the playing order of its file ends there. The order of a file does not depend on whether the other file is available.

## ORG — Organization mode

- **ORG-001** [v1·done·M9] Organization mode shows the original PDF as a normal continuous vertical-scroll viewer with small gaps between pages on canvas grey.
- **ORG-002** [v1·done·M9] Only visible pages plus `T:resources.orgRenderPagesAround` pages on each side are rendered.
- **ORG-003** [v1·changed·M9] Zoom: default on open is fit-page; the minimum is fit-page; the maximum is `T:zoom.max` × the fit-width scale; the reset button returns to fit-page; content smaller than the viewport is centered; zoom buttons step by `T:zoom.buttonStep`. *(Changed in V2 → ORG-047, V2-M13.)*
- **ORG-004** [v1·changed·M9] A "page x of n" indicator shows the page covering the viewport center and updates while scrolling; n counts all pages. *(Changed in V2 → ORG-032, V2-M8.)*
- **ORG-005** [v1·changed·M9] Previous/next page buttons and a page slider scroll to a page. *(Changed in V2 → NAV-032, V2-M13.)*
- **ORG-006** [v1·done·M9] Horizontal swipes do not change pages; zoom stays unchanged when the page changes.
- **ORG-007** [v1·done·M9] Drawing is not available in organization mode.
- **ORG-008** [v1·changed·M10] Every junction is drawn as a translucent bar over the whitespace gap, full page width: between two systems on a page; for junction 0 from the page top to the top of system 1; for junction N from the bottom of system N to the page bottom; at a page change as two bars (bottom of page p, top of page p+1). *(Changed in V2 → ORG-027, V2-M8: the tint shows only with the Display setting.)*
- **ORG-009** [v1·done·M10] Pages without systems have no bars.
- **ORG-010** [v1·changed·M10] Bars use `T:colors.orgBar.tint` at `opacity`; a selected junction uses `selectedOpacity`, on both bars of a page change. *(Changed in V2 → ORG-025, V2-M8.)*
- **ORG-011** [v1·changed·M11] Each bar shows one compact row with the stop symbol and the break scissors line. The playing-order numbers are not on the bars but on the music systems (ORG-012); jump markers sit on the systems too (ORG-018). There is no numbering toggle. *(Changed after review: the numbers and jump badges moved from the bars to the systems.)* *(Changed in V2 → MRK-001, V2-M4.)*
- **ORG-012** [v1·changed·M11] Every music system shows its playing-order numbers (PLY-010), ascending and comma separated ("3, 9"), as a label at the height of the system and horizontally centered on the page. The digits cover `T:layout.systemLabelHeightRatio` of the system height, in the light weight `T:layout.systemLabelFontWeight`, with the color and transparency of the bars (`T:colors.orgBar`). A system that is never played has no label. The bars show no numbers. System numbers in the original PDF order are not shown anywhere. *(Changed after review: formerly the numbers of the system above each bar.)* *(Changed in V2 → ORG-028, V2-M8.)*
- **ORG-013** [v1·changed·M11] Tapping a bar selects its junction; tapping empty space, Esc or back deselects. Taps in organization mode never navigate. *(Changed in V2 → ORG-025, V2-M8.)*
- **ORG-014** [v1·changed·M11] A selected junction shows a chip with icons: jump, slide break, stop, delete (delete only if the junction holds an item). *(Changed in V2 → ORG-042, V2-M10.)*
- **ORG-015** [v1·changed·M11] Jump creation: select the origin, tap the jump icon, all other bars become tappable targets with a hint bar and a cancel icon; page navigation and zoom stay active; tapping a bar creates the jump; Esc or back cancels. *(Changed in V2 → MRK-022, V2-M10.)*
- **ORG-016** [v1·changed·M11] After creation a stepper opens to set the pass number (integer ≥ 1). A new jump starts at the number of the existing jumps with the same origin plus one (first jump of a bar 1, second 2, …). *(Changed after review: the default was always 1.)* *(Changed in V2 → MRK-023, V2-M10.)*
- **ORG-017** [v1·changed·M11] Several jumps may sit on one junction; two jumps with the same origin and pass are allowed (PLY-006). There are no plausibility checks. *(Changed in V2 → MRK-002, V2-M4.)*
- **ORG-018** [v1·changed·M11] Jump markers sit on the music systems. The start is at the right edge of the source system (system `origin`), vertically centered, with the jump icon rotated by `T:layout.markerRotationDeg` (the split points toward the end of the PDF); the end is at the left edge of the system after the target junction, vertically centered, with a merge icon (arrows coming from the beginning of the PDF). Both carry the label "<previous> → <next> ×<pass>": the playing-order numbers of the system played just before the jump and the one played right after it (the numbers shown on the systems, ORG-012); a number that does not exist (start or end of the playing order) or a jump that is never reached shows `T:layout.unknownNumber`. Both ends have one color from `T:colors.jumpPalette`; several markers on a system stack from the edge. At junction 0 (no source system) the start and at junction N (no next system) the end sit on the bar of that junction. *(Changed after review: formerly badges on the bars with page·bar labels, then print numbers.)* *(Changed in V2 → MRK-009, V2-M4.)*
- **ORG-019** [v1·changed·M11] A long press (`T:layout.longPressMs`) on a jump marker scrolls to the other end of the jump. *(Changed in V2 → MRK-050, V2-M10.)*
- **ORG-020** [v1·changed·M11] Tapping a jump marker selects the jump; the chip then offers pass, change target and delete. *(Changed in V2 → MRK-044, MRK-045, V2-M10.)*
- **ORG-021** [v1·changed·M11] A marks-list button opens the list of jumps, slide breaks and stops in the order of the final playing order: an item is placed where the playing position first meets it (a jump where it fires, a stop where it ends the order). Items that are never reached follow at the end, dimmed: jumps in creation order, then breaks, then stops. Labels use playing-order numbers: jump "<previous> → <next> ×<pass>" with its color, slide break scissors icon and "<previous> | <next>", stop the stop icon and "<previous>". Compact layouts show a sheet; expanded layouts show a panel beside the button on the side of the tool strip, which never covers the viewer's scroll bar. Tapping an entry navigates to it and selects it; a swipe to the left or a trash icon deletes it. *(Changed after review.)* *(Changed in V2 → MRK-040, MRK-046, MRK-048, MRK-049, V2-M10.)* *(The swipe → MRK-059, V2-M15b.)*
- **ORG-022** [v1·changed·M11] The break icon toggles a slide break on the selected junction; a break shows as a solid line in `T:colors.breakLine` with a scissors icon at the left edge. *(Changed in V2 → MRK-003, V2-M4.)*
- **ORG-023** [v1·changed·M11] The stop icon toggles a stop on the selected junction; it shows the stop icon on the bar. *(Changed in V2 → MRK-003, V2-M4.)*
- **ORG-024** [v1·changed·M11] Deleting a jump, break or stop is immediate and has no undo. *(Changed in V2 → ANN-014, V2-M7.)*
- **ORG-025** [v2·done·M10] Bars are display only; tapping a bar does nothing.
- **ORG-026** [v2·done·M8] The Display setting "Highlight" offers "Nothing" (default), "Systems" and "Gaps"; systems and bars are never highlighted together. With "Systems" every system is filled: exactly its detected box, without a soft edge, in `T:colors.orgHighlight` (a setting of its own, starting as the light blue of the current file), multiplied onto the page so that the print stays visible.
- **ORG-027** [v2·done·M8] With "Gaps" in the Display setting "Highlight" (ORG-026) the bars are tinted in `T:colors.orgHighlight` (weaker on pages still waiting). Otherwise only this tint is missing: the lines of MRK-053 stay. *(Changed in V2-M10: bars are display only, so no selected bar or jump target is lit any more.)*
- **ORG-028** [v2·changed·M8] The Display setting "Number systems" (on by default) shows on every music system its playing-order numbers (PLY-010) as in V1: ascending and comma separated ("3, 9"), at the height of the system and horizontally centered on the page; a system that is never played has none. System numbers in print order are not shown on the pages. A system of a page outside the finished prefix has no number and no fill (DET-021). *(Changed in V2 → ORG-055, V2-M13.)*
- **ORG-029** [v2·done·M8] System numbers have one color, `T:colors.orgNumber.color`, a darker blue than the highlight, whether the system is highlighted or not.
- **ORG-030** [v2·done·M8] The font weight of a system number depends on the aspect ratio of the system's box (wider and flatter is bolder), mapped in tunables.
- **ORG-031** [v2·done·M8] A system number keeps the V1 size and is reduced when it (with all its numbers and separators) is wider than the system, down to a minimum size in tunables.
- **ORG-032** [v2·done·M8] Organization mode shows the page counter "x/n" at the right end of the bottom slider, as annotation mode does, with n the number of pages; during detection it is "x / p+ / n", in compact layouts "x / p+", where p is the number of pages the running detection has processed. x is the page on screen, so it can be above p.
- **ORG-033** [v2·done·M8] The separate V1 progress counter of organization mode is removed.
- **ORG-034** [v2·done·M9] The refine tool draws a rectangle that is resizable by its corners and edges and is confirmed by a tap outside it or a confirm icon.
- **ORG-035** [v2·done·M9] A long click on the refine tool opens a popup with one choice: save the rectangle as a new system box, or hint mode.
- **ORG-036** [v2·done·M9] A saved rectangle becomes a system box at its reading-order position on the page (top to bottom, then left to right).
- **ORG-037** [v2·done·M9] In hint mode the rectangle is replaced by the combined bounding box of the detected components lying inside it.
- **ORG-038** [v2·done·M9] If hint mode finds no component inside the rectangle, the drawn rectangle is accepted without a message.
- **ORG-039** [v2·done·M9] The delete tool deletes the system that is clicked; moving or splitting a system is done by deleting and redrawing it.
- **ORG-040** [v2·done·M9] The refine and delete tools work only on pages whose detection has finished.
- **ORG-041** [v2·done·M9] User-edited systems are saved with the metadata; rerunning all pages asks for confirmation before replacing them.
- **ORG-042** [v2·done·M10] Organization mode offers the tools detection, refine, delete, bookmark, start, stop, jump and slide break.
- **ORG-043** [v2·done·M10] No organization tool is active when organization mode opens.
- **ORG-044** [v2·done·M10] Pressing the active organization tool deactivates it; at most one tool is active.
- **ORG-045** [v2·done·M10] Choosing another tool cancels a half-defined mark.
- **ORG-046** [v2·done·M12] Ink, text and stamp annotations are shown read-only in organization mode.
- **ORG-047** [v2·changed·M13] The organization bottom bar has the page indicator, page navigation and zoom controls: zoom out, zoom in, then a button showing the current zoom as a percentage, marked as a drop-down with a small arrow, which opens a choice of `T:zoom.percentages` (100 % = a page at its real size) directly on the button, and then a fit-page button and a fit-width button. The fit-page button takes the place of the reset button of ORG-003 and is named "fit page". A file opens at fit page; the zoom range reaches from fit page to `T:zoom.max` × the fit-width scale, widened so that every percentage of the choice can be reached; content smaller than the viewport is centered; zoom in and out step by `T:zoom.buttonStep`. *(Changed → ORG-058, V2-M15b.)*
- **ORG-048** [v2·done·M13] The organization zoom of each tab is restored with the restored tabs where persistence is switched on (paid native); a file closed and opened again starts at fit page.
- **ORG-049** [v2·done·M8] While the detection parameter popup is open, the current page shows the size limits as a rectangle centered horizontally and vertically on the page: the maximum width and height as a transparent green area, the minimum width and height as a completely transparent rectangle left open inside it. Where exactly one minimum is 0, the open rectangle is as large as the maximum in that direction (as for a minimum of 100 %, cut off at the maximum), so that two bars show the limits of the other direction; where both are 0, nothing is left open. It follows every change and goes with the popup.
- **ORG-050** [v2·done·M13] In organization mode, where pages are so small that the one at the top of the screen ends above the middle, next and previous (and their disabled state) count from that top page, so that no page is skipped; next is also disabled once the view cannot scroll further.
- **ORG-051** [v2·done·M13] The Display setting "Show slides" (off by default) draws in organization mode, on the pages, a rectangle for every slide of annotation mode, as the current slide ratio and page-break mode build them. It only marks: it takes no input.
- **ORG-052** [v2·done·M13] A slide rectangle outlines the area of the page that holds the systems of the slide, as wide and as high as that area; the empty or dimmed filler around it and the content continued beside it (SLD-008, SLD-029) are not outlined. A slide made of separate pieces (SLD-005) has one rectangle per piece. Where one slide continues in another rectangle, on the next page or in another piece, the two edges facing the continuation (the bottom of the earlier, the top of the later, in playing order) are drawn very thin, in the same color and style.
- **ORG-053** [v2·done·M13] The rectangle lines take 3 colors and 2 styles (dashed, dotted) from tunables, rotating by slide number: slide n has color (n − 1) mod 3 and style (n − 1) mod 2.
- **ORG-054** [v2·done·M13] Slides that show the same area (a repeat) are drawn as one rectangle in the color and style of the first of them; its slide numbers are listed together ("2, 6"). Rectangles that overlap only partly are all drawn, and their numbers sit at different corners.
- **ORG-055** [v2·done·M13] The Display setting for the numbers on the pages is a choice: system numbers (default; ORG-029…ORG-031), slide numbers, or none. A stored "Number systems" choice carries over (on = system numbers, off = none). "Slide numbers" can be chosen only while "Show slides" is on; switched off later, system numbers show until it is on again. A slide number has the color of its rectangle and is large and slightly transparent (size and alpha in tunables) and sits inside its top right corner, or inside another corner where that one is taken (tried: top right, top left, bottom right, bottom left; taken: the number would meet another number or a corner of another rectangle; with all taken it stays top right). System numbers are shown only with the choice "system numbers", slide numbers only with "slide numbers".
- **ORG-056** [v2·done·M13] On changing from annotation mode to organization mode, except right after opening (still on the first slide, which was never changed: the view keeps its own, ORG-047), the view shows the slide that was shown there: it zooms so that an area of the size of that slide fits the view (within the zoom limits) and centers that area, taken from where the slide starts on its first page. For a slide of one piece that is the whole slide; further pieces of a split slide may lie outside the view.
- **ORG-057** [v2·done·M13] On changing from organization mode to annotation or play mode, after the user has scrolled, paged or zoomed the organization view, the first slide in playing order that contains the first system in view is shown. A system is in view where its middle is; a view too small for any middle takes the first system it overlaps; systems that are not played are passed over. An untouched view keeps the slide. *(Amended in V2-M17: the settings are in the sidenav, so there is no visit in between.)*
- **ORG-058** [v2·done·M15b] The organization bottom bar has the page indicator, page navigation and zoom controls: zoom out and zoom in (not on compact layouts, UIX-054), then a button showing the current zoom as a percentage, marked as a drop-down with a small arrow, which opens a choice of `T:zoom.percentages` (100 % = a page at its real size) directly on the button. Above the percentages and apart from them the choice has "fit page" and "fit width" as text without icons; there are no buttons of their own for them. The current fit or percentage is marked. "Fit page" takes the place of the reset button of ORG-003. A file opens at fit page; the zoom range reaches from fit page to `T:zoom.max` × the fit-width scale, widened so that every percentage of the choice can be reached; content smaller than the viewport is centered; zoom in and out step by `T:zoom.buttonStep`. Replaces ORG-047.
- **ORG-059** [v2·done·M15b] The organization tools stand in three groups with a separator between them, in the tool strip and in the sheet: detect page, detect all, refine, delete; then the marks list, bookmark, start, stop, jump, slide break; then undo and redo.
- **ORG-060** [v2·todo·M17] The Document area has four checkboxes: "Highlight systems" with "Number systems" indented below it, and "Highlight slides" with "Number slides" below it. At most one highlight is checked, or none. A number box can be used only while its highlight is checked. The boxes belong to the open file and are saved neither in the file nor in the app.
- **ORG-061** [v2·todo·M17] A highlight fills exactly the area of each system or slide, cycling through the colors of a list in tunables (start: blue, orange), systems in print order and slides by their number. A number has the color of its highlight. System numbers stand as in ORG-028; slide numbers stand at the top right of the slide.
- **ORG-062** [v2·todo·M17] Slides made of exactly the same systems are highlighted once, in the color of the first of them, and with numbering all their numbers are listed ("2, 6"). Slides that share only some systems are highlighted separately and the shared area blends their colors.
- **ORG-063** [v2·todo·M17] After a detection, system highlight and numbers are switched on; a change of the slide ratio switches slide highlight and numbers on. Picking a tool or entering full screen mode switches off what was switched on by itself; a box the user checked stays, and returns if a ratio change had replaced it. Otherwise, also when a file with detected systems is opened, all four are off.
- **ORG-064** [v2·todo·M17] The page counter is "x/n", also during detection. While all pages are detected, a thin grey line above the page slider (on compact layouts above the bottom bar) shows the detected pages; a rerun of one page shows no line.

## SLD — Slide composition

- **SLD-001** [v1·done·M6] A slide's shape is the stored aspect ratio r = width / height.
- **SLD-002** [v1·done·M6] The reference width W_ref is the maximum padded-area width over all systems; every slide is W_ref wide in PDF units and W_ref / r high.
- **SLD-003** [v1·done·M6] Slides are filled greedily in playing order: add the next entry while the stack height stays ≤ slide height; a forced break (PLY-011) ends the slide.
- **SLD-004** [v1·done·M6] Consecutive entries that are adjacent in print order on the same page merge into one region whose height runs from the top of the first padded area to the bottom of the last, keeping the PDF content between them.
- **SLD-005** [v1·done·M6] Entries that are not adjacent in print order, or on different pages, form separate regions stacked directly without a gap.
- **SLD-006** [v1·done·M6] If the first region of a slide is taller than the slide height, that slide holds only that entry and is enlarged to the region's height (and height × r wide); other slides keep their scale.
- **SLD-007** [v1·done·M12] The stack is centered vertically; leftover vertical space is split equally above and below.
- **SLD-008** [v1·done·M12] Leftover space (above, below, left, right) shows real PDF content of the neighboring page area, centered on each region; anything outside the page shows canvas grey.
- **SLD-009** [v1·changed·M12] Filler that overlaps the padded area of a system not on this slide is covered, over the full slide width and the vertical extent of that area, by `T:colors.canvasGrey` at `T:colors.overlayOpacity`. *(Changed in V2 → SLD-029, V2-M13.)*
- **SLD-010** [v1·changed·M12] The slide is fitted (contain) into the available area; remaining area shows canvas grey. Annotation and presentation mode use the same stored aspect ratio. *(Changed in V2 → SLD-021, V2-M13.)*
- **SLD-011** [v1·done·M12] The display scale is the same on all slides except for slides enlarged by SLD-006.
- **SLD-012** [v1·done·M12] After any change that recomputes slides (ratio, detection, jumps, breaks, stops), the current slide is the one containing the first entry of the previously shown slide.
- **SLD-013** [v1·done·M5] Aspect-ratio steps: range `T:aspectRatio.min` to `max`; "show more" moves to the next lower multiple of `T:aspectRatio.step` strictly below the current value, "show less" to the next higher multiple strictly above (1.78 → 1.7 / 1.8); results are clamped.
- **SLD-014** [v1·changed·M12] The global default ratio is stored per orientation; its first value is the presentation-mode viewport ratio captured at the first presentation entry in that orientation, before that the device screen ratio; rounded to `T:aspectRatio.roundDecimals` and clamped. *(Changed in V2 → SLD-020, V2-M13.)*
- **SLD-015** [v1·done·M12] Changing the ratio with the buttons creates or updates a per-PDF override for the current orientation, stored in the embedded data; on read-only files it exists in memory only.
- **SLD-016** [v1·done·M12] Annotation mode shows "slide x of n" with previous/next buttons and a slider; presentation mode shows no indicator.
- **SLD-017** [v1·changed·M12] "Show more" and "show less" buttons are in the bottom bar (expanded) or the overflow menu (compact), in annotation mode. *(Changed in V2 → SLD-019, V2-M13.)*
- **SLD-018** [v1·done·M12] When zoomed in, the visible part of the slide is re-rendered at higher resolution after the gesture settles; the old bitmap is stretched meanwhile.
- **SLD-019** [v2·changed·M13] The aspect-ratio decrease and increase buttons sit on the right side of the annotation-mode bottom bar in the expanded layout and behind the More button of that bar in the compact layout (UIX-036); they use the V1 steps (SLD-013). *(Changed → SLD-031, V2-M15b.)*
- **SLD-020** [v2·done·M13] The start value of the aspect ratio is the device full-screen ratio in the current orientation.
- **SLD-021** [v2·done·M13] The PDF area is the largest area of the current ratio; the remaining strips are canvas gray, as before M13, where SLD-029 shows no page content there.
- **SLD-022** [v2·changed·M13] After a ratio change a highlighted rectangle and the ratio value are shown for a time set in tunables. *(Changed → SLD-033, V2-M17.)*
- **SLD-023** [v2·changed·M13] One app-wide page-break setting offers off, auto, and 1, 2, 3 or 4 slides per page. *(Changed → SLD-032, V2-M17.)*
- **SLD-024** [v2·done·M13] Page break "off" packs slides as in V1.
- **SLD-025** [v2·done·M13] Page break "auto" packs as in V1 plus a slide break after each page, distributing the systems of a page evenly over its slides.
- **SLD-026** [v2·done·M13] With n slides per page (n = 1…4), the systems of each page are cut once, in print order, into min(n, number of systems) parts of about equal total height, whole systems only. A slide is always one complete part, undimmed, also where a repeat plays only some of its systems; a new slide starts only where the playing order moves into another part. A part of which nothing is played has no slide. A part taller than the slide is shrunk to fit.
- **SLD-027** [v2·done·M13] With n slides per page the full device screen is used, the aspect-ratio setting is ignored and the ratio controls (SLD-032) are disabled.
- **SLD-028** [v2·done·M13] With n slides per page, slide breaks are ignored.
- **SLD-029** [v2·done·M13] Where the area a slide is shown in is wider than the slide, the same page content continues left and right of every row at the same scale, in annotation mode, slide mode and the n-per-page modes: undimmed beside the shown systems, dimmed beside filler where that filler is dimmed (SLD-009 vertical rule). Where the page has no content: canvas gray, inside and outside the slide. Layout and ratio refer to the slide; strokes, texts, stamps and marker chips show on the continued content, drawing works there, and zoom and pan include it.
- **SLD-030** [v2·done·M13] A reset button next to the ratio field of the Document area (SLD-032) sets the ratio back to the screen value (SLD-020) in the current orientation: it removes the per-PDF override of that orientation (SLD-015) and leaves the other one. It is disabled where there is no such override, and with n slides per page (SLD-027).
- **SLD-031** [v2·changed·M15b] The slide-ratio buttons form a group of their own in the annotation-mode bottom bar, left of the zoom controls: higher, wider, reset (SLD-030), with the V1 steps (SLD-013). On compact layouts they stand behind one button of that bar (UIX-036) with an aspect-ratio icon and a small upward arrow; it lies left of the zoom choice, which stays at the right end. Without a file that button is disabled, like the zoom choice. Replaces SLD-019. *(Changed → SLD-032, V2-M17.)*
- **SLD-032** [v2·done·M17] The slide ratio and the N-slides-per-page choice (off, auto, 1 to 4) are set in the Document area and stored in the file; a file without a stored choice has "off". There is no app-wide page-break setting. The ratio is a number between the buttons higher and wider (steps of SLD-013), which can also be typed (to `T:aspectRatio.precision`, within the range), followed by the reset button (SLD-030). Without a file everything is disabled.
- **SLD-033** [v2·done·M17] After a ratio change, an outline of the full slide shape is shown on the page for `T:layout.ratioHighlightMs`, around the topmost completely visible slide, or around the topmost visible one if none is completely visible. While the sidenav covers the page, the outline stays and that time starts when the sidenav is closed.
- **SLD-034** [v2·done·M17] With the slides per page not "off", the slide breaks that this choice makes show on the pages like slide-break marks (chip and line, MRK-053), at every place where a new slide starts between two systems that are neighbours in print and have no slide break of their own. They cannot be selected and are not in the marks list.

## ANN — Annotation

- **ANN-001** [v1·changed·M14] Tools are pen, highlighter, eraser. The active tool's button has the toggled look (UIX-011). *(Changed in V2 → ANN-031, V2-M12.)*
- **ANN-002** [v1·done·M14] Tapping an inactive tool activates it; tapping the active tool deactivates it; a long press on the pen or highlighter button opens the color/width popup.
- **ANN-003** [v1·changed·M14] Each tool remembers its last color and width index in the preferences store; defaults `T:annotation.defaultPen` and `defaultHighlighter`. *(Changed in V2 → ANN-024, V2-M11.)*
- **ANN-004** [v1·changed·M14] Pen and highlighter each offer 6 color presets and 3 widths (`T:colors.penPresets`, `highlighterPresets`, `T:annotation.penWidthsPt`, `highlighterWidthsPt`); the highlighter uses opacity `T:annotation.highlighterOpacity` with multiply blending. *(Changed in V2 → ANN-022, V2-M11.)*
- **ANN-005** [v1·done·M15] The eraser removes whole ink annotations whose path lies within `T:annotation.eraserHitRadiusPx` of the pointer, including ink made by other apps; it has no width setting.
- **ANN-006** [v1·changed·M14] Undo and redo cover added and erased strokes per document, up to `T:annotation.undoDepth` steps, and are cleared when the document closes. *(Changed in V2 → ANN-014, V2-M7.)*
- **ANN-007** [v1·done·M14] Drawing works only in annotation mode; entering presentation or organization mode deactivates the tool, and returning does not restore it.
- **ANN-008** [v1·done·M14] While a tool is active, one pointer draws, two pointers zoom and pan; tap zones and swipes are off; pedals, buttons, slider and wheel still navigate.
- **ANN-009** [v1·done·M14] A stroke belongs to the page of the region where it started and is stored in that page's coordinates, even where it continues over other regions or beyond the page edge.
- **ANN-010** [v1·done·M14] A stroke started on filler belongs to the page of the filler content; a stroke started on canvas grey is ignored.
- **ANN-011** [v1·done·M14] The live stroke is drawn on its own canvas layer, only new segments once per animation frame using coalesced pointer events; no per-point change detection; a finished stroke is simplified (`T:annotation.simplifyEpsilonPt`) and committed once.
- **ANN-012** [v1·done·M14] A stroke on a region shown several times in a slide appears on all occurrences.
- **ANN-013** [v1·done·M14] Navigation commands that arrive while a stroke is in progress are applied after the stroke ends.
- **ANN-014** [v2·done·M9] Undo and redo cover every editing tool of annotation mode and organization mode, including marks and system refinements.
- **ANN-015** [v2·done·M7] Each document has one history per mode (annotation, organization), each bounded by `T:annotation.undoDepth` and cleared when the document closes.
- **ANN-016** [v2·done·M7] Undo and redo buttons exist in annotation and organization mode and are disabled when their history has nothing to undo or redo.
- **ANN-017** [v2·done·M9] Undoing a system deletion restores the system and the marks stored on it.
- **ANN-018** [v2·done·M11] While a drawing tool is active, pen, finger and mouse draw; two fingers zoom and pan; palm rejection (STY-004) stays.
- **ANN-019** [v2·done·M11] The finger-drawing toggle and the stylus flag `stylusSeen` no longer exist; stored stylus preferences are ignored.
- **ANN-020** [v2·done·M11] A long click on a palette color opens a color chooser that changes that palette color.
- **ANN-021** [v2·changed·M12] Pen, text and stamp share one color, chosen in the pen popup; the highlighter has its own color. *(Changed → ANN-056, V2-M12 S6.)*
- **ANN-022** [v2·done·M11] Each drawing tool has one thickness value changed with thinner and thicker buttons; step, minimum and maximum are tunables.
- **ANN-023** [v2·done·M11] The thinner and thicker buttons are disabled at the minimum and maximum.
- **ANN-024** [v2·done·M11] The thickness is remembered per tool; a stored V1 width index migrates to the nearest thickness value.
- **ANN-025** [v2·done·M11] A stroke preview of the current thickness and color is shown next to the thickness buttons.
- **ANN-026** [v2·changed·M11] The mouse and pen cursor is a circle of the actual stroke size at the current zoom in the tool color with a contrasting ring; below a tunable size it is a crosshair. *(Changed → ANN-046, V2-M11.)*
- **ANN-027** [v2·done·M11] On touch devices a temporary stroke preview appears after each thickness change.
- **ANN-028** [v2·done·M11] The highlighter opacity is one fixed tunable value above V1's 0.35, chosen on real PDFs; only the highlighter changes.
- **ANN-029** [v2·done·M11] After changing tool, color or thickness, or after closing a popup, the next pointer-down draws.
- **ANN-030** [v2·done·M11] A tap that closes a popup never draws.
- **ANN-031** [v2·changed·M12] The annotation tools are pen, highlighter, eraser, text, stamp and mover. *(Changed → ANN-050, V2-M12.)*
- **ANN-032** [v2·done·M12] The stamp tool places the selected symbol on each click.
- **ANN-033** [v2·done·M12] The stamp size changes with smaller and larger buttons; step, minimum and maximum are tunables.
- **ANN-034** [v2·changed·M12] The stamp popup shows the n most recently used stamps (n in tunables, default 8) in a 3×3 grid; the ninth cell opens a scrollable list of all symbols. *(Changed → ANN-047, V2-M12.)*
- **ANN-035** [v2·done·M12] In free and web the recent stamps always start with the tunables set.
- **ANN-036** [v2·done·M12] The stamp tool button shows the selected symbol and the cursor shows a preview of the stamp.
- **ANN-037** [v2·changed·M12] Stamp symbols are glyphs of the bundled Bravura font (SIL OFL); group names are not translated. *(Changed → ANN-048, V2-M12.)*
- **ANN-038** [v2·changed·M12] The symbol list covers dynamics, accidentals, fingering, strings and bowing, winds and breaths, articulation, rehearsal and navigation (letters, numbers, segno, coda, D.C., D.S., fine) and warnings (glasses, check, arrows, circle, asterisk). *(Changed → ANN-049, V2-M12.)*
- **ANN-039** [v2·done·M12] The text tool has a default size and smaller and larger buttons; step, minimum and maximum are tunables.
- **ANN-040** [v2·done·M12] A click with the text tool places a writing cursor that also previews the text.
- **ANN-041** [v2·done·M12] Text may span several lines (explicit line breaks only) and is confirmed by tapping elsewhere.
- **ANN-042** [v2·done·M12] Clicking an existing text with the text tool active edits it; confirming an empty text creates nothing.
- **ANN-043** [v2·changed·M12] The mover tool moves any annotation (stroke, text, stamp) in x and y; it selects annotations like the eraser. *(Changed → ANN-051, V2-M12.)*
- **ANN-044** [v2·done·M12] Annotations cannot be resized after creation.
- **ANN-045** [v2·done·M12] The eraser removes text and stamps as well as strokes.
- **ANN-046** [v2·done·M11] The mouse and pen cursor of the highlighter is a circle of the actual stroke size at the current zoom in the tool color with a contrasting ring, a crosshair below a tunable size; that of the pen is a pencil in the tool color whose tip is the drawing point, on a dot of the actual stroke size.
- **ANN-047** [v2·done·M12] A long press on the stamp button opens a 3×3 menu: the five latest used stamps (before use, the start set in the tunables) and "more", which lists every stamp, in the upper two rows; smaller, a preview and larger in the bottom row. A stamp counts as used when it is placed.
- **ANN-048** [v2·done·M12] Stamp symbols are glyph outlines of the Bravura music font (SIL OFL), and letters, numbers, D.C., D.S. and Fine are text in Helvetica; group names are not translated.
- **ANN-049** [v2·changed·M12] The symbol list covers dynamics, accidentals, fingering, bowing, breaths, articulation, navigation (segno, coda, D.C., D.S., Fine), rehearsal letters and numbers, and warnings (eyeglasses, arrows). *(Changed → ANN-058, V2-M12 S6.)*
- **ANN-050** [v2·changed·M12] The annotation tools are pen, highlighter, eraser, text and stamp. *(Changed → ANN-053, V2-M12 S6.)*
- **ANN-051** [v2·changed·M12] With the text or the stamp tool, dragging a text or a stamp moves it (the topmost one under the pointer), onto the page shown where it is dropped; a tap acts as the tool does. Strokes are not moved. *(Changed → ANN-052, V2-M12 S6.)*
- **ANN-052** [v2·done·M12] The mover tool drags strokes, texts and stamps; the text and the stamp tool also drag a text or a stamp. Only the topmost one under the pointer moves (stamps, texts, pen, highlighter), onto the page shown where it is dropped, as one undo step; a tap of the mover does nothing.
- **ANN-053** [v2·done·M12] The annotation tools are, in this order, highlighter, pen, the stamp tools, text, mover and eraser, followed by undo and redo; a strip too short for one column has two.
- **ANN-054** [v2·done·M12] Where the stamp to be placed would overlap a stamp, the stamp tool shows the move cursor instead of the preview, a tap places nothing and a drag moves that stamp.
- **ANN-055** [v2·done·M12] A setting offers 1 (default) to 5 stamp tools, set with minus and plus; each has its own selected stamp, latest used stamps and size, and several are numbered from 1.
- **ANN-056** [v2·done·M12] A setting, on by default, gives pen, text and stamps one color; off, each keeps its own, starting from the pen's. All three use the pen's palette.
- **ANN-057** [v2·done·M12] A long press on the sample of the text or stamp menu shows the palette (in the stamp menu in place of the stamps), and a long press on one of its colors opens the color chooser.
- **ANN-058** [v2·done·M12] The full stamp list is one grid that scrolls vertically only, in the order glasses, fingering, arrows, bowing, breaths, articulation, accidentals, dynamics with cresc. and decresc. (italic), navigation, letters and numbers.
- **ANN-059** [v2·dropped·M12] In the tool menus the selected color and the selected stamp are marked by a thin dark ring like that of the highlighter cursor. *(Replaced by ANN-060, V2-M15b.)*
- **ANN-060** [v2·done·M15b] In the tool menus the chosen color carries a check mark on its color circle, black or white by the better contrast, and the chosen stamp has the selected look of a Material toggle. Replaces ANN-059.
- **ANN-061** [v2·done·M15b] The full stamp list in a bottom sheet takes the sheet's width and has as many columns as fit; in a menu beside the tool it has five.
- **ANN-062** [v2·todo·M17] Pen, highlighter, eraser, text, stamp and mover work on the full pages of normal mode, with the pen and finger rules of drawing; there is no annotation mode. One undo history covers every editing tool.

## NAV — Navigation and input

- **NAV-001** [v1·done·M13] All inputs (keys, wheel, taps, swipes, pinch) are translated into semantic commands by one input layer driven by `T:keymap`; components react to commands only.
- **NAV-002** [v1·changed·M13] Keys (`T:keymap`): next = PageDown, ArrowRight, ArrowDown, Space; previous = PageUp, ArrowLeft, ArrowUp, Shift+Space; first = Home; last = End. Keys with Ctrl, Alt or Meta are ignored. *(Changed in V2 → NAV-021, V2-M7.)*
- **NAV-003** [v1·done·M13] In annotation and presentation mode next/previous move one slide, first/last the first/last slide; there is no wrap-around.
- **NAV-004** [v1·changed·M13] Auto-repeated key events are ignored (`T:gestures.allowKeyRepeat`). *(Changed in V2 → NAV-029, V2-M13.)*
- **NAV-005** [v1·changed·M13] In organization mode next/previous scroll to the next/previous page and first/last to the first/last page. *(Changed in V2 → NAV-032, V2-M13.)*
- **NAV-006** [v1·done·M13] Tap zones in annotation and presentation mode split the viewport width by `T:gestures.tapZones`: left = previous, right = next, center = toggle presentation/annotation mode. They are off while a drawing tool is active.
- **NAV-007** [v1·done·M13] A tap is a single pointer with duration ≤ `T:gestures.tapMaxDurationMs` and movement ≤ `tapMaxMovePx`; a mouse click counts as a tap.
- **NAV-008** [v1·done·M13] A swipe moves ≥ `T:gestures.swipeMinDistanceFraction` of the viewport width, within `swipeMaxAngleDeg` of horizontal, at ≥ `swipeMinVelocityPxPerMs`; swipe left = next, swipe right = previous.
- **NAV-009** [v1·done·M13] Swipes navigate in presentation mode always, and in annotation mode only at fit zoom with no drawing tool active.
- **NAV-010** [v1·done·M13] Vertical swipes do nothing on slides.
- **NAV-011** [v1·done·M13] Wheel at fit zoom in annotation and presentation mode: normalized deltas (`T:gestures.wheel`) accumulate; reaching `stepThresholdPx` turns one slide, then wheel input is ignored until `idleResetMs` without events or `cooldownMs`, whichever is longer.
- **NAV-012** [v1·done·M13] When zoomed in, the wheel pans (Shift+wheel horizontally) and never turns slides.
- **NAV-013** [v1·done·M13] Ctrl+wheel and trackpad pinch zoom around the pointer (factor exp(−deltaY × `T:gestures.wheel.zoomSensitivity`)) in annotation and organization mode.
- **NAV-014** [v1·changed·M13] Touch pinch zooms around the pinch center between `T:zoom.min` and `T:zoom.max`; one finger pans a zoomed view. *(Changed → NAV-034, V2-M15b.)*
- **NAV-015** [v1·done·M13] In annotation mode zoom returns to fit on every slide change; in organization mode zoom persists across page changes.
- **NAV-016** [v1·done·M13] In organization mode a double tap outside bars and jump markers toggles between fit-width and `T:gestures.doubleTapZoomFactor` × fit-width (interval ≤ `doubleTapMaxIntervalMs`, distance ≤ `doubleTapMaxDistancePx`).
- **NAV-017** [v1·done·M13] Presentation mode is always at fit scale; zoom input is ignored.
- **NAV-018** [v1·changed·M13] Esc closes in this order: open popup, jump-target picking or selection, presentation mode (back to annotation mode). *(Changed → NAV-036, V2-M17.)*
- **NAV-019** [v1·done·M13] Pedals work in all modes and with a drawing tool active, because they arrive as keys.
- **NAV-020** [v1·done·M12] A slider and the previous/next buttons jump to a slide in annotation mode.
- **NAV-021** [v2·changed·M7] Keys with Ctrl, Alt or Meta are ignored, except Ctrl/Cmd+Z (undo) and Ctrl/Cmd+Shift+Z (redo); Cmd is used on macOS and iOS, Ctrl elsewhere. *(Changed → NAV-033, V2-M15b.)*
- **NAV-022** [v2·changed·M7] Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z work in annotation and organization mode, not in slide mode, not in settings mode and not while a text field has focus. *(Changed → NAV-037, V2-M17.)*
- **NAV-023** [v2·done·M13] During a touch pinch in annotation mode the content stays under the fingers: the zoom center follows the midpoint and the midpoint movement pans the view.
- **NAV-024** [v2·done·M13] At low zoom a pinch does not shift the content (pan clamp): the zoomed slide may sit off center, as long as it covers the whole place it takes at fit zoom. Wheel, buttons and one-finger pan follow the same limit.
- **NAV-025** [v2·done·M13] In slide mode, slide-change triggers (keys, pedals, taps, swipes, wheel, buttons) arriving within the dead time after a slide change are dropped, not queued.
- **NAV-026** [v2·done·M13] There are two dead times, global settings in the Slide mode section, shown in seconds with minus, value and plus like the other number settings: one for touch input (taps and swipes of a finger; default 0 s) and one for all other input (keys, pedals, mouse, wheel, buttons; default 1 s); 0 to 3 s in steps of 0.1 s, values in tunables; 0 switches one off. *(Amended in V2-M16: it was one setting for all input.)*
- **NAV-027** [v2·done·M13] The dead time affects slide mode only. The wheel lock (NAV-011) stays in every mode where it applies.
- **NAV-028** [v2·done·M11] In organization mode two fingers zoom around their midpoint and pan with it; one finger scrolls.
- **NAV-029** [v2·done·M13] In annotation and organization mode, holding a next or previous trigger (key, pedal, tap zone, previous/next button of the bottom bar) repeats its step until release: a repetition starts after `T:layout.longPressMs` and continues at an interval set in tunables, independent of the system's key repeat, and stops at the first or last slide or page; it never continues into another file. Tap zones stay off where NAV-006 switches them off; swipes and the wheel cannot be held. In slide mode holding does not repeat, and auto-repeated key events are ignored.
- **NAV-030** [backlog·todo·M13] One global setting in the Slide mode group, "double action goes back", off by default. *(Dropped for now by the owner, V2-M13 S4; see BKL-026.)*
- **NAV-031** [backlog·todo·M13] With NAV-030 on, in slide mode a next action turns only after `T:gestures.doubleActionIntervalMs` have passed without a second one. A second action of the same next trigger (key, pedal, tap zone, swipe, wheel) within that time instead does one previous step from the slide shown, and the waiting turn is dropped. Another navigation action within that time first turns the waiting step. The dead time (NAV-025) never drops the second of the two; a first action it drops starts no pair. Previous triggers act at once. With the setting off, nothing waits.
- **NAV-032** [v2·done·M13] In organization mode next and previous (keys, pedals and the bottom bar buttons) move the view by exactly one screen height where the current page is higher than the view, straight across page breaks, up to the start and the end of the file; the horizontal position stays. A press while the view still moves counts from where it is heading. Where a whole page fits in the view they move one page (ORG-050 for small pages). First and last go to the first and last page, and the page slider scrolls to a page. The page indicator keeps ORG-004: it changes when another page is at the middle of the view.
- **NAV-033** [v2·done·M15b] Keys with Ctrl, Alt or Meta are ignored, except Ctrl/Cmd+Z (undo), Ctrl/Cmd+Shift+Z (redo) and Ctrl/Cmd+plus and Ctrl/Cmd+minus, which zoom one step in annotation and organization mode instead of the browser's page and repeat while held, and Ctrl/Cmd+0, which returns to fit there (fit page in organization mode); Cmd is used on macOS and iOS, Ctrl elsewhere. Replaces NAV-021.
- **NAV-034** [v2·done·M15b] Touch pinch zooms around the pinch center between `T:zoom.min` and `T:zoom.max`, in annotation mode widened so that every percentage of the zoom choice can be reached (UIX-055); one finger pans a zoomed view. Replaces NAV-014.
- **NAV-035** [v2·todo·M17] In full screen mode a slide change is animated: the new slide pushes the old one sideways in the direction of the step. The duration is a global setting, default 0.5 s, up to 2 s in steps of 0.1 s; 0 s, or reduced motion asked by the system, means no animation. A further accepted trigger ends a running animation and turns at once.
- **NAV-036** [v2·done·M17] Esc and Back close in this order: open popup, the sidenav that lies over the app, jump-target picking or selection, presentation mode (back to annotation mode). Esc with the focus in a sidenav closes it, also one beside the app. Replaces NAV-018.
- **NAV-037** [v2·done·M17] Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z work in annotation and organization mode, not in presentation mode and not while a text field has focus. With the focus in the sidenav, or while it lies over the app, keys other than Esc stay with its controls. Replaces NAV-022.

## UIX — Layout and modes

- **UIX-001** [v1·changed·M7] The modes are organization, annotation and presentation; the current mode is global state. *(Changed in V2 → UIX-025, V2-M5.)*
- **UIX-002** [v1·changed·M7] A segmented three-icon control switches modes, in the same place in both layouts; the active mode is filled, the others outlined; it is hidden in presentation mode. *(Changed in V2 → UIX-037, V2-M6.)*
- **UIX-003** [v1·done·M7] The layout is compact if viewport width < `T:layout.compactMaxWidthPx` or height < `compactMaxHeightPx`, else expanded.
- **UIX-004** [v1·changed·M7] Compact annotation layout: top bar with tab switcher, open-file, mode switch, undo, redo; bottom bar with previous, "slide x of n", next, zoom −, zoom +, zoom reset; one floating button expands to pen, highlighter, eraser; aspect-ratio buttons and the version info sit in the overflow menu. *(Changed in V2 → FIL-021, V2-M6; undo and redo → UIX-033/034, V2-M7.)*
- **UIX-005** [v1·changed·M7] Expanded annotation layout: tab bar on top; vertical tool strip on `T:layout.toolStripSide` with pen, highlighter, eraser, undo, redo; popup next to it; the same bottom bar plus the aspect-ratio buttons. *(Changed in V2 → FIL-021, V2-M6; undo and redo → UIX-033, V2-M7.)*
- **UIX-006** [v1·changed·M7] Organization layout uses the same frame; the tool strip is replaced by level selector, marks-list button and overflow; the bottom bar shows "page x of n", previous, next and zoom buttons. In compact layout the organization controls sit behind one overflow button that opens a sheet. *(Changed in V2 → ORG-042, V2-M10.)*
- **UIX-007** [v1·changed·M7] Bars are `T:layout.barHeightPx` high, touch targets are at least `minTouchTargetPx`, icons are monochrome, bars never grow; additional controls go into overflow menus. *(Changed in V2-M15b → UIX-047: sizes and shapes are Material's.)*
- **UIX-008** [v1·done·M7] Bars stay visible in annotation and organization mode; there is no auto-hide.
- **UIX-009** [v1·done·M13] Presentation mode shows only the slide and the progress line, with no bars.
- **UIX-010** [v1·done·M7] One icon set (Material Symbols Outlined, self-hosted) provides all icons; names are in `T:icons`.
- **UIX-011** [v1·changed·M7] A toggled control has a filled `T:colors.accent` background and `onAccent` icon; an untoggled control has a transparent background. Exception: the active pen or highlighter button is filled with the tool's current stroke color, with a dark or light icon (`T:colors.iconDefault` / `onAccent`) by contrast. *(Changed in V2-M15b → UIX-048: toggled controls look like Material toggles.)*
- **UIX-012** [v1·dropped·M7] Disabled controls use `T:layout.disabledOpacity` and cannot be focused. *(Dropped in V2-M15b: the disabled look and focus are Material's, DEC-222.)*
- **UIX-013** [v1·dropped·M7] Popups close on outside tap, Esc or Android back. *(Dropped in V2-M15b: covered by UIX-050.)*
- **UIX-014** [v1·changed·M7] Tooltips appear after `T:layout.tooltipHoverDelayMs` hover or `longPressMs` long press. After a long press by touch the tooltip stays for `T:layout.tooltipTouchLingerMs` after release, or until the next touch. *(Changed in V2 → UIX-039, V2-M13.)*
- **UIX-015** [v1·changed·M7] An info icon shows the version string (PIP-005) in a small popover. *(Changed in V2 → UIX-035, V2-M6.)*
- **UIX-016** [v1·done·M7] The layout works from `T:layout.minSupportedWidthPx` to `maxSupportedWidthPx` without page-level horizontal scrolling.
- **UIX-017** [v1·done·M7] Bars respect safe-area insets; the orientation follows the OS and is never locked.
- **UIX-018** [v1·done·M13] Entering presentation mode keeps the current slide; it deactivates the drawing tool and resets zoom.
- **UIX-019** [v1·done·M13] In presentation mode the mouse cursor hides after `T:layout.cursorHideMs` without movement.
- **UIX-020** [v1·done·M13] A green line of `T:layout.progressLineHeightPx` at the bottom edge shows progress = index / (n − 1) of the current slide (100% when n = 1); it is not interactive.
- **UIX-021** [v2·done·M5] Settings in the settings mode are abstract and non-technical; algorithm parameters are tunables (exception: the detection popup, DET-030).
- **UIX-022** [v2·done·M6] Wherever a long press is specified, holding the mouse button for `T:layout.longPressMs` is the desktop equivalent; no control has a right-click action.
- **UIX-023** [v2·done·M5] "Reset all settings" in the General group resets, after confirmation, all user settings: palette colors, thicknesses, language, highlight mode, marks visibility, dead time, suppressed warnings, per-file choices and first-run hints.
- **UIX-024** [v2·done·M5] "Reset all settings" never changes file content (marks, annotations).
- **UIX-025** [v2·changed·M5] Settings is a fourth mode, opened by the rightmost top-bar button (a gear icon since V2-M16 S3; help and info follow it); on a narrow top bar it is an entry of that button's menu (UIX-052). *(Changed → UIX-068, V2-M17.)*
- **UIX-026** [v2·done·M5] The Settings area (UIX-074) groups its settings into sections. *(Text amended in V2-M16 and V2-M17.)*
- **UIX-027** [v2·dropped·M5] Tooltips stay completely inside the screen at every edge. *(Dropped in V2-M15b: tooltip placement is Material's, DEC-222.)*
- **UIX-028** [v2·dropped·M5] Tooltips may wrap to several lines up to a maximum width in tunables. *(Dropped in V2-M15b: the tooltip width is Material's, DEC-222.)*
- **UIX-029** [v2·done·M5] Every icon name used by the app is in `T:icons` and exists in the generated sprite; a test checks both.
- **UIX-030** [v2·done·M5] `docs/icons.md` describes where icons live, how to replace one and which test covers it.
- **UIX-031** [v2·changed·M14] Desktop browsers show no page-level scroll bar at the right edge; scroll bars inside the PDF area stay. *(Changed → UIX-042, V2-M14.)*
- **UIX-032** [v2·dropped·M14] A test places tooltips at all four screen edges in organization, annotation and settings mode and asserts they stay inside the screen. *(Dropped in V2-M15b with UIX-027, DEC-222.)*
- **UIX-033** [v2·done·M7] Undo and redo buttons belong to the tool area in annotation and organization mode: in the tool strip in expanded layout, in the sheet of the tools in compact layout (UIX-050). They are disabled when their history is empty (ANN-016).
- **UIX-034** [v2·done·M5] The top bar contains no undo or redo button in any layout.
- **UIX-035** [v2·changed·M6] The settings mode shows the version string (PIP-018) below its groups, in every layout; there is no info popover. *(Changed → UIX-064, V2-M16; the version was removed from the settings in S2.)*
- **UIX-036** [v2·changed·M6] The expanded layout has no overflow button in the top bar, and no layout has a button that saves a copy. The More button of the compact bottom bar shows in annotation mode only (it holds the slide-ratio buttons). *(Changed → SLD-032, V2-M17.)*
- **UIX-037** [v2·changed·M6] The top bar switches modes with a segmented three-icon control (the active mode filled); below `T:layout.compactMaxWidthPx` width it is one button with the current mode's icon that opens the three. It is hidden in presentation mode. *(Changed in V2-M15b → UIX-052.)*
- **UIX-038** [v2·done·M6] All text of the app uses one modern sans-serif font of the device (`T:typography.fontFamily`); no font file is loaded.
- **UIX-039** [v2·changed·M13] Tooltips appear after `T:layout.tooltipHoverDelayMs` hover or `longPressMs` long press; after a long press by touch the tooltip stays for `T:layout.tooltipTouchLingerMs` after release, or until the next touch. Exception: the previous and next buttons of the bottom bar show their tooltip on hover only, since holding them repeats (NAV-029). *(Changed in V2-M15b → UIX-049: delays and linger are Material's configuration.)*
- **UIX-040** [v2·changed·M13] A menu opens at the control that opens it, touching it, in every layout, and is moved sideways only as far as needed to stay on screen: the More menu, the mode choice, the recent files and the small choices of the organization tools. The file list stays full width directly below the file entry (FIL-027). On compact layouts the large panels stay sheets: organization tools, detection parameters, marks list, page and slide slider, tool settings. *(Changed in V2-M15b → UIX-050: placement is the library's.)*
- **UIX-041** [v2·dropped·M14] Every menu, list and popup that opens (also the marks list and the file list) lies completely inside the window in every layout; content that does not fit scrolls inside it, down to the last entry. A panel beside the tool strip opens downward from its control, and upward where there is too little room below. *(Dropped in V2-M15b: what stays in the window and scrolls is the library's, UIX-050.)*
- **UIX-042** [v2·done·M14] Organization mode shows no vertical scroll bar on desktop; wheel, touch, keys, page buttons and slider scroll as before. The horizontal bar of a zoomed page stays, and so does the scrolling of other screens (settings, lists, menus).
- **UIX-043** [v2·done·M14] The browser's context menu opens nowhere in the app (right click, menu key, touch or pen long press), except in text fields, where it stays for copy and paste.
- **UIX-044** [v2·dropped·M15b] Every control, menu, popup, sheet, dialog, list, form field, notice, tooltip and progress indicator is an Angular Material component. Behaviour without a Material component uses the Angular CDK. Own UI is allowed only for what is listed with a reason in `docs/material-exceptions.md`; a new entry needs the owner's approval. `npm run lint` enforces it. *(Dropped in V2-M15b: a standing rule in `AGENTS.md`, enforced by `check:material` in `npm run lint`; it needs no test.)*
- **UIX-045** [v2·dropped·M15b] The look is the Material 3 theme in one place, `src/app/ui/theme/`. Looks change only through theme and component tokens; no styling of Material internals (`.mat-…`, `.mdc-…`, `::ng-deep`) outside that folder. *(Dropped in V2-M15b: a standing rule in `AGENTS.md`, enforced by `check:material` in `npm run lint`; it needs no test.)*
- **UIX-046** [v2·done·M15b] App-independent UI lives in `src/app/ui/` and imports no music-domain code (lint-enforced), so it can be extracted as a template.
- **UIX-047** [v2·done·M15b] Bars are `T:layout.barHeightPx` high and never grow; additional controls go into menus. Touch targets are at least `T:layout.minTouchTargetPx`; icons are monochrome; a tool button has no outline. Replaces UIX-007.
- **UIX-048** [v2·done·M15b] The active pen or highlighter button is filled with the tool's current stroke color, with a dark or light icon (`T:colors.iconDefault` / `onAccent`) by contrast. Replaces UIX-011.
- **UIX-049** [v2·done·M15b] The previous and next buttons of the bottom bar show no tooltip on touch, since holding them repeats (NAV-029). Replaces UIX-039.
- **UIX-050** [v2·changed·M15b] A menu or popup opens at the control that opens it; where it lies and how it stays in the window, scrolling what does not fit, is the library's (Material menu, CDK overlay). The file list is as wide as the screen, directly below the top bar (FIL-056). On compact layouts the annotation tools, the organization tools, the detection parameters, the marks list, the page and slide slider and the tool settings are bottom sheets at the bottom edge of the screen, over the bottom bar. A press outside, Esc or Back closes any of them; the detection parameters leave the page behind them in use. Replaces UIX-013, UIX-040, UIX-041. *(Changed → UIX-056, V2-M15b.)*
- **UIX-051** [v2·done·M15b] On compact layouts, with an annotation or organization tool active, a press on the floating button switches the tool off; the next press opens the sheet of the tools. A pick in the sheet of the annotation or organization tools closes it.
- **UIX-052** [v2·changed·M15b] The top bar switches modes with a segmented three-icon control (the active mode filled). Below `T:layout.compactMaxWidthPx` width it has instead one menu button, rightmost, whose menu lists the three modes and then the settings, each with icon and name; the current one is marked, and presentation is disabled without a file. It is hidden in presentation mode. Replaces UIX-037. *(Changed → UIX-077, V2-M17.)*
- **UIX-053** [v2·done·M15b] On compact layouts, while an annotation tool is active, the floating button has the pressed look: filled with the color of the pen, highlighter, text or stamp tool as in UIX-048, with Material's pressed colors for the eraser and the mover.
- **UIX-054** [v2·done·M15b] On compact layouts the bottom bar has no zoom in and zoom out buttons, in annotation and organization mode; there the zoom follows pinch, wheel and keys (NAV-033) and the zoom choice (ORG-058, UIX-055).
- **UIX-055** [v2·done·M15b] The annotation bottom bar ends with the same zoom controls as organization mode (ORG-058): zoom out and zoom in (not on compact layouts, UIX-054), then the percentage button with its choice of fit page, fit width and `T:zoom.percentages`. "Fit page" is the whole slide, "fit width" the slide as wide as its place, and 100 % the real size of the print. The choice takes the place of the reset button. Without a file its button is disabled and shows the percent sign alone, as in organization mode. The zoom returns to fit page on every slide change (NAV-015).
- **UIX-056** [v2·done·M15b] A menu or popup opens at the control that opens it; where it lies and how it stays in the window, scrolling what does not fit, is the library's (Material menu, CDK overlay). The file list is as wide as the screen, directly below the top bar (FIL-056). On compact layouts the annotation tools, the organization tools, the detection parameters, the marks list, and the tool settings are bottom sheets at the bottom edge of the screen, over the bottom bar. A press outside, Esc or Back closes any of them; the detection parameters leave the page behind them in use. The page and slide slider of compact layouts is a panel at the bottom bar, directly above it and as wide as it, so that the bar stays in view. Replaces UIX-050.
- **UIX-057** [v2·changed·M16] The settings entry is a gear (`T:icons.settings`) in every layout; the narrow top bar's one menu button keeps the three lines (`T:icons.mainMenu`). In the narrow menu (UIX-052) a divider separates the three modes from the entries below them (settings, help, info). *(Changed → UIX-077, V2-M17.)*
- **UIX-058** [v2·changed·M16] The settings page fits narrow windows: one column over the full width, rows of touch size, no horizontal scroll, no cut-off text (I18-006). *(Changed → UIX-068, UIX-074, V2-M17.)*
- **UIX-059** [v2·changed·M16] On wider windows the settings, help and info pages look like a web page: the content in a white column of a maximum width set in tunables, centred, with a grey area on both sides. *(Changed → UIX-068, V2-M17.)*
- **UIX-060** [v2·changed·M16] The settings have four sections: General (applies to all modes: language, hints, files) and one section each for organization, annotation and slide mode, holding the settings of that mode. Each setting is in exactly one section. *(Changed → UIX-074, V2-M17.)*
- **UIX-061** [v2·changed·M16] The settings page has the title "Settings" and, directly next to it, the reset button ("Reset all settings", with its confirmation). *(Changed → UIX-074, V2-M17.)*
- **UIX-062** [v2·changed·M16] Settings and help are two pages in place of the work area. The top bar has one menu button next to the three mode buttons; its menu holds settings and help ("Info"), and in the narrow top bar the three modes above them (UIX-052, UIX-057). Their texts are in the translation layer and part of the completeness and fit tests (I18-005, I18-006). *(Changed → UIX-068, UIX-077, V2-M17.)*
- **UIX-063** [v2·changed·M16] The help page is a short manual in sections with the titles of the settings page: the usual way from a new PDF through detection and slides to annotations, the three modes, moving through the score, marks and playing order, annotating, the functions behind a long press (each with its control), files and saving, and the settings. Details are in expandable Material panels, closed at first and in a flat look that fits the text of the page. There is no intro screen or tutorial. *(Changed → UIX-075, V2-M17.)*
- **UIX-064** [v2·changed·M16] The last section of the help page, "Info", shows the version string (PIP-018) and the edition: web, free or pro (the customer-facing name of the paid edition; the internal edition stays `paid`). In web and free it also says that saving changes is not available and needs the pro edition, and lists what pro adds (EDN-019): saving changes into files, sending the document, keeping data between app starts, reading the app data embedded in a file. Replaces UIX-035. *(Changed → UIX-076, V2-M17.)*
- **UIX-065** [v2·changed·M16] In the settings, the names stand left-aligned in the left half of the page column (a long name wraps) and the controls right-aligned in the right half, also on narrow windows; a dropdown is 80% of the right half wide, and its text wraps instead of being cut off. The page title is larger and bold, the section titles smaller, in the accent colour; the reset button is a text button next to the title. The version is not shown in the settings (UIX-064). *(Changed → UIX-074, V2-M17.)*
- **UIX-066** [v2·done·M16] The text of the app is `T:typography.scalePercent` of the device's own default text size (the browser's or the system's setting is kept, the app scales it).
- **UIX-067** [v2·todo·M17] There are two modes, normal and full screen. A floating "Full screen" button with a full screen icon enters full screen mode; there is no mode switch. A tap in the center, Esc and Back leave it. Every file opens in normal mode.
- **UIX-068** [v2·done·M17] A sidenav on the right, over the full height of the window, holds a title row with a close button and the expandable areas Document (open by default), Settings, Help and Info. On wide windows (from `T:layout.sidenavWideMinWidthPx`) it stands beside the app, is open at start and can be closed and reopened; on medium widths it starts closed; beside the app it takes at most `T:layout.sidenavBesideMaxPercent` of the width. On compact layouts it is an overlay that starts closed. Opening, closing, Esc and the backdrop are Material's. A choice of the user holds until a change of the width gives another of the three layouts.
- **UIX-069** [v2·todo·M17] On expanded layouts the organization tools stand left of the score, the drawing tools right of it and the sidenav right of those. At most one tool of both is active.
- **UIX-070** [v2·todo·M17] On compact layouts one floating tool button at the bottom right opens all tools in sections; the Full screen button is separate, at the bottom left.
- **UIX-071** [v2·todo·M17] A tool strip higher than the window is slid up and down by dragging with mouse or touch or with the wheel, each strip by itself, without a visible scroll bar. A drag presses no button.
- **UIX-072** [v2·todo·M17] The Info area has a privacy note that says which data the app stores on the device in this edition, that it has no accounts, analytics or tracking, and for the web app what its host logs.
- **UIX-073** [v2·todo·M19] The app has one color theme derived from its branding; the web theme color, the Android status bar and the splash screen match it, and text and icons meet WCAG AA contrast.
- **UIX-074** [v2·done·M17] The Settings area has "Reset all settings" (a text button, with its confirmation) on top and four sections: General, Organization, Drawing and Full screen; each setting is in exactly one. The names stand left-aligned in the left half (a long name wraps), the controls right-aligned in the right half; a dropdown is 80% of the right half wide, and its text wraps instead of being cut off. The section titles are small, bold and in the accent colour; nothing scrolls sideways. Replaces UIX-060, UIX-061, UIX-065.
- **UIX-075** [v2·done·M17] The Help area is a short manual in sections: the usual way from a new PDF through detection and slides to annotations, the modes, moving through the score, marks and playing order, annotating, the functions behind a long press (each with its control), files and saving, and the settings. Details are in expandable Material panels, closed at first and in a flat look. There is no intro screen or tutorial. Replaces UIX-063.
- **UIX-076** [v2·done·M17] The Info area shows the version string (PIP-018) and the edition: web, free or pro (the customer-facing name of the paid edition; the internal edition stays `paid`). In web and free it also says that saving changes is not available and needs the pro edition, and lists what pro adds (EDN-019). Replaces UIX-064.
- **UIX-077** [v2·done·M17] The top bar switches modes with a segmented three-icon control (the active mode filled), followed by a menu icon button that opens and closes the sidenav. Below `T:layout.compactMaxWidthPx` width it has instead that button alone, whose menu lists the three modes (the current one marked, presentation disabled without a file) and, below a divider, the sidenav. It is hidden in presentation mode. Replaces UIX-052, UIX-057.

## PLT — Platforms

- **PLT-001** [v1·done·M1] Supported browsers: latest two versions of Chrome, Edge, Firefox and Safari (min 16.4) on desktop; Chrome, Firefox, Samsung Internet, Edge on Android; Safari on iPad and iPhone. The targets live in one `browserslist` config.
- **PLT-002** [v1·done·M3] The Android app has `minSdk` 29 (Android 10) in one Gradle location.
- **PLT-003** [v1·done·M1] Platform APIs (Fullscreen API, Wake Lock, File System Access, localStorage, IndexedDB, Capacitor plugins) may be used only in `adapters/` and the composition root; lint fails otherwise. The ports are PdfRenderer, PdfWriter, DetectionEngine, FileAccess, Fullscreen, WakeLock, Preferences, AppLifecycle, OpenWith, BackButton; each gets its implementations in the milestone that first needs it (see `architecture.md`).
- **PLT-004** [v1·done·M16] Presentation mode in browsers uses the Fullscreen API on entry (user gesture); leaving fullscreen with Esc switches to annotation mode; where the API is missing (iPhone Safari) only the app UI is hidden.
- **PLT-005** [v1·done·M16] Presentation mode holds a wake lock (browser Screen Wake Lock, Android keep-awake), releases it on exit and re-acquires it when the app becomes visible again.
- **PLT-006** [v1·todo·M16] Android presentation uses sticky immersive mode and draws under display cutouts (`shortEdges`); exiting restores the system bars.
- **PLT-007** [v1·todo·M16] The Android back button closes popups first, in presentation mode returns to annotation mode, and otherwise has the default behavior.
- **PLT-008** [v1·todo·M16] Android opens files through the Storage Access Framework with persistable read-write permission and writes in place; if write access is not granted the file is read-only (FIL-016). _Risk: the write is a truncating write, not atomic._
- **PLT-009** [v1·done·M2] The web app is a PWA: it works offline after the first load, and a new version activates only at the next app start, never mid-use.
- **PLT-010** [v1·changed·M15] Safari and Firefox have no in-place save; saving offers "save a copy". *(Changed in V2 → FIL-037, V2-M6.)*
- **PLT-011** [v1·changed·M17] On every push the E2E suite runs on Chromium, Firefox and WebKit, including Android and iPad/iPhone device profiles. *(Changed in V2 → TST-018, V2-M18.)*
- **PLT-012** [v1-optional·todo·M18] The `ios` Capacitor shell is committed; deployment target iOS 16.4; Info.plist declares PDF as a supported document type with open-in-place.
- **PLT-013** [v1-optional·todo·M18] iOS adapters provide: status bar and home indicator hidden in presentation, keep-awake, document picker with write access, "open with" via the URL-open event, safe-area insets.
- **PLT-014** [v1-optional·todo·M18] All iOS code is marked `// UNVERIFIED(ios)` until a tester has run it on a device.
- **PLT-016** [v1·done·M16] The browser fullscreen request is robust (found on Edge for Windows, where presentation mode stayed windowed): `WebFullscreen.enter()` tries `requestFullscreen({ navigationUI: 'hide' })`, then the plain call, then the `webkit` method; `exit()` and `active` follow `document.fullscreenElement`, not only the change event; a denied entry is retried once on the next gesture (navigation command) in presentation mode, never after Esc; the failure name goes to the developer console only.
- **PLT-017** [v2·todo·M18] iOS autosave and reopen are checked by a tester with files from the Files app, iCloud Drive and one other provider; until then the code stays `UNVERIFIED(ios)`.

## NFR — Non-functional

- **NFR-001** [v1·done·M17] A slide change completes in ≤ `T:budgets.slideChangeP95Ms` (95th percentile) with neighbors prefetched.
- **NFR-002** [v1·done·M17] While drawing, added latency stays ≤ `T:budgets.drawingMaxAddedLatencyMs` and no main-thread task exceeds `drawingMaxLongTaskMs`.
- **NFR-003** [v1·done·M8] One scheduler ranks work: input and drawing, then visible rendering, then neighbor prefetch, then saving, then detection; lower-priority work is paused or cancelled when higher-priority work needs the CPU.
- **NFR-004** [v1·done·M8] A bitmap cache with a byte budget (`T:resources.cacheBudgetByDeviceMemoryGb`, default `cacheBudgetDefaultBytes`) evicts least recently used bitmaps first.
- **NFR-005** [v1·done·M8] The device pixel ratio used for rendering is capped at `T:resources.devicePixelRatioCap`.
- **NFR-006** [v1·done·M8] No canvas exceeds `T:resources.maxCanvasPixels`.
- **NFR-007** [v1·done·M9] Zoomed views (organization pages and slides) render only the visible tiles, each at most `T:resources.tileSizePx` wide and high.
- **NFR-008** [v1·done·M8] Stale render tasks are cancelled when the view changes.
- **NFR-009** [v1·changed·M8] Inactive tabs release their bitmaps and keep only lightweight document data. *(Changed in V2 → NFR-020, V2-M6.)*
- **NFR-010** [v1·done·M8] Under memory pressure the app degrades in this order: drop prefetch, lower render resolution, free inactive tabs' bitmaps; it never fails outright.
- **NFR-011** [v1·done·M10] Every OpenCV object is released in a `finally` block.
- **NFR-012** [v1·done·M10] OpenCV.js is loaded only inside the detection worker, lazily on first use, from the app's own assets (no CDN).
- **NFR-013** [v1·done·M15] There is no hard PDF size limit; a failed save shows the error icon and does not crash.
- **NFR-014** [v1·done·M1] The initial bundle stays within `T:budgets.initialBundleKbGzip` (Angular build budget).
- **NFR-015** [v1·todo·M16] After the OS kills the WebView, the next start restores tabs and positions; unsaved loss is limited to the autosave delay.
- **NFR-016** [v1·todo·M17] A reference PDF with 100+ pages (one scanned) runs within the budgets on a mid-range small tablet.
- **NFR-017** [v2·done·M1] No library, font or other resource is loaded from a third-party host at runtime.
- **NFR-018** [v2·done·M1] An E2E test on the production build fails when the app requests anything whose origin is not its own (except `data:` and `blob:`), in Chromium, Firefox and WebKit.
- **NFR-019** [v2·done·M1] Production builds are minified and contain no source maps.
- **NFR-020** [v2·done·M6] When a file becomes inactive its rendered bitmaps are released at once, not only under memory pressure; a memory test with 30 real PDFs checks it.
- **NFR-021** [v2·done·M14] After every zoom, tiles are re-rendered and placed correctly in all three modes.
- **NFR-022** [v2·done·M14] Visible pages and tiles are never left blank after scrolling, zooming, page jumps or mode changes.
- **NFR-023** [backlog·todo·M14] Rendering keeps visible-first priority, cancels stale requests and uses a bounded queue.
- **NFR-024** [v2·dropped·M14] A watchdog periodically re-requests any empty visible area at the lowest priority, at most one request per tick. *(Dropped before V2-M14, owner decision, DEC-217.)*
- **NFR-025** [v2·done·M2] Rendering, detection and display work on a working raster whose size depends only on the page size and the view (rebuilt only after a lost raster, NFR-028), never on the resolution of the PDF's images. The working raster of a page that shows only its scan (the conditions of DET-037) is made from the scan's samples by OpenCV (area averaging where it shrinks), not by a render. Renders from the source for a region zoomed beyond the working resolution run one request at a time. The exceptions are detection of a scan from its samples (DET-037), which builds no working raster, and at its own resolution (DET-036), which renders that page from the source.
- **NFR-026** [v2·done·M2b] While a page is among the most recently rendered ones (`T:pdf.warmPagesByDeviceMemoryGb`), the renderer keeps pdf.js's parsed page content and decoded source images: regions of the same page rendered one after another decode the page's source images once, not once per region. The state of a page is released when it leaves that set, when its document is destroyed and when its tab becomes inactive (NFR-020).
- **NFR-027** [v2·done·M2b] Displays up to 4K (3840×2160 physical pixels, `devicePixelRatio` up to `T:resources.devicePixelRatioCap`) show slides at full device resolution: the slide canvas never exceeds `T:resources.maxCanvasPixels`, and prefetching a neighbor never evicts the current slide from the bitmap cache. Where the cache budget of the device cannot hold the current slide and its prefetched neighbors, prefetch is reduced (`prefetchNeighbors` becomes smaller) before the render resolution is lowered.
- **NFR-028** [v2·done·M3] A working raster that comes back transparent (the browser dropped the canvas, seen in WebKit on large scans) is never used: pdf.js paints every rendered page opaque, so a small copy of the finished raster is read back (`T:resources.rasterProbeSize`) and a transparent sample means lost. A lost raster is rebuilt up to `T:resources.rasterLostRetries` times (the oldest other working raster is freed first) and then fails with `out-of-memory`, so detection reports the page as failed instead of 0 systems. An opaque flat raster may be a really white page and is accepted as it is (counted for diagnosis). Rebuilds are not counted as renders of the page in NFR-025. Large scans came back as blank pages in WebKit without any error, which this check cannot tell from white pages. So in every browser alike pdf.js decodes pictures with its own code and hands over their samples (no `ImageDecoder`, no bitmaps in its worker), and what the app makes of a plain scan's samples, it makes with OpenCV: the browser only takes over the finished pixels (DEC-182).

## ARC — Architecture rules

- **ARC-001** [v1·done·M1] The folders `core/`, `ports/`, `adapters/`, `state/`, `input/`, `features/`, `config/` exist; ESLint boundary rules allow only inward dependencies and CI fails on violations.
- **ARC-002** [v1·done·M1] `core/` imports nothing from Angular, the DOM or third-party libraries and is deterministic.
- **ARC-003** [v1·done·M1] The app uses standalone components, signals, OnPush, zoneless change detection and strict TypeScript, following the current official Angular style guide and `ng generate` naming.
- **ARC-004** [v1·done·M1] All numbers, colors, icon names and key bindings come from `src/config/tunables.ts`.
- **ARC-005** [v1·done·M4] Errors cross port boundaries as typed results; the UI shows icons, not messages.
- **ARC-006** [v1·done·M13] A single place in the input layer decides whether a pointer draws or navigates.
- **ARC-007** [v2·done·M1] V2 keeps the V1 layers, ports and import matrix; a change to them needs a decision entry in `docs/decisions.md` first.
- **ARC-008** [v2·done·M1] Every value in `src/config/tunables.ts` has a comment with unit and meaning; a check fails on a numeric value without one.
- **ARC-009** [v2·done·M3] Tunables and the feature configuration are bundled at build time; nothing of them is loaded at runtime.

## PIP — Pipelines and versioning

- **PIP-001** [v1·changed·M1] Pipeline `lint-test` runs on every push to every branch (not on tag pushes): lint, lint self-test, unit tests and the production build. E2E on three engines runs in the separate workflow `e2e` on every push, one job per Playwright project (nine in parallel), each building for itself; it is temporarily optional: `deploy-web` and `android` do not wait for it (DEC-100). No artifacts are used (free-account storage quota). *(Changed in V2 → PIP-012, V2-M1.)*
- **PIP-002** [v1·done·M1] Pipeline `deploy-web` builds and deploys to Firebase Hosting, triggered by `workflow_run` after a successful `lint-test` on any branch (each branch push deploys to the live channel).
- **PIP-003** [v1·done·M3] Pipeline `android` builds a signed APK and uploads it to Firebase App Distribution, triggered like PIP-002; the owners group gets every build, the Android tester group builds of `main` only.
- **PIP-004** [v1-optional·todo·M18] Pipeline `ios` runs an unsigned simulator build on a macOS runner, triggered like PIP-002.
- **PIP-005** [v1·changed·M2] The version string is `git describe --tags --always --long` (checkout with full history), injected at build time and shown in the app (UIX-015). *(Changed in V2 → PIP-018, V2-M1.)*
- **PIP-006** [v1·changed·M3] Android `versionName` is the version string and `versionCode` is the commit count. *(Changed in V2 → PIP-019, V2-M1.)*
- **PIP-007** [v1·done·M1] Pipelines 2–4 share a composite action that builds the web app.
- **PIP-008** [v1·done·M0] Signing keys and Firebase credentials exist only as GitHub secrets; their names are listed in `docs/milestones/V1-M00.md`.
- **PIP-009** [v1·done·M2] Milestone `V1-M<m>` is tagged `v0.<m>.0` and fixes `v0.<m>.<p>`; the release of v1 additionally tags the commit of the last included milestone `v1.0.0`; a tag deploys nothing by itself.
- **PIP-010** [v1-optional·todo·M18] Pipeline `ios` also builds a signed ad hoc IPA and uploads it to Firebase App Distribution (owners group on every run, iOS tester group on `main` only) when the Apple signing secrets exist; without them these steps are skipped and the pipeline stays green.
- **PIP-011** [v2·done·M1] Every workflow can be started manually (`workflow_dispatch`).
- **PIP-012** [v2·done·M1] `lint-test` (lint, unit tests, build) runs on every push; the `e2e` workflow runs on pull requests to `main`, on tags and manually, not on every push.
- **PIP-013** [v2·done·M1] A check in `lint-test` fails on unused exports or files.
- **PIP-014** [v2·done·M1] A check in `lint-test` fails on unused dependencies in `package.json`.
- **PIP-015** [v2·done·M1] A license check in `lint-test` fails when a production dependency has a license outside an allow-list; GPL and AGPL are never allowed.
- **PIP-016** [v2·done·M1] Coverage is reported per kind of test (unit, integration, E2E and emulator, real-PDF detection, performance) in the CI job summary; a kind without coverage numbers reports its test count.
- **PIP-017** [v2·done·M1] No coverage threshold fails a build.
- **PIP-018** [v2·done·M1] Users see only the version `vX.Y.Z` taken from the nearest tag; the full `git describe` string appears only in internal places.
- **PIP-019** [v2·done·M1] Android `versionName` is `X.Y.Z` (no `v`, no describe suffix).
- **PIP-020** [v2·done·M1] A build check fails when the web, Android and iOS versions differ; free and paid builds have the same version.
- **PIP-021** [v2·todo·M19] Store build numbers (Android `versionCode`, iOS build number) are the commit count, set by CI.
- **PIP-022** [v2·done·M8] Unused code is removed. `lint-test` fails on unused files, exports, declarations, imports, private members, parameters and dependencies (the compiler options `noUnusedLocals` and `noUnusedParameters`, ESLint, PIP-013, PIP-014); the rule for what no check finds is in `AGENTS.md`.
- **PIP-023** [v2·done·M10] `lint-test` fails on a translation key that no source uses, on a key that a source names and a language file lacks, and on an empty text.

## TST — Testing

- **TST-001** [v1·done·M4] Every `core/` function has unit tests written before its implementation; test names contain the requirement ID.
- **TST-002** [v1·done·M17] A golden detection corpus (engraved and scanned PDFs with expected system counts per page) runs in CI; every reported problem PDF joins it.
- **TST-003** [v1·done·M17] A round-trip test annotates, saves, reopens and checks that strokes and embedded data survive and the PDF still loads.
- **TST-004** [v1·done·M1] Playwright is configured with Chromium, Firefox and WebKit projects and phone and tablet device profiles.
- **TST-005** [v1·done·M1] Code that exists only for Safari/WebKit changes only together with a Playwright WebKit test.
- **TST-006** [v1·done·M17] A manual device checklist covers pedals, full screen, wake lock, "open with", in-place save and performance on a real Android tablet.
- **TST-007** [v1·done·M17] A tester checklist for iOS Safari (open, scroll, draw, save as a new file, presentation mode, pedal) is delivered with the hosted URL.
- **TST-008** [v1·done·M17] A performance test on the reference PDF fails the pipeline when a budget in `T:budgets` is exceeded.
- **TST-009** [v2·done·M1] Playwright projects cover desktop Chrome, Firefox and Safari, a small Android phone (about 360 × 640), a large Android phone, an Android tablet, iPhone and iPad.
- **TST-010** [v2·done·M2] The real-PDF corpus consists of a repository folder and a plain list of URLs; either may be empty. The owner provides nothing but the PDF files or their URLs.
- **TST-011** [v2·done·M2] URL-list PDFs are downloaded and cached by a script (run by tests and CI only); the script records each checksum on first download and verifies it afterwards; a failed download or a checksum mismatch skips the entry with a warning.
- **TST-012** [v2·dropped·M2] Every corpus PDF has a license note (source, license, date). Dropped: licenses are not tracked for the test corpus (owner decision).
- **TST-013** [v2·done·M2] An expectation file extending `e2e/corpus/expected.json` gives the number of systems per page for every corpus PDF.
- **TST-014** [v2·done·M2] One easy-to-use script (`npm run corpus`) does all corpus bookkeeping: it downloads the listed URLs, records checksums, and proposes expectation entries; it never overwrites an entry marked as reviewed unless called with `--force`.
- **TST-015** [v2·changed·M2] The corpus runs as detection regression test, except stress files (more than 100 pages), which are not run through detection; real PDFs replace the generated reference PDF in the performance tests: the largest file for the time to the first slide, the regular PDF with the most pages for slide changes, and the stress file for responsiveness while detection runs (scrolling, zooming, large jumps). *(Changed in V2 → TST-024, TST-025, V2-M3b.)*
- **TST-016** [v2·done·M2] Generated synthetic scores and the generated large reference PDF are removed; only the failure-case fixtures damaged, zero pages, blank page and encrypted stay.
- **TST-017** [v2·done·M14] Seeded random stress tests (page jumps, scrolling, zoom sequences, mode switches, rendering during detection) assert that no visible tile stays blank; the seed is printed on failure and budgets are in `T:budgets`.
- **TST-018** [v2·todo·M18] The whole E2E suite runs on every Playwright project; a test that cannot run on an engine is skipped explicitly with a reason.
- **TST-019** [v2·todo·M18] An Android emulator job runs a smoke test (open, detect, draw, save, reopen) of the paid app on at least an Android tablet image, on release tags and manually; it never blocks ordinary pushes.
- **TST-020** [v2·todo·M18] Every persistence-related feature is tested in both configurations: free and web persist nothing, paid persists.
- **TST-021** [v2·todo·M18] A low-memory stress test opens 40 real PDFs one after another and switches among them with a reduced heap limit; no crash, no blank tile, memory returns to a bounded level.
- **TST-022** [v2·done·M2b] A report-only performance profile (`e2e/perf/render-profile.spec.ts`) runs the regular real PDF in annotation and presentation mode at 3840×2160 (devicePixelRatio 1), 2560×1440 (1.5) and 1920×1080 (2) and prints, per run: slide canvas size, source renders split into raster builds and direct region renders, time from key press to repaint (median, 95th percentile), JS heap and bitmap cache bytes against the budget. It asserts nothing about speed; the 4K budgets in `T:budgets` are set by the owner after reading the numbers.
- **TST-023** [v2·done·M3b] Every corpus entry in `e2e/corpus/expected.json` names the suites it belongs to (`detection`, `load` or both) and may carry tags and an `engines` list; a validator (`scripts/lib/corpus-schema.mjs`) rejects an unknown suite, profile or engine, a `detection` entry without counts, a `load`-only entry with counts and a narrowed `engines` list without a note. The detection profiles (named ways to run detection, today the V1 levels, later parameter sets) are listed in `e2e/corpus/profiles.json`.
- **TST-024** [v2·done·M3b] The detection suite runs each reviewed `detection` entry once per profile (the default profiles plus the entry's own) on each engine of its `engines` list and compares the systems per page with the owner's reviewed counts. What a profile or an engine gives differently is recorded as a `deviation` with the exact numbers, which the run asserts; a change of detection algorithm or settings is a new profile, not a change of the reviewed counts.
- **TST-025** [v2·done·M3b] The load suite runs every `load` entry on Chromium: open until the first slide, then detection of the whole file in parallel with slide stepping, large jumps, scrolling, zooming and a pen stroke. It asserts that the requested page is displayed and drawn after each action, that the budgets of `T:budgets` hold (slide change, longest main-thread task, stroke latency, heap, first slide), and that the bitmap cache stays within its budget, no canvas exceeds `T:resources.maxCanvasPixels` and no more than `T:resources.schedulerMaxPerClass` tasks of a class run at once. Under CPU throttling it asserts correctness and these invariants only. It does not check detection results.
- **TST-026** [v2·done·M3b] A breach of a load-suite assertion fails the `perf` job (no retries); every measured value is written as a row to the job summary (entry, scenario, value, limit with tolerance, result), without an artifact.
- **TST-027** [v2·done·M3b] Each end-to-end engine job has a time limit derived from the measured run time of its detection suite, and each detection run has its own timeout scaled by the page count; a run that does not finish fails its test with the engine and the file, not only the job.
- **TST-028** [v2·done·M15b] A test proves something the app decides and fails when that breaks. Nothing tests what Material, the CDK, the browser or a library guarantees; the look, placement, size or timing of a library surface; the absence of things removed long ago; a tunable value restated; or what lint, the type check or the build already enforce.
- **TST-029** [v2·done·M15b] Each rule is proved once, at the lowest level that can show it: a `core/` or `state/` unit test, then a component test, then E2E. E2E is only for what needs a real browser (detection, rendering and pixels, pointer, touch and keys, files and saving, offline, engine-specific code, TST-005) and one path per feature through the whole app.
- **TST-030** [v2·done·M15b] A changed requirement replaces its tests in the same change. No test names only `changed` or `dropped` requirements; `npm run lint` fails on one.
- **TST-031** [v2·done·M15b] Pure logic specs run without a simulated browser, and E2E tests that would open and detect the same score and do not disturb each other are one test. A change that makes tests faster never changes what they check.
- **TST-032** [v2·done·M15b] Algorithms and technical behaviour are tested carefully, with their edge cases: everything in `core/` (detection, slide packing, playing order, geometry, zoom math, gestures), the logic of `state/` and `input/`, the adapters (files, PDF reading and writing, rendering, workers), resources and memory, schema and migration. The UI and its behaviour is less critical: per control or surface at most what the app decides there (it exists, what it does, when it is disabled), once, and no test of presentation details (order, icons, labels, classes, styles, layout) unless a requirement that protects the use of the app needs it (touch size, reachability, safe playing).

## STY — Stylus support (v1-optional)

- **STY-001** [v1-optional·dropped·M19] The first pointer event with `pointerType` `pen` sets a persisted flag `stylusSeen`. *(Dropped in V2 → ANN-019, V2-M11.)*
- **STY-002** [v1-optional·changed·M19] With `stylusSeen`, the pen draws and fingers zoom, pan, tap and swipe but never draw; tap zones and swipes work with a tool active. *(Changed in V2 → ANN-018, V2-M11.)*
- **STY-003** [v1-optional·dropped·M19] A setting "allow finger drawing" in the pen popup (default `T:stylus.allowFingerDrawingDefault`) lets fingers draw even with `stylusSeen`. *(Dropped in V2 → ANN-019, V2-M11.)*
- **STY-004** [v1-optional·done·M19] Touches are ignored while the pen is in contact or hovering and for `T:stylus.palmRejectionGraceMs` afterwards.

## EDN — Editions and feature switches

- **EDN-001** [v2·done·M3] The free edition saves nothing: no autosave, no saving, no Send to and no export.
- **EDN-002** [v2·done·M3] In the free edition annotations, marks and organization changes work in memory and are lost when the file closes.
- **EDN-003** [v2·done·M3] Actions switched off by the edition stay visible and disabled.
- **EDN-004** [v2·done·M3] The web app has exactly the feature set of the free edition.
- **EDN-005** [v2·done·M3] The free edition persists no app state: no settings, zoom, recent files, session restore or per-file choices. The exceptions are the app version of the first-run hints and the setting "Show hints" (HNT-004, HNT-005, DEC-241). *(Amended in V2-M16.)*
- **EDN-006** [v2·done·M3] The free feature set is defined per platform in two feature-configuration files in `src/config/` (`features.web.ts`, `features.native.ts`; the native file holds the free native set), separate from tunables; every switch has a comment; the paid native build switches every switch of the native file on.
- **EDN-007** [v2·done·M3] Each build bundles only its own feature configuration; features read their switch through an injection token, never the files.
- **EDN-008** [v2·done·M3] Every feature stays in the code base, including persistence, saving, recent files and session restore; free and web only switch it off.
- **EDN-009** [v2·done·M3] Switches of web-only organizational features exist in `features.web.ts` only; the native file does not contain them.
- **EDN-010** [v2·done·M3] One code base builds a free and a paid app for Android and for iOS; the feature set is chosen at build time.
- **EDN-011** [v2·done·M3] Tests prove that in the free configuration every paid feature is unreachable: no save control is enabled and no file write call is made.
- **EDN-012** [v2·done·M3] Tests prove that the paid configuration enables every feature.
- **EDN-013** [v2·done·M3] A shared feature switch (every switch except the web-only ones of EDN-009) missing in either configuration file, or a web-only switch present in the native file, fails the build.
- **EDN-014** [v2·done·M3] The web build with its default configuration stores no cookies, localStorage, sessionStorage or IndexedDB data, except the two localStorage keys `cm.v1.hints` and `cm.v1.setting.showHints` of the first-run hints (HNT-004, HNT-005, DEC-241); a test on the production web build checks this in Chromium, Firefox and WebKit. *(Amended in V2-M16.)*
- **EDN-015** [v2·done·M3] The PWA service worker may cache the app's own files.
- **EDN-016** [v2·done·M3] The web app starts empty on every start: session restore, recent files and permission re-grant are off.
- **EDN-017** [v2·changed·M6] The free and the paid edition differ only in saving changes into files and in keeping data between app starts. Every other feature is the same in every edition and has no feature switch (the web-only switches of EDN-009 excepted). *(Changed → EDN-019, DEC-223.)*
- **EDN-018** [v2·done·M15] Reading the app data embedded in a file (marks, playing order, systems, detection parameters, aspect ratios) has a feature switch, off in free and web; ink, text and stamps load in every edition.
- **EDN-019** [v2·done·M15] The free and the paid edition differ only in saving changes into files, sending the document, keeping data between app starts and reading the app data embedded in a file. Every other feature is the same in every edition and has no feature switch (the web-only switches of EDN-009 excepted); the one exception is the switch `firstRunHints` of the first-run hints, which is on in every edition (DEC-241). *(Amended in V2-M16.)* Replaces EDN-017.

## MRK — Marks, labels and bookmarks

- **MRK-001** [v2·done·M4] Every mark is stored on one system and one side: the left side holds start marks, jump targets and bookmarks; the right side holds jump starts, stops and slide breaks.
- **MRK-002** [v2·done·M4] Several jumps may start on the same system side; there are no plausibility checks.
- **MRK-003** [v2·done·M4] Setting a slide break where one exists removes it (toggle). *(Changed in V2-M10: stops no longer toggle, MRK-004.)*
- **MRK-004** [v2·done·M4] A file holds at most one stop; setting a new one replaces it, and setting it again on its system leaves it. *(Changed in V2-M10: formerly one stop per system.)*
- **MRK-005** [v2·done·M4] Stops and slide breaks cannot be set on the last system.
- **MRK-006** [v2·done·M4] A file has at most one start mark; setting a new one removes the previous one.
- **MRK-007** [v2·done·M4] A system side may hold several bookmarks.
- **MRK-008** [v2·done·M4] A new jump's pass number defaults to the number of existing jumps from the same start side plus one.
- **MRK-009** [v2·changed·M4] Every mark has the automatic label `<file name>:<page>:<system on page>`; for a mark within the same file the file name is omitted (`<page>:<system on page>`). *(Changed → MRK-051, V2-M10.)*
- **MRK-010** [v2·changed·M4] A jump's label is `<start label> -> <target label>`, followed by `×n` when its pass number n is greater than 1. *(Changed → MRK-052, V2-M10.)*
- **MRK-011** [v2·done·M4] Every mark may carry an optional user text, shown after the automatic label.
- **MRK-012** [v2·done·M4] A cross-file reference is stored in the source file and holds the target file name, page and system on page; the file name is the only file identity. A jump target may be such a reference; a bookmark sits on a system of its own file and may hold one as its target.
- **MRK-013** [v2·done·M4] Deleting a system deletes the marks stored on both its sides; marks on other systems stay.
- **MRK-014** [v2·done·M4] A page rerun keeps that page's marks only if the page's system count is unchanged; otherwise the marks of that page are deleted.
- **MRK-015** [v2·done·M6] A cross-file reference whose target system no longer exists is kept and counts as unresolved; edits in the target file never modify the source file.
- **MRK-016** [v2·done·M6] In slide mode a cross-file jump that cannot lead on (no or several files of the name, no access, the target line gone, or the target file still being read) ends the presentation at that position; once the target is available, the next page turn continues.
- **MRK-017** [v2·done·M6] Cross-file marks exist in every edition; in free and web they live only in the session.
- **MRK-018** [v2·done·M10] Mark tools act on systems, not on bars.
- **MRK-019** [v2·done·M10] The active areas of a system are its left and right ends, each a tunable ratio of the system width (start value 0.2).
- **MRK-020** [v2·done·M10] The right end takes jump start, stop and slide break; the left end takes jump target, start mark and bookmark; a tap on the wrong end does nothing.
- **MRK-021** [v2·done·M10] With the jump tool, the right end sets the jump start and the left end sets the jump target.
- **MRK-022** [v2·done·M10] Choosing a jump start prompts for the target; choosing a jump target first prompts for the start.
- **MRK-023** [v2·done·M10] After both ends of a jump are chosen, a stepper sets its pass number (integer ≥ 1), starting at the default of MRK-008.
- **MRK-024** [v2·done·M10] While a jump is half-defined, the chosen system is highlighted at the tapped end and every system, the chosen one included, is a candidate at the opposite end with the active-area width; the target directly after the start is not offered. *(Changed in V2-M10: the chosen system is a candidate too, so a jump can repeat it.)*
- **MRK-025** [v2·done·M10] The candidate opacity follows a tunable (`T:marks.candidate.fading`) with the abstract choices linear (default), exponential and constant (it was a setting until V2-M16), by the distance in systems in print order from the chosen system: the neighbors are at full strength; linear falls to the floor, exponential halves per half-life down to the floor, constant stays full. The parameters are tunables.
- **MRK-026** [v2·done·M10] A half-defined jump is cancelled by a tap in the viewer that is not on a candidate (also on the chosen end), Escape, Android back or the cancel icon. *(Changed in V2-M10: the chosen system's other end is a candidate.)*
- **MRK-027** [v2·done·M10] Marks are hidden in annotation mode unless the Display setting "Show marks while annotating" is on (default off); then their chips show on the slides, without lines and not tappable.
- **MRK-028** [v2·done·M10] Marks are never shown in slide mode.
- **MRK-029** [v2·done·M10] Creating a mark never scrolls the view, except for the user-triggered file switch of a cross-file mark.
- **MRK-030** [v2·done·M10] Labels have no length limit; a marker grows or wraps and never overlaps another marker or leaves the screen.
- **MRK-031** [v2·done·M10] Labels are shown inside the colored marker in organization mode and in the marks list.
- **MRK-032** [v2·done·M10] A selected mark offers a text field to edit its user text.
- **MRK-033** [v2·done·M10] Bookmarks take their colors cyclically from their own palette in tunables; jumps keep `T:colors.jumpPalette`.
- **MRK-034** [v2·done·M10] Start marks are green and stop marks red (tunables).
- **MRK-035** [v2·done·M10] Several marks on one system sit side by side.
- **MRK-036** [v2·done·M10] The stop marker is larger than the other markers and colored; the start marker has the same size and can carry a user text.
- **MRK-037** [v2·done·M10] A cross-file jump is picked by switching to the other file; either end may be picked first, and it is stored in the file of its start. Bookmarks never point into another file. The stepper opens where the second end was tapped. While the source file is open, the target file shows a chip for the jump that is neither selected nor edited there. *(Changed in V2-M10: formerly also cross-file bookmarks.)*
- **MRK-038** [v2·done·M10] A half-defined jump and the jump tool survive the file switch. A file name that two open files share can be neither end of a cross-file jump.
- **MRK-039** [v2·done·M10] Closing a file cancels a half-defined jump.
- **MRK-040** [v2·done·M10] The marks list exists in organization mode only and lists the marks in playing order; marks that are never reached follow dimmed, then the jumps of other open files that arrive here.
- **MRK-041** [v2·done·M10] The marks-list button is disabled when the file has no marks and no jump of another open file arrives in it.
- **MRK-042** [v2·changed·M10] Tapping a list item navigates to it and selects it; deleting from the list works as in V1 (swipe or trash icon). *(Changed → MRK-059, V2-M15b.)*
- **MRK-043** [v2·done·M10] Marks cannot be edited from the list, and the list has no filter.
- **MRK-044** [v2·done·M10] With no organization tool active, a tap on a marker selects its mark.
- **MRK-045** [v2·done·M10] A selected jump offers pass number, change target and delete.
- **MRK-047** [v2·done·M10] A selected start mark, bookmark, stop or slide break offers delete.
- **MRK-046** [v2·done·M10] In the marks list the start mark comes first.
- **MRK-048** [v2·done·M10] In the marks list a bookmark is placed where the playing position first reaches its system side.
- **MRK-049** [v2·done·M10] Bookmarks that are never reached are in the dimmed end group after the jumps and before breaks and stops.
- **MRK-050** [v2·done·M10] A long press (`T:layout.longPressMs`) on a jump chip goes to the other end of the jump; if that end is in another open file, the app switches to that file. If that file is not open, the rejected icon flashes.
- **MRK-051** [v2·done·M10] The automatic label of a mark names systems by their playing-order numbers, as shown on them (ORG-028): a slide break "<previous> | <next>", a stop "<previous>" (ORG-021), a start mark and a bookmark the numbers of their system ("–" for a system that is never played). A place in another file is named by the file name, followed by its playing-order numbers in that file while it is open.
- **MRK-052** [v2·done·M10] A jump's label is "<previous> → <next> ×<pass>" with the playing-order numbers as in ORG-018.
- **MRK-053** [v2·done·M10] The gap beside a marked system shows a line across the page: green before the start system, red after a stop, blue and dashed after a slide break. The line is on the page of its system; several lines in one gap lie apart.
- **MRK-054** [v2·done·M10] The start and the stop tool switch off after setting their mark; a rejected tap leaves the tool on.
- **MRK-055** [v2·done·M10] Of several stops in older data only the one that ends the playing order is kept, if none is reached the first in print order; opening the file alone is not a change to save.
- **MRK-056** [v2·done·M10] The controls of a selected mark (its actions, the pass stepper and the text field) open beside the tapped chip, aligned with its side of the page and kept inside the view.
- **MRK-057** [v2·done·M10] The fill of a marker chip is slightly transparent (`T:colors.markerFillOpacity`), so the print under it stays partly visible; its icon and label are solid.
- **MRK-058** [v2·done·M10] An active mark tool button is filled with the color of the mark it adds next.
- **MRK-059** [v2·done·M15b] Tapping a list item navigates to it and selects it; an item is deleted from the list only with its delete button, a swipe does nothing. Replaces MRK-042 and the swipe of ORG-021.
- **MRK-060** [v2·todo·M17] The active areas of a system (MRK-019) are shown as fills without an outline, with the opacity of the highlights at the outer edge of the system fading to fully transparent at the inner edge of the area: grey while a mark tool is active, and in their own colors for the candidates and the chosen end of a half-defined jump (MRK-025 fading applies on top).

## EXP — Export

- **EXP-001** [v2·dropped·M15] "Send to" produces one PDF in which ink, text and stamps are flattened into standard page content (they need not stay editable). *(Owner, DEC-223: no flattening.)*
- **EXP-002** [v2·changed·M15] The exported PDF carries the marks in its embedded metadata (current schema). *(Changed → EXP-008, DEC-223.)*
- **EXP-003** [v2·changed·M15] The exported PDF goes to the system share sheet where available, else it is saved as a local copy. *(Changed → EXP-009, DEC-223.)*
- **EXP-004** [v2·todo·M15] "Send to" works only in the paid native app; in free it is visible and disabled.
- **EXP-005** [v2·todo·M15] In desktop browsers "Send to" is visible and disabled and never downloads a file.
- **EXP-006** [v2·todo·M15] The app offers no printing.
- **EXP-007** [v2·todo·M15] Export never changes the original file, the working file or its autosave state.
- **EXP-008** [v2·todo·M15] "Send to" sends the document itself under its own name, in its current state with all notes and marks, stored as a save would store them; also when the file cannot be written. There is no separate export version.
- **EXP-009** [v2·todo·M15] The document goes to the system share sheet, which also offers saving it as a local file (Android: the app's own "Save to device" entry; iOS: "Save to Files").

## HNT — First-run hints

- **HNT-001** [v2·done·M16] Nine first-run hints exist in the wide layout, six in the narrow one (HNT-014), as tip bubbles (Material menu surface in a CDK overlay, pale primary colour) right of or beside the control or area they explain, in this order: open a file, detection progress, the detection tools, the mark tools, define a jump, define a slide break (both with an example for the user to try), change to annotation mode, choose another pre-defined pen colour , change to slide mode. A hint that explains a single button shows that button as if hovered.
- **HNT-002** [v2·done·M16] While "Show hints" is on, every start of the app shows each hint once, at the moment its step becomes relevant, whatever was seen in earlier starts; one bubble at a time, the next one after the previous is closed. A step the user has already taken is not shown as a hint.
- **HNT-003** [v2·done·M16] There are no hints for the refine tool and none for the detected systems.
- **HNT-004** [v2·done·M16] "Show hints" is a switch in the General settings group, available and stored in every edition, free and web included, under the feature switch `firstRunHints` (on in `features.native.ts` and `features.web.ts`). It is on at the first start and is switched on by every new app version; then it switches itself off once the user has seen every hint in one session, or cancelled them (HNT-009). Switched on by the user it stays on, and the hints show at every start, until the user switches it off. A change takes effect at the next complete start of the app: switched on, the hints show then; switched off, they stop at once. "Reset all settings" switches it on.
- **HNT-005** [v2·done·M16] The app version the hints were last due for is kept in every edition, free and web included, under the one key `hints`; with the setting of HNT-004 it is all that free and web keep between app starts (EDN-005, EDN-014, DEC-241). Another app version switches the hints on. What was seen is kept for the session only.
- **HNT-006** [v2·done·M16] Hint bubbles never block input: no backdrop, no focus trap. A tap on a bubble or anywhere else, or `T:hints.autoHideMs`, closes it.
- **HNT-007** [v2·done·M16] Hint bubbles stay inside the screen, keep `T:hints.marginPx` of free space from the window border and from the control they explain, and never cover that control; the placement is the library's (CDK connected overlay).
- **HNT-008** [v2·todo·M18] All hint texts exist in all seven languages.
- **HNT-009** [v2·done·M16] A close-all button on each bubble marks every hint of this version as shown: the user cancels the hints.
- **HNT-010** [v2·done·M16] A step already taken (a mode already entered, a tool already used) is not shown as a hint and counts as seen.
- **HNT-011** [v2·done·M16] Each bubble shows its place among the hints as "x/n"; the control it explains has no outline.
- **HNT-014** [v2·done·M16] In the narrow layout, where the tools are behind one button, the hints for the detection tools, the mark tools, jump, break and the pen colour are replaced by one hint per mode at that button, explaining the purpose of the tools of the mode; the x/n counts the hints of the layout in use, and the switch goes off once those were seen.
- **HNT-015** [v2·todo·M17] The first-run hints and the help describe the layout with sidenav, tool strips and the modes "normal" and "full screen".

## STO — Store publishing

- **STO-001** [v2·todo·M19] Four store listings exist: free and paid on Google Play and on the App Store.
- **STO-002** [v2·todo·M19] The paid app is a one-time purchase; the price is set at release.
- **STO-003** [v2·todo·M19] The application IDs and display names of the four listings are final before the first publication.
- **STO-004** [v2·todo·M19] The owner holds the Google Play Console and Apple Developer accounts.
- **STO-005** [v2·todo·M19] Business registration, tax number and imprint for the paid app are completed by the owner before the first paid release.
- **STO-006** [v2·todo·M19] The store privacy declarations state that no data is collected.
- **STO-007** [v2·todo·M19] The store listings carry a proprietary license text (EULA).
- **STO-008** [v2·todo·M19] App icon and favicon are generated from one source image of at least 1024 × 1024 pixels.
- **STO-009** [v2·todo·M19] A build check verifies that all required icon sizes and formats exist with the right dimensions and alpha rules.
- **STO-010** [v2·todo·M19] Store texts (name, short description, full description, what's new) exist for the free and the paid listing in all seven languages, within the stores' length limits.
- **STO-011** [v2·todo·M19] Store documents exist: privacy policy, data-safety and privacy answers, support information, age rating and Apple review notes.
- **STO-012** [v2·todo·M19] A list of screenshot suggestions per store exists.
- **STO-013** [v2·todo·M19] A one-page flyer exists as PDF and JPG; there is no video.
