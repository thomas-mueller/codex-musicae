# iOS Safari tester checklist (TST-007)

_Owner note (delete this block before sending): replace `<URL>` with the hosted URL, send the text below to each tester (iPad or iPhone, Safari) and collect the answers in a way that suits you (message reply, shared note). Run the same steps yourself after every release that touches drawing, saving or presentation mode._

---

Hello! Please open the app in Safari: <URL>. Tap the "i" (info) icon and note the version text. Then try each step and answer OK / problem.

Tester device (iPad/iPhone model): ____  iOS version: ____  Version text from the app: ____

1. Tap the folder icon, choose a PDF from Files. Does it open in a tab?          OK / problem
2. Wait ~1 minute. Switch to the first mode (page icon): do you see thin colored bars between the music lines?   OK / problem
3. Switch to the pen mode (pencil icon). Tap the left/right side of the page: does it turn the slide? Swipe left/right?   OK / problem
4. Choose the pen, write on the page with finger (or Apple Pencil). Is the line smooth? Undo works?   OK / problem
5. Tap the lock next to the file name, then "Save as new file": it downloads/shares a PDF. Open that PDF in another app: is your writing visible?   OK / problem
6. Tap the middle of the page: presentation mode. On iPad: is it full screen? Leave with the middle tap.   OK / problem
7. Pedal (if you have one): next/previous works?   OK / problem / not tested
8. Rotate the device: does the layout adapt?   OK / problem

Anything else odd or slow? Screenshots help.

This list is for the web app in Safari. The V2 file items (autosave in place, iCloud Drive and other providers, share-in, Send to, overwrite dialog, read-only copies, save after detection) and the 16 corpus PDFs with their expected counts are checked in the iOS app: `docs/ios-unverified.md`, section 5, items 12 to 19, and section 7. Those need the native app (files are not written in place by Safari).
