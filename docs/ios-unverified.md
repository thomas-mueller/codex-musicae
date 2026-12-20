# iOS app — what is unverified and how to check it (PLT-013, PLT-014, PLT-017)

_Owner note (delete this block before sending): send this file (and, for route A, an invitation to the Firebase tester group, see `docs/ios-distribution.md`; route C needs only the unsigned IPA file from the GitHub artifact, see there) to anyone with a Mac, an iPad or an iPhone who offers to help. Collect the filled-in checklist (section 5) in a message or a shared note. Results: items 1–8 all OK → PLT-013 `done`; everything on the checklist tried on a device → PLT-014 `done` and the `UNVERIFIED(ios)` markers of the verified files may go; problems → bug reports (or `docs/questions.md`). The statuses stay `todo` until then._

---

## 1. What this is

Codex Musicae also exists as an iOS app (Capacitor shell with Swift plugins). Nobody who works on it owns a Mac, so the Swift code was only ever compiled by a CI job, never run. Everything below is **unverified until you have run it on an iPad or iPhone** — please do not assume anything works. This document is for the native app only; the web app in Safari has its own checklist (`docs/tester-checklist-ios-safari.md`).

## 2. Get the app

**Route A — a build from the owner (easiest).** If the owner has set up ad hoc distribution (`docs/ios-distribution.md`), you get an invitation from Firebase App Distribution; opening it on your device registers your device (the owner then sends you a new build that contains your device). Install it from the Firebase page.

**Route C — unsigned build, signed on your own computer (works without a developer account).** The owner sends you `codexmusicae-unsigned.ipa` (taken from the GitHub artifact of the `ios` run; Firebase cannot distribute it). It carries no signature, so it cannot be installed as it is. Re-sign it with your free Apple ID using Sideloadly or AltStore (Mac or Windows; iPhone or iPad connected to the computer; Developer Mode on under *Settings → Privacy & Security*), then trust your developer profile (*Settings → General → VPN & Device Management*). The app stops working after 7 days and a free Apple ID allows three apps at a time; re-sign to continue. Background: `docs/ios-distribution.md`, section "Unsigned build without a developer account".

**Route B — build it yourself with Xcode and a free Personal Team.**

1. Needs a Mac with Xcode (iOS 16.4 SDK or newer), Node.js 24 (see `.nvmrc`), and the repository.
2. In the repository folder:
   ```bash
   npm ci
   npm run build
   npx cap sync ios
   npx cap open ios
   ```
3. In Xcode choose the project **App** → target **App** → *Signing & Capabilities*: tick *Automatically manage signing* and select your **Personal Team** (your Apple ID, free). A free account needs a bundle ID that is not taken: change it to something unique **for your local run only** (for example `app.web.codexmusicae.<yourname>`) and do not commit that change.
4. Choose an iPad or iPhone simulator or your connected device and press Run. On a real device, trust your developer profile first (*Settings → General → VPN & Device Management*). A free account's app stops working after 7 days and allows three apps at a time.
5. Note the iOS and Xcode versions for the report.

## 3. Where the unverified code is

Every Swift file carries the marker `// UNVERIFIED(ios)` in its first line. The files that cannot carry a marker are listed separately.

