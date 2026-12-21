# Device checklist

Manual tests that cannot be verified by the automated tests. Each item is **manual device test required** until the owner has run it and recorded the result here. The release checklist at the end (M17 S5) is the list to run on a real Android tablet before every release; the M16 tables above are the detailed items it builds on.

Result column: `todo` | `ok` | `fail (note)`.

## M16 S2 — Android immersive mode, keep awake, back button (PLT-005, PLT-006, PLT-007)

| # | Test | Req | Result |
|---|---|---|---|
| S2-1 | Enter presentation mode: status bar and navigation bar are hidden. | PLT-006 | todo |
| S2-2 | A swipe from a screen edge shows the bars transiently; they hide again by themselves. | PLT-006 | todo |
| S2-3 | On a device with a display cutout or rounded corners, the slide draws under the cutout; the progress line and the slide stay inside the bottom inset (`env(safe-area-inset-bottom)`). | PLT-006 | todo |
| S2-4 | Leave presentation mode: system bars are back, the layout is as before (no jump). | PLT-006 | todo |
| S2-5 | The screen stays on for 5 minutes without touch in presentation mode, and may time out normally after leaving it. | PLT-005 | todo |
| S2-6 | Open a system dialog (for example the share sheet or a permission prompt) from presentation mode and dismiss it: the bars are hidden again. | PLT-006 | todo |
| S2-7 | Back in presentation mode returns to annotation mode (the app stays open). | PLT-007 | todo |
| S2-8 | Back with a popup open closes the popup first. | PLT-007 | todo |
| S2-9 | Back in annotation mode with nothing open minimizes the app. | PLT-007 | todo |

PLT-006 and PLT-007 stay `todo` in `docs/requirements.md` until every item above is `ok`.

## M16 S3 — Android file access in place and "Open with" (PLT-008, FIL-018, FIL-019)

| # | Test | Req | Result |
|---|---|---|---|
| S3-1 | Open file: pick a PDF (and two at once); each opens in a tab. | PLT-008 | todo |
| S3-2 | Annotate, wait for the autosave, close the tab and reopen the file from the recent list: the ink is there. | PLT-008 | todo |
| S3-3 | Edit in place: after the autosave, open the same file in another viewer (for example the system PDF viewer) and check that the ink is in it. | PLT-008 | todo |
| S3-4 | Restart the app (swipe it away): the reopen of a picked file works without a new permission prompt (`isPersisted`). | PLT-008 | todo |
| S3-5 | "Open with" from the Files app, from a provider that grants write access: the file opens in a tab, read-write, and saves in place. | FIL-018 | todo |
| S3-6 | "Open with" from a source that grants read access only (for example a mail attachment): the file opens read-only (lock icon); tapping the lock and "Save as new file" writes a new file through the system dialog. | FIL-018, FIL-016 | todo |
| S3-7 | "Open with" while the app is already running: the file opens as a further tab, no second instance. Cold start with "Open with" also opens the file. | FIL-018 | todo |
| S3-8 | Save as new file (V2-M6): the system "create document" dialog appears; cancelling it changes nothing; accepting writes a valid PDF that becomes the open file, is saved to again after a further change, and still opens read-write after an app restart. | PLT-008, FIL-037 | todo |
| S3-9 | A 30 MB PDF opens in at most 10 s and the app stays responsive (scrolling, toolbar) during the read and during a save. | PLT-008, NFR | todo |
| S3-10 | Kill the app (force stop) during a save of a large file, then reopen: the file still opens, or at least is not silently empty (LIM-011, the truncating write is not atomic). | LIM-011 | todo |
| S3-11 | Web, desktop Chromium with the installed PWA: right-click a PDF, "Open with" Codex Musicae: it opens in a tab; a second file goes to the running window. | FIL-019 | todo |
| S3-12 | Referenced files (V2-M6, pro build): with a score whose jump leads into a second file that was opened before, close both, restart the app and open the first: the second opens in the background without a picker, the page turn at the jump continues in it, and turning back returns. | FIL-042, FIL-045, FIL-051, FIL-052 | todo |
| V2-6.1 | Overwrite question (pro build): draw in a picked file and wait; the question appears and the file is unchanged until it is answered. Overwrite writes into the same file; Cancel writes nothing, and closing then asks. | FIL-033, FIL-034, FIL-036, FIL-049 | todo |
| V2-6.2 | "Do not ask again", force-stop, start again: the stored choice still holds; "Reset all settings" brings the question back. | FIL-038, FIL-041 | todo |
| V2-6.3 | A read-only file ("Open with" from a mail attachment): after drawing, the notice shows below the top bar; "Save as new file" continues in the new file. | FIL-039, FIL-040 | todo |
| V2-6.4 | Share a PDF from another app (mail, file manager) into the free and the pro app, once while the app is closed and once while it runs: it opens, read-only unless the sender grants writing; sharing it again switches to the open file. | FIL-029, FIL-040, EDN-017 | todo |
| V2-6.5 | Open several large scans and switch back and forth: no crash; a file switched to shows its page again after a moment. | NFR-020, FIL-031 | todo |

