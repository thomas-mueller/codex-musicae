/**
 * Feature switches of the NATIVE builds (EDN-006, R-22e): this file is the free native set.
 * The paid native build bundles the same file; the composition root forces every switch on (edition.ts, EDN-012).
 * Web-only switches (webOrganizational) are not in this file (EDN-009). Imported by the composition root only (EDN-007).
 */
export const FEATURES = {
  readMetadata: false, // Read the app data embedded in a file (marks, systems, detection settings, aspect ratios); paid only.
  autosave: false, // Saves changes into the PDF automatically; paid only.
  saveCopy: false, // Save as a new file (the PDF with notes, written elsewhere); paid only.
  sendTo: false, // Send to other apps; paid only.
  recentFiles: false, // Keep the list of recently opened files between app starts; paid only.
  sessionRestore: false, // Reopen the previous tabs at startup; paid only.
  persistSettings: false, // Store settings between runs; paid only.
  persistFileChoices: false, // Store per-file choices (view, playing order); paid only.
  restoreZoom: false, // Restore the zoom of a file when it is opened again; paid only.
  firstRunHints: true, // The first-run hints, their setting and the two keys they store; on in every edition (DEC-241).
};