| File | What it must do | Checked by (item in section 5) | Typical failure |
|---|---|---|---|
| `ios/App/App/DocumentAccessPlugin.swift` — picker | "Open" shows the Files picker for PDFs, several files at once, files stay where they are (open in place) and each gets a security-scoped bookmark. | 1, 2 | picker never appears; picked file cannot be read |
| `ios/App/App/PrivacyInfo.xcprivacy` — privacy manifest (UNVERIFIED(ios)) | App Store Connect accepts the upload without a missing-reason warning (CA92.1, 3B52.1). | at upload | the upload is rejected or answered with a warning mail |
| `DocumentAccessPlugin.swift` — chunked read | Reads the file in chunks through the bridge, every access balanced with start/stop of the security scope. | 2, 10 | file does not open; memory kill with a big file |
| `DocumentAccessPlugin.swift` — write back | Saving writes a temp file and then replaces the original in one coordinated step (copy fallback if the provider refuses a replace). | 2 | "save failed" icon; ink missing after reopening the file elsewhere |
| `DocumentAccessPlugin.swift` — references | A file picked once can be reopened later without the picker (bookmark); a moved or deleted file reports "needs re-open". | 3, 11 | picker asked every time; stale file opens empty |
| `DocumentAccessPlugin.swift` — "save as new file" | Shows the export dialog (an empty file is exported first, then filled); cancelling changes nothing. | 5 | no dialog; empty or damaged PDF |
| `DocumentAccessPlugin.swift` — new file as open file (FIL-037) | `createDocument` also answers the file name; the new file stays open, is saved to again after a further change and reopens after a restart. | 5 | the entry keeps the old name; later saves fail |
| `DocumentAccessPlugin.swift` — share sheet (FIL-030) | "Open with" and "Copy to Codex Musicae" of the share sheet open the PDF, with the app closed and running. | 5 | the app is missing from the sheet, or opens without the file |
| `DocumentAccessPlugin.swift` — "Open in…" queue | Files handed to the app are queued, the web side is told, and read-only sources open read-only. | 4 | nothing opens; wrong lock state |
| `DocumentAccessPlugin.swift` — autosave in place (SAV-008, EDN-001) | The pro app writes the open file by itself after a pause in drawing, for a file from *On My iPad*, iCloud Drive and another provider; no tap on a save icon. | 12, 13, 14 | ink only after a manual save; iCloud file not downloaded yet; provider refuses the replace |
| `DocumentAccessPlugin.swift` — shared-in copy and overwrite dialog (FIL-033 to FIL-038, FIL-040) | A copy without write access opens read-only; the overwrite question comes once before the first write of a file and offers Overwrite, Save as new file and Cancel. | 15, 16 | lock missing; the question comes every time or never; Cancel still writes |
| Send to (EXP-004, EXP-008) | The share sheet gets the document itself, under its own name, with all notes. | 17 | sheet empty; wrong name; notes missing |
| Save after detection (SAV-012, SAV-021) | The result of the first detection is written into the file after the overwrite question; reopening the file needs no new detection. | 18 | detection runs again after reopening |
| `ios/App/App/AppDelegate.swift` | Passes every URL the system hands to the app to the plugin above (and still to Capacitor). | 4 | "Open in…" does nothing |
| `ios/App/App/BridgeViewController.swift` | Registers the two native plugins; hides the status bar and the home indicator while presenting. | 1, 6 | picker never appears (plugins not registered); bars stay visible |
| `ios/App/App/ImmersivePlugin.swift` | Presentation mode: bars hidden, screen kept awake; leaving restores both. | 6, 7 | bars visible; screen dims; bars stay hidden afterwards |

Not markable (checked by the compile and by `npm run lint`, but not on a device):

| File | What it must do | Checked by |
|---|---|---|
| `ios/App/App.xcodeproj/project.pbxproj` | Deployment target iOS 16.4, bundle ID, the Swift files are part of the build. | 1 |
| `ios/App/App/Info.plist` | PDF is a supported document type (open in place), so the app is offered in Files / "Open in…". | 4 |
| `ios/App/App/Base.lproj/Main.storyboard` | Uses `BridgeViewController` as the web view controller. | 1, 6 |
| `ios/App/App/Assets.xcassets/` | Placeholder app icon and launch image (just grey with the icon). | 1 |
| `.github/workflows/ios.yml` (signed steps) | Signs an ad hoc build and uploads it (route A). | — (owner) |

## 4. Before you start

Please fill in: device model ____  iOS version ____  Xcode version (route B) ____  route A / B ____  version text from the app (tap the "i" info icon) ____

Have PDFs ready in the Files app (one in *On My iPad/iPhone*, one in iCloud Drive, one with another provider if you use any; items 12 to 14), and a PDF as a mail attachment or in a chat (items 4, 15). For item 19 download the PDFs of section 7 from IMSLP (search for the number) into the Files app. For item 10 any scanned score of about 50 MB will do.

## 5. Checklist

Answer each with **OK / problem / not tested**; for a problem write what you saw.