PLT-008 and FIL-018 stay `todo` in `docs/requirements.md` until every Android item above is `ok`.

## M16 S4 — Tab and position restore (NFR-015)

| # | Test | Req | Result |
|---|---|---|---|
| S4-1 | Open two PDFs, go to a later slide in one and scroll the other in organization mode, force-stop the app, start it again: both tabs are back, the last active tab is selected, the mode is annotation mode. | FIL-011, FIL-012 | todo |
| S4-2 | The slide position and the organization scroll position of each tab are back (the slide shows the system it showed before). | FIL-014 | todo |
| S4-3 | Leave the app in presentation mode, force-stop it, start it again: annotation mode, not presentation. | FIL-012 | todo |
| S4-4 | Revoke access to a file (move or delete it), restart: its tab shows the needs-re-open icon; one tap offers the picker, the picked file keeps the stored position. | FIL-013 | todo |
| S4-5 | Draw, then force-stop the app immediately: after the restart at most the changes since the last autosave are lost (autosave delay), the session itself is current. | NFR-015 | todo |
| S4-6 | Let the system kill the WebView (background the app, open other heavy apps), return: tabs and positions are back. | NFR-015 | todo |

NFR-015 stays `todo` in `docs/requirements.md` until S4-5 and S4-6 are `ok`.

## Release checklist (M17 S5, TST-006, NFR-016)

Owner, real Android tablet, before every release. Copy this section for each run, fill in the header and tick the items.

```
Device: ______  Class (see "Tablet classes"): ______  Android: ____  WebView/Chrome: ____  App version (info icon): ____  Date: ____
```

