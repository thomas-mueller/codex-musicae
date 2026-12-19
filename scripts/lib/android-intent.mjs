// The shell commands the native suite (V2-M18 S4, TST-019) sends to an Android device or emulator through adb. Pure: the callers run them.

/** The folder of the device that the native suite puts PDFs in; readable by the shell user, offered to the app through the documents provider. */
export const DEVICE_FOLDER = '/sdcard/Download';
const DOCUMENTS_PROVIDER = 'content://com.android.externalstorage.documents/document';
const PRIMARY_VOLUME = 'primary';
const SINGLE_QUOTE = "'";

/** The path of a file the suite pushed to the device. */
export function devicePath(fileName) {
  return `${DEVICE_FOLDER}/${fileName}`;
}

/** The `content:` address of a pushed file in the documents provider of the device (the folder name is the part after `/sdcard/`). */
export function documentUri(fileName) {
  const folder = DEVICE_FOLDER.replace(/^\/sdcard\//, '');
  return `${DOCUMENTS_PROVIDER}/${encodeURIComponent(`${PRIMARY_VOLUME}:${folder}/${fileName}`)}`;
}

/** A word for the device shell: single quotes keep every character, a single quote inside is closed, escaped and opened again. */
export function shellQuote(text) {
  return `${SINGLE_QUOTE}${String(text).replaceAll(SINGLE_QUOTE, `${SINGLE_QUOTE}\\${SINGLE_QUOTE}${SINGLE_QUOTE}`)}${SINGLE_QUOTE}`;
}

/**
 * "Open with" for a pushed PDF: a VIEW intent for the main activity of the app, with read, write and persistable grants so that the app can keep
 * and write the file (EDN-001, FIL-018). The app queues it and the web side drains it (`CapOpenWith`).
 */
export function viewPdfCommand({ pkg, activity, fileName }) {
  return [
    'am start',
    '-a android.intent.action.VIEW',
    '-t application/pdf',
    `-d ${shellQuote(documentUri(fileName))}`,
    '--grant-read-uri-permission --grant-write-uri-permission --grant-persistable-uri-permission',
    `-n ${shellQuote(`${pkg}/${activity}`)}`,
  ].join(' ');
}

const ROOT_UID = 0;
const SYSTEM_UID = 1000;

/** A command as the user `uid` of the device: `su` exists on the userdebug images of the emulator (`google_apis`), not on a production device. */
function asUid(uid, command) {
  return `su ${uid} sh -c ${shellQuote(command)}`;
}

/** A command as the root user: reads what the shell user may not (the probes of a failed run). */
export function asRoot(command) {
  return asUid(ROOT_UID, command);
}

/**
 * A command as the system user, for the intent of "Open with". The shell user may not grant a URI of the documents provider ("UID 2000 does not have
 * permission", first emulator run), and root is let through but creates no grant for the app (the app then reads "permission lost", `dumpsys activity
 * permissions` lists nothing). Only the system user always grants the URI to the target app, as the system does when the user picks a file.
 */
export function asSystem(command) {
  return asUid(SYSTEM_UID, command);
}