| # | Test | Answer |
|---|---|---|
| 1 | The app starts and shows the start screen (no white screen, no crash). Tap the folder icon: the Files picker for PDFs appears. | |
| 2 | Pick a PDF: it opens in a tab. Draw a few strokes in pen mode and wait for the save (the save icon settles). Open the same file in the Files app or another PDF app: is your writing in it? | |
| 3 | Close the app completely (swipe it away), start it again: your tab is back, and the file saves again without asking you to pick it. | |
| 4 | In the Files app open a PDF with "Open in… / Share → Codex Musicae" (or tap it): it opens as a tab, read-write, while the app is running **and** when the app was closed. Do the same with a PDF from a mail attachment: it opens with the lock icon (read-only). | |
| 5 | Tap the lock next to the file name (or draw and answer the overwrite question), then "Save as new file": the system save dialog appears. Cancel it: nothing happens. Do it again and confirm: open the new file in another app — is it a valid PDF with your writing? | |
| 6 | Tap the middle of the page: presentation mode. Are the status bar and the home indicator hidden? Leave it with the middle tap: are they back and the layout as before? | |
| 7 | In presentation mode leave the device alone for about 3 minutes: the screen stays on. After leaving presentation mode, does it sleep normally again? | |
| 8 | Rotate the device (and, on an iPad, use full screen/split view if you like): does the layout adapt? Is nothing hidden behind the notch or the home indicator? | |
| 9 | Pedal or keyboard (if you have one): next/previous slide works. | |
| 10 | A PDF of about 50 MB opens, the app stays responsive while it loads and saves, and is not killed by the system. | |
| 11 | Move or delete a file that was open in the app, close and restart the app: its tab shows the "needs re-open" icon; one tap offers the picker and the picked file keeps the old position. | |
| 12 | **Autosave, file in *On My iPad/iPhone*.** Open a PDF from there. Draw a few strokes, then leave the device alone for about 5 seconds. Without tapping anything: open the file in the Files app or another PDF app. Is your writing in it? | |
| 13 | **Autosave, iCloud Drive.** The same with a PDF in iCloud Drive; if you can, use one that shows the cloud icon (not downloaded yet) before you open it. | |
| 14 | **Autosave, another provider** (Dropbox, Google Drive, OneDrive, a USB stick or a network share: whatever you have). The same as 12. Write down the provider. | |
| 15 | **Shared-in copy.** Send yourself a PDF by mail or chat and open it with "Open in… / Copy to Codex Musicae" (app closed, then app running). Does it open with the lock icon (read-only)? Draw: is the overwrite question (or the save-as-new-file offer) shown, and does nothing change in the original? | |
| 16 | **Overwrite dialog.** With a PDF from Files that is writable, draw a stroke: the question appears **once** with Overwrite, Save as new file and Cancel. Cancel: nothing is written (the modified marker stays). Draw again and choose Overwrite: the file is written, and the question does not come again for this file in this session. Open the file elsewhere: is the stroke there? | |
| 17 | **Send to.** Choose "Send to" (share icon): the iOS share sheet appears with the file under its own name. Send it to Mail, Messages or "Save to Files": is the file complete, with your notes? | |
| 18 | **Save after detection.** Open a PDF from Files that was never opened in the app. Wait until the bars appear (detection ready), answer the overwrite question with Overwrite. Close the file and open it again from Files: the bars are there at once, without a new detection run? | |
| 19 | **Corpus.** Open the PDFs of section 7 one after another and compare the number of systems (slides) with the table. Write down every difference. | |

Anything else odd or slow? Please write it down.

## 6. How to report

- Which item(s) and **OK / problem** per item, plus the table in section 4.
- Screenshots of what you saw (a screen recording is even better for items 2–6).
- The version text from the "i" info icon.
- For a crash or a blank screen: the Xcode console output (route B: the debug area at the bottom of Xcode, or *Window → Devices and Simulators → Open Console* for a connected device).
- Send everything to the owner.

## 7. The 16 corpus PDFs and the counts to expect (item 19)

