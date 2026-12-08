# Known limitations and future versions — CodexMusicae

## Known limitations (v1)

Accepted on purpose. They are not bugs; do not "fix" them in a v1 milestone.

- **LIM-001** Detection can fail on skewed, noisy or dark-bordered scans. Only the detection parameters help; there is no deskew or noise handling.
- **LIM-002** A scan with a page-sized frame produces two page-sized rectangles; only one is dropped, so the frame may be taken as a system.
- **LIM-003** A short last system narrower than `minSystemWidthRatio` is dropped (unless a smaller minimum width admits it).
- **LIM-004** Staves that are not joined by barlines become separate boxes.
- **LIM-005** Marks in the middle of a system (repeat signs, coda) cannot be represented; whole systems only.
- **LIM-006** No manual editing of detected boxes; the detection parameters are the only correction. *Lifted by V2 → ORG-034…ORG-040 (refine and delete tools, V2-M9).*
- **LIM-007** If embedded data is missing or stripped (for example by another PDF editor), detection reruns and manual jumps, breaks, stops and ratio overrides are lost.
- **LIM-008** Browsers other than Chromium cannot save in place; "save as new file" downloads a copy there.
- **LIM-009** iPhone Safari has no Fullscreen API; only the app UI is hidden (installing as a home-screen PWA gets closer).
- **LIM-010** Chromium on the web needs one tap to re-grant file permission after a restart; other browsers need a re-pick.
- **LIM-011** Android in-place writing is a truncating write, not atomic; a crash during the write can corrupt the file. The in-memory state is kept while the app runs.
- **LIM-012** External changes to an open file are not detected.
- **LIM-013** Saving rewrites the whole PDF in memory; very large scanned PDFs may fail to save. The app shows the error icon and keeps working.
- **LIM-014** Other viewers clip strokes at the page edge.
- **LIM-015** A slide ratio wider than the screen only shrinks the shown height; music size is capped by fitting the system width.
- **LIM-016** Every page can be drawn on (ANN-062), but full screen mode shows slides only: what is drawn outside them (on pages without systems, on systems that are never played, far from any system) is seen on the pages and in the file, not in full screen mode.
- **LIM-017** Encrypted PDFs are not supported.
- **LIM-018** Undo and redo cover strokes only; jumps, breaks and stops have delete only. *Lifted by V2 → ANN-014…ANN-017 (undo for all tools, V2-M7).*
- **LIM-019** The eraser removes whole strokes, including ink made by other apps; it cannot erase parts of a stroke.
- **LIM-020** No page-rotation feature; pages with `/Rotate` display as stored. The screen orientation follows the OS.
- **LIM-021** The owner cannot test iOS Safari or iOS apps without a Mac; verification relies on Playwright WebKit and asynchronous testers. All iOS code is marked unverified.
- **LIM-022** Versions below 1.0.0 are pre-release milestones: they show progress, not stability, and early milestones deliver nothing usable. The release is the extra tag `v1.0.0` on the last included milestone's commit.
- **LIM-024** In a PDF whose `/EmbeddedFiles` name tree has `/Kids` nodes, the app's attachment is added as a new leaf without re-sorting the tree; strict viewers may not list it, other viewers ignore it either way.
- **LIM-025** Annotations of other apps that are not `/Ink` (text notes, highlights, stamps) are kept on save but not displayed by the app from M15 on. *Partly lifted by V2: the app's own text and stamp annotations are written and shown (SAV-018, ANN-032…ANN-045, V2-M12); non-ink annotations of other apps stay kept but not shown.*
- **LIM-026** A jump that starts at junction 0 or ends at junction N has no source or next system; its marker sits on the bar of that junction and the end at N shows no number (ORG-018, DEC-098).
- **LIM-027** A jump, slide break or stop that is never reached in the playing order has no playing-order numbers: it is listed at the end of the marks list, dimmed, with the placeholder `T:layout.unknownNumber` (ORG-018, ORG-021).
- **LIM-032** File identity for cross-file marks and per-file choices is the file name only (D-1): two different files with the same name in different folders share per-file choices, and renaming a referenced file breaks its cross-file marks (they count as unresolved). (V2: FIL-041, MRK-012)
- **LIM-033** On displays whose slide bitmap is larger than the working raster allows (4K, or any stage that needs more than about 4.9 pixels per point on an A4 page), the first view of each slide is a direct render from the PDF and takes longer on scans with large images; slides of a page that is still warm (NFR-026) are faster. (V2-M2b, DEC-148)
- **LIM-034** A file whose save keeps failing for another reason than missing write access (for example a storage provider that rejects the write) cannot be closed: closing saves again, and when that fails the file stays open with the error icon (FIL-006, D-6). Since "save a copy" was removed (DEC-167) there is no way to write its changes elsewhere. Owner decision (2026-11-27): no close question in this case. (V2-M6 S2)
- **LIM-035** A referenced file is found only among the open files and the recent list (at most `T:resources.recentFilesMax` files; in free and web only those of the current run). Otherwise the user opens it by hand (FIL-042, FIL-043, DEC-171).
- **LIM-036** Nothing rendered is kept of a file that is not current (NFR-020), so the first slide after a jump into another file is drawn only at the page turn; on large scans that takes a moment.
- **LIM-037** Android and iOS: detection pauses while the app is in the background and resumes on return, because the system suspends a background app (D-16); there is no foreground service. In a web browser detection goes on in a hidden tab, but the browser decides how fast: it may slow timers and workers down, or freeze or discard the tab (for example to save memory or battery). *(V2-M8, DET-027, DET-028.)*
- **LIM-039** Only a page that shows nothing but its scan is prepared by OpenCV (DEC-182). A large picture on any other page, and any page zoomed beyond the working resolution, is drawn by pdf.js on the main thread from the full-size picture, without the earlier shrinking in the worker. This can stall the app on very large pictures and may exceed the canvas limits of iOS. Not measured; iOS untested.
- **LIM-040** While the refine tool is active, a finger draws and does not scroll: pages that can be edited are scrolled with the page buttons or the wheel, or after switching the tool off. Two fingers still zoom and, since V2-M11, scroll. *(V2-M9, DEC-187; V2-M11, DEC-196.)*
- **NFR-023** (backlog) A bounded render queue is not enforced or tested as such; visible-first priority and cancellation of stale requests are in place. *(Before V2-M14, DEC-217.)*
- **LIM-041** An app version from before V2-M9 does not know that a page was edited by hand: it shows the edited systems, but when it saves the file the mark is lost, and a later rerun of all pages replaces them without asking. *(V2-M9, DEC-189.)*
- **LIM-042** While a drawing tool is active, fingers draw and cannot swipe or use the tap zones: slides change with pedals, the buttons, the slider, the wheel or keys, or after switching the tool off. A palm that touches and lifts before the pen is detected leaves a dot (undo removes it). *(D-17, V2-M11, DEC-196.)*
- **LIM-043** In organization mode, if the first finger has already started scrolling before the second one touches, the browser keeps scrolling and the two-finger gesture does not start: lift both and put them down again. *(V2-M11, DEC-196.)*
- **LIM-044** Text annotations can hold only the characters of the WinAnsi set (Western European languages): for example no Czech, Polish, Greek or Cyrillic letters and no ♭ ♯ typed as text. *(V2-M12, DEC-201.)*
- **LIM-045** Text and stamps stay editable only while their annotation keeps the app's private entry: when another program drops it or rewrites the annotation without it, the app no longer shows or edits that annotation (it stays in the file); a flattened annotation is part of the page. *(V2-M12, DEC-201.)*
- **LIM-046** While a text is being written, keys and pedals work in the text (they move the writing cursor) and do not turn slides; confirm the text first. *(V2-M12, DEC-202.)*
- **LIM-047** Pen and highlighter strokes cannot be moved, only erased or undone; texts and stamps can be moved. *(Owner, V2-M12, DEC-205.)* *Lifted in S6: the mover moves strokes (ANN-052).*
- **LIM-048** Moving ink that another app wrote rewrites it in the app's own form (as erasing and undoing does): its other properties are lost, and separate parts of one annotation become one line. *(V2-M12, DEC-207.)*
- **LIM-023** Samsung Internet is treated as covered by Chromium and verified on a real device only.