- [ ] Run the table "V2 items by milestone" on this device (all rows `ok` or `fail (note)`); one run per class is enough for rows 11 and 12.
- [ ] Install from Firebase App Distribution; the app starts offline (airplane mode).
- [ ] Open a 100+ page PDF; time to first slide (< 8 s): ____ s; scroll organization mode: smooth? _NFR-016, TST-008_
- [ ] Detection finished; bars correct on 3 sample pages. _DET-001, DET-003_
- [ ] Annotation mode: slide change latency feels instant (< 0.2 s). _NFR-001_
- [ ] Draw with finger (and stylus): no visible lag; undo/redo; eraser. _NFR-002, ANN-005, ANN-006_
- [ ] Bluetooth pedal: next / previous in annotation and presentation; holding the pedal does not skip. _NAV-001_
- [ ] Presentation: system bars hidden, content under the cutout, screen stays on 5 min, back button leaves, back in annotation minimizes. _PLT-005, PLT-006, PLT-007_
- [ ] Rotate the device in all three modes: layout and slide recomputed, position kept. _FIL-014_
- [ ] In-place save: edit, close, reopen; open the file in another viewer: ink visible. _PLT-008, SAV-011_
- [ ] "Open with" from the Files app (and read-only case: lock icon, "save as new file" works). _FIL-018, FIL-016_
- [ ] Kill the app while drawing: restart restores tabs and positions; unsaved loss only since the last autosave. _FIL-011, FIL-013, NFR-015_
- [ ] Large file (30 MB) opens < 10 s; app responsive. _PLT-008_
- [ ] Memory: open 3 large PDFs in tabs, switch tabs: no crash. _NFR-004, NFR-016_
- [ ] Stylus (tablet with a stylus): the pen draws with hover and the palm resting on the screen, no stray marks; with the pen tool active a finger draws too, also after the pen was used. Note device and stylus: ____ _ANN-018, ANN-019, STY-004_
- [ ] Two fingers, on a real touch screen: they zoom and pan in annotation mode (with and without a drawing tool) and in organization mode (also with the refine tool active); one finger still scrolls organization mode smoothly; the pages do not jump when a finger lifts. _ANN-018, NAV-028_
- [ ] Thickness: on the tablet each tap on thinner or thicker shows the stroke in the middle of the slide for a moment; with a stylus hovering (or a mouse) the pen shows a pencil whose tip is where it draws, on a dot of the stroke size, and the highlighter a circle of its size; both grow with the zoom. _ANN-027, ANN-046_
- [ ] Organization mode with a pen or highlighter: the cursor stays visible over the page, the marks and the chips. _ANN-046_
- [ ] Full screen mode with space above and below the slide: it shows the end of the previous and the start of the next slide, dimmed (the first and last slide show the page area instead); ink drawn in organization mode is dimmed with it. _SLD-036, SLD-037, SLD-038_
- [ ] Organization mode: scroll back through a long score as smoothly as forward. _ORG-002_
- [ ] Color chooser: a long press on a color of the pen or highlighter opens two sliders that can be dragged by finger and stylus without the popup closing or the browser opening a menu; the highlighter looks right on your own scores on the tablet. _ANN-020, ANN-028_

Notes:

NFR-016 and the device part of TST-006 stay `todo` in `docs/requirements.md` until a run of this list is recorded as `ok`. The automated budgets (`resilience` job) measure a desktop Chromium, not this tablet.

## V2 items by milestone (V2-M18 S6)

Owner, on the tablets of the release checklist below (at least one small and one large one, see "Tablet classes"). Android pro app unless a row says otherwise. Each row stays `todo` until it was run on a device.