This is the iOS replacement for the Android detection suite (V2-M18 S4, D-23: no iOS simulator tests in V2). The numbers are the owner's reviewed counts of `e2e/corpus/expected.json` (state of 2026-12-19) for the standard detection settings; the same ones the Chromium and Android runs must give. Open the PDF, wait until the bars are there (detection ready), and count: the number of slides in presentation mode is the number of systems in all; the slide count of a page is its number of systems. Please compare at least the total of every file and, where it differs, the pages that differ. Small differences are exactly what this item is for: write the file, the page and what you saw.

| IMSLP number | File name | Pages | Systems in all | Systems per page |
|---|---|---|---|---|
| IMSLP01777 | IMSLP01777-Mozart_EineKleineNachtmusik_ViolinI.pdf | 6 | 71 | 10, 13, 12, 12, 12, 12 |
| IMSLP799145 | IMSLP799145-PMLP14377-tiff2pdf_-2.pdf | 5 | 19 | 1, 0, 6, 6, 6 |
| IMSLP914565 | IMSLP914565-PMLP5176-mozart_serenade_k.525_wpv.pdf | 21 | 76 | 0, 0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4 |
| IMSLP1022763 | IMSLP1022763-PMLP01586-91257-mu.98.pdf | 98 | 150 | see note below |
| IMSLP19899 | IMSLP19899-PMLP01586-Beethoven_Symphony_5_V1.pdf | 12 | 154 | 11, 13, 13, 13, 13, 13, 14, 14, 13, 12, 12, 13 |
| IMSLP19900 | IMSLP19900-PMLP01586-Beethoven_Symphony_5_V2.pdf | 9 | 120 | 13, 14, 14, 14, 14, 12, 13, 13, 13 |
| IMSLP23764 | IMSLP23764-PMLP01586-Beethoven_Symphony5_Cls.pdf | 11 | 157 | 13, 14, 14, 14, 15, 14, 14, 15, 15, 14, 15 |
| IMSLP26216 | IMSLP26216-PMLP01586-Beethoven_-_Symphony_No5_in_C_minor_Op67_-cello-part-a.pdf | 12 | 133 | 9, 11, 12, 10, 11, 10, 13, 13, 11, 9, 12, 12 |
| IMSLP27535 | IMSLP27535-PMLP01586-Beethoven_Sym5_Obs.pdf | 10 | 142 | 13, 14, 14, 14, 14, 14, 14, 15, 15, 15 |
| IMSLP27536 | IMSLP27536-PMLP01586-Beethoven_Sym5_LowBrs.pdf | 12 | 130 | 11, 15, 9, 9, 8, 11, 15, 9, 9, 8, 11, 15 |
| IMSLP27537 | IMSLP27537-PMLP01586-Beethoven_Sym5_Vla.pdf | 11 | 143 | 13, 14, 13, 13, 13, 13, 12, 13, 13, 13, 13 |
| IMSLP35620 | IMSLP35620-PMLP01586-Beethoven-Op067.Bassoon.pdf | 14 | 202 | 14, 15, 15, 15, 15, 15, 14, 13, 13, 14, 15, 15, 14, 15 |
| IMSLP30601 | IMSLP30601-PMLP01586-bs5fp.pdf | 12 | 159 | 12, 13, 14, 13, 13, 13, 12, 14, 15, 15, 11, 14 |
| IMSLP35621 | IMSLP35621-PMLP01586-Beethoven-Op067.Horn.pdf | 24 | 309 | 12, 13, 13, 13, 13, 13, 12, 14, 13, 13, 13, 13, 12, 13, 13, 13, 13, 13, 12, 13, 13, 13, 13, 13 |
| IMSLP35622 | IMSLP35622-PMLP01586-Beethoven-Op067.Trumpet.pdf | 18 | 226 | 13, 14, 15, 15, 10, 11, 12, 12, 12, 13, 14, 15, 14, 10, 11, 12, 11, 12 |
| IMSLP35623 | IMSLP35623-PMLP01586-Beethoven-Op067.Timpani.pdf | 4 | 59 | 14, 15, 15, 15 |

The 98 pages of `IMSLP1022763` have these counts (they apply with the Document setting for the maximum system height at 100 %; with the default setting the counts differ and this file is not part of the comparison): 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 2, 4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.

The 281-page `IMSLP621557` (beethoven sonatas, 17 MB) is not in the table but is a good file for item 10 if you have no 50 MB scan.