## Future versions (backlog)

Ideas not yet refined into requirements. To promote an item: create a requirement in `requirements.md` with a new ID and target `v2` (or `v1-optional`), mark the entry here `promoted → ID`, and log it in `changelog.md`.

- **BKL-001** TestFlight and App Store release of the iOS app (builds on M18; ad hoc distribution through Firebase is PIP-010 in M18, needs a paid Apple Developer account).
- **BKL-002** Stylus pressure sensitivity (builds on M19).
- **BKL-003** Cross-PDF setlists (a setlist file referencing systems by PDF fingerprint and system ID).
- **BKL-004** ML-based system detection as a new `DetectionEngine`.
- **BKL-005** Deskew and noise handling for scans.
- **BKL-006** Manual editing of detected boxes (move, add, delete, merge, split). *Promoted → ORG-034…ORG-040 (V2-M9).* Merge is not part of V2; split mid-line stays BKL-013.
- **BKL-007** Advanced view that exposes the raw detection parameters. *Promoted → DET-030 (V2-M8).*
- **BKL-008** Persistent metadata backup keyed by file fingerprint, and an in-app library. *V3, designed together with BKL-003 (D-29).*
- **BKL-009** Global settings screen and key remapping for pedals. *Global settings screen promoted → UIX-025, UIX-026 (V2-M5); key remapping for pedals stays backlog (V3).*
- **BKL-010** Additional languages and a dark mode. *Languages promoted → I18-003…I18-007 (V2-M5, V2-M18); dark mode stays backlog (V3).*
- **BKL-011** Per-pass slide breaks.
- **BKL-012** Undo and redo for jumps, breaks and stops. *Promoted → ANN-014…ANN-017 (V2-M7).*
- **BKL-013** Splitting a system in the middle of a line. *V3 (D-30); V2 uses delete plus redraw (ORG-039).*
- **BKL-014** "Good place to turn" markers that guide slide packing.
- **BKL-015** Detection of external file changes while a file is open.
- **BKL-016** Annotation export and printing. *Export promoted → EXP-004…EXP-009 (V2-M15), without flattening (DEC-223); printing is not planned (EXP-006).*
- **BKL-017** Text notes and stamps (dynamics, fingerings). *Promoted → ANN-032…ANN-045, SAV-018 (V2-M12).*
- **BKL-018** Page rotation.
- **BKL-019** First-run hints. *Promoted → HNT-001…HNT-008 (V2-M16).*
- **BKL-020** Crash reporting and analytics (opt-in).
- **BKL-021** Pull-request preview deployments.
- **BKL-022** Device-farm testing (for example Firebase Test Lab, BrowserStack).
- **BKL-023** Drawing in organization mode and annotating unplayed systems. *Dropped in V2 (D-27): annotations are shown read-only in organization mode instead (ORG-046); LIM-016 stays.* *Promoted again → ANN-062 (V2-M17, DEC-242).*
- **BKL-024** Password-protected PDFs. 
- **BKL-025** Keyboard shortcuts beyond undo and redo, and their mapping and remapping (idea #55). *V3 (D-28).*
- **BKL-026** A double next action in slide mode goes one slide back (NAV-030, NAV-031; dropped for now by the owner, V2-M13 S4). To settle first: the wheel lock (cooldown 350 ms, NAV-011) leaves 50 ms of the 400 ms double interval for a second wheel step (the wheel was to be left out), and how a different action during a waiting step meets the dead time (NAV-025).
- **BKL-027** Open items of the former improvements milestone (DEC-242): retune the deferred default values (D-2: end-zone width, highlight colors and fade, tooltip width, dead-time limits, highlighter opacity, initial stamps) and the detection popup defaults on real devices; revisit the consequences of D-1 and D-17 and the limitations worth lifting after real use.
- **LIM-028** Ink annotations that are direct dictionaries inside `/Annots` (not indirect objects) are not listed by `PdfWriter.listInk` because they have no object number to erase; with pdf.js annotations disabled they are not drawn by the app but stay in the file. Extremely rare in practice. (M15 S2)
- **LIM-029** *Lifted in V2-M6 S2 (FIL-049): closing a file whose changes would be lost, read-only ones included, now asks first.*
- **LIM-030** Annotations of other apps that are not ink (highlights, notes, stamps, links, form widgets) are not shown in the app, because pdf.js renders without annotations so that ink is never drawn twice; they stay in the file untouched (SAV-013). Ink with a name (`/NM`) that another ink annotation already uses is also not shown (it stays in the file). (M15 S4) *Partly lifted by V2: the app's own text and stamps are shown (V2-M12); annotations of other apps stay as described.*
- **LIM-031** If the browser or an enterprise policy (for example in Edge on Windows) refuses the Fullscreen API for the page, presentation mode opens windowed after one retry on the next gesture; F11 is the workaround. The reason is in the DevTools console (`fullscreen denied`). (PLT-016)