| # | Test | Req | Result |
|---|---|---|---|
| V2-18.1 | **Slide ends (V2-M13).** In full screen mode with space above and below the slide, the end of the previous and the start of the next slide show dimmed; the first and the last slide show the page area instead. | SLD-036, SLD-037, SLD-038 | todo |
| V2-18.2 | **Side fill (V2-M13).** On a screen wider than the slide, the page content continues left and right of every row at the same scale, with one and with several slides per page. A ratio taller than the screen fills the full height. | SLD-029, SLD-038 | todo |
| V2-18.3 | **Pinch (V2-M15b, V2-M17).** Two fingers zoom around their midpoint on the pages, with and without a drawing tool; the zoom choice reaches every percentage; the pages do not jump when a finger lifts. | NAV-028, ORG-058, UIX-055 | todo |
| V2-18.4 | **Drawing on the pages (V2-M17).** Pen, highlighter, eraser, text, stamp and mover work on the full pages with a finger and with the stylus; a stroke belongs to the page where it started; undo and redo work. | ANN-062, ANN-018, ANN-019 | todo |
| V2-18.5 | **Sidenav (V2-M17).** The menu button opens it from the right over the full height; Back and Esc close it before anything else; keys other than Esc stay with its controls; the settings group shows "Reset all settings" on top. | UIX-068, UIX-074, NAV-036, NAV-037 | todo |
| V2-18.6 | **Sliding tool strips (V2-M17).** On a small tablet and a phone, a tool strip higher than the window slides by dragging; a drag does not press a tool; no scroll bar shows. | UIX-071 | todo |
| V2-18.7 | **Page-turn animation (V2-M17).** In full screen mode each animation choice (none, sideways, the other one) turns the slide; with a pedal held down nothing is skipped; the dead time still holds. | NAV-035, NAV-026 | todo |
| V2-18.8 | **Share-in (V2-M6).** Share a PDF from a mail app or a file manager into the app, closed and running: it opens, read-only unless the sender grants writing. | FIL-029, FIL-040 | todo |
| V2-18.9 | **Send to (V2-M15).** The share sheet gets the document under its own name with its notes; "Save to device" writes a valid PDF; cancelling creates nothing. | EXP-008, EXP-009 | todo |
| V2-18.10 | **Hints (V2-M16).** First start after install: each hint shows once at the moment its step is due, one at a time, never over its control; the close-all button ends them; "Show hints" in the settings brings them back; the narrow layout has four. | HNT-001, HNT-002, HNT-009, HNT-014 | todo |
| V2-18.11 | **Language (V2-M18 S1).** For each of the seven languages: nothing is cut off on the smallest and on the largest tablet, in the settings, Help, Info and the reset dialog; the texts address the user formally. | I18-009, UIX-016 | todo |
| V2-18.12 | **Detection on the device (V2-M18 S4).** The result of the native jobs of the `e2e` workflow (`docs/android-ci.md`) is confirmed on one real tablet with two of the 16 corpus PDFs: the counts of `docs/ios-unverified.md`, section 7. | DET-013, NFR-025, TST-019 | todo |

## Tablet classes (V2-M18 S2, TST-009)

The automated device projects stand for these classes (`e2e/support/device-classes.ts`). The release run on real devices should cover at least one of each size and one weak one, and notes the device and its class in the header of the release checklist.

| Class | Stands for | Real device to use | What it finds |
| --- | --- | --- | --- |
| small old (600 x 960, 6x slower, 512 MB heap) | an old 8 inch tablet | the oldest tablet at hand | memory kills, slow first slide, timeouts in detection |
| small new (640 x 1024) | a current compact tablet | any new 8 to 9 inch tablet | layout of the tool strips and the sidenav |
| large weak (800 x 1280, 4x slower, 768 MB heap) | a cheap 10 inch tablet | an entry-level 10 inch tablet | smoothness of drawing and zoom on a big, slow screen |
| large new (1024 x 1366) | a 12.9 inch class tablet | a large current tablet | side fill and slide ends with a lot of free space |
| iPad small and large | an iPad Mini and an iPad Pro 11 | see `docs/ios-unverified.md` | WebKit only (the native iOS app is unverified) |

## Desktop browsers — fullscreen in presentation mode (PLT-004, PLT-016)

**Manual device test required** (Windows Edge cannot be run in CI). With DevTools open on the console.

| # | Test | Req | Result |
|---|---|---|---|
| FS-1 | Edge on Windows: the mode button enters presentation mode and true fullscreen; no `fullscreen denied` warning. | PLT-004 | todo |
| FS-2 | Edge on Windows: the center tap enters fullscreen. | PLT-004 | todo |
| FS-3 | Esc and the center tap leave fullscreen and return to annotation mode. | PLT-004 | todo |
| FS-4 | Press F11 first, then enter presentation mode, then leave: the window ends up as before. | PLT-004 | todo |
| FS-5 | Installed PWA window (Edge and Chrome): enter and leave behave as in FS-1 to FS-3. | PLT-004 | todo |
| FS-6 | Chrome and Firefox on Windows: FS-1 to FS-3. | PLT-004 | todo |
| FS-7 | If fullscreen is refused, the warning names the reason and the next arrow key or tap retries once. | PLT-016 | todo |

## V2-M8 S3 — Detection while the app is hidden (DET-027, DET-028)

| # | Test | Req | Result |
|---|---|---|---|
| V2-8.1 | Android: open a long score and switch to another app while it is being detected. Back after a minute: the page counter (organization mode) stands about where it was and goes on counting. | DET-028 | ok |
| V2-8.2 | Web, desktop browser: open a long score and switch to another tab. Back after a minute: many more pages are processed. | DET-027 | ok |
| V2-8.3 | Web: switch tabs several times during detection: no page stays without systems that has them when detected in front, and the app reacts at once on return. | DET-027 | ok |
| V2-8.4 | Android and web: in the detection parameter popup, type a value with the on-screen keyboard, close the popup and rerun: the typed value was used. | DET-030 | ok |


## V2-M15 S2 — "Send to" (EXP-008, EXP-009)

Android, pro app.

| # | Test | Req | Result |
|---|---|---|---|
| V2-15.1 | The send icon at the end of the file entry (narrow screens: of a row in the file list) opens the share sheet; the sheet shows "Save to device" and not Codex Musicae as a receiver. | EXP-009 | todo |
| V2-15.2 | Share a drawn-on file to another app: it arrives under the file's own name with the notes; the original is unchanged. | EXP-008 | todo |
| V2-15.3 | "Save to device": choose a folder; the saved file opens with the notes and marks. Cancel in the dialog: nothing is created, no error icon. | EXP-009 | todo |
| V2-15.4 | The same from a row of the file list, for a file that is not the current one and for a file that cannot be written. | EXP-008 | todo |

## V2-M17 S8 — File references of the free app (EDN-005)

| # | Check | Requirements | Status |
|---|---|---|---|
| M17-8.1 | Free app: open two files, close the app completely and start it again; then open a file as before: it opens and the recent list holds nothing of the earlier run. | EDN-005 | todo |
| M17-8.2 | Free app, not running: "Open with" a PDF: it opens (the clean-up at the start does not remove it). | EDN-005, FIL-018 | todo |
| M17-8.3 | Pro app: recent files and the open tabs are still there after a restart. | FIL-011 | todo |

## V2-M15b — Angular Material (UIX-047…UIX-056)

Owner, Android tablet and phone with a Bluetooth pedal; the Safari row on an iPad or iPhone if one is at hand.

| # | Test | Req | Result |
|---|---|---|---|
| V2-15b.1 | With a menu, a popup, a bottom sheet, a question and a notice open in turn, press the pedal: nothing in them is chosen or pressed. With a popup, sheet or notice the page turns; in a menu the arrow keys stay in the menu. | NAV-018, NAV-019 | todo |
| V2-15b.2 | Android: the back button closes one thing per press (menu, sheet, dialog, presentation) and leaves the app only when nothing is open. | PLT-007, NAV-018 | todo |
| V2-15b.3 | A tap or stroke that closes a popup or sheet draws nothing. | ANN-030 | todo |
| V2-15b.4 | Sheets and notices keep clear of the system bars and the cutout, also after leaving presentation (immersive) mode. | UIX-017, UIX-056 | todo |
| V2-15b.5 | Phone in landscape: every tool is reachable and enough of the music stays visible. | UIX-016, ANN-053 | todo |
| V2-M19.1 | Android: a long press on a tool shows its tooltip over the menu it opens; the tooltip goes away by itself after a moment and never stays on top of the menu. | UIX-082 | todo |
| V2-15b.6 | Touch: a long press on a tool opens its settings, switches nothing and opens no browser menu; the tooltip goes away by itself. | UIX-022, UIX-043, UIX-049 | todo |
| V2-15b.7 | Safari: opening a file, entering presentation and a long press on the open button work from one tap. | FIL-001, PLT-004 | todo |

