// The shell commands the native suite (V2-M18 S4, TST-019) sends to an Android device or emulator through adb. Pure: the callers run them.

/** Where the suite pushes a PDF first: writable by the shell user, readable by every app (`adb push` makes the file world-readable). */
const STAGING_FOLDER = '/data/local/tmp';
/** The folder of the app that its own `FileProvider` serves (`res/xml/file_paths.xml`: `cache-path` named `send`), relative to the data folder of the app. */
const APP_FOLDER = 'cache/send';
const FILE_PROVIDER_SUFFIX = '.fileprovider';
const FILE_PROVIDER_PATH = 'send';
const SINGLE_QUOTE = "'";

/** The path where the suite pushes a file before it is moved into the app. */
export function stagedPath(fileName) {
  return `${STAGING_FOLDER}/${fileName}`;
}

/**
 * The `content:` address of a file in the folder of the app that its own `FileProvider` serves. The app needs no grant for its own provider: the
 * documents provider of the device refuses a grant from the shell ("Permission Denial … obtain access using ACTION_OPEN_DOCUMENT"), the same address
 * works on every device, and the app reads and writes the file through it as it does a file it picked.
 */
export function fileUri({ pkg, fileName }) {
  return `content://${pkg}${FILE_PROVIDER_SUFFIX}/${FILE_PROVIDER_PATH}/${encodeURIComponent(fileName)}`;
}

/** Moves a pushed file into the folder of the app (the app is a debug build: `run-as` runs as the app). */
export function placeInAppCommand({ pkg, fileName }) {
  const inner = `mkdir -p ${APP_FOLDER} && cp ${shellQuote(stagedPath(fileName))} ${shellQuote(`${APP_FOLDER}/${fileName}`)}`;
  return `run-as ${pkg} sh -c ${shellQuote(inner)} && rm -f ${shellQuote(stagedPath(fileName))}`;
}

/** The content of the file in the folder of the app, as base64: the shell service may change line ends in raw output, which would damage a PDF. */
export function readFromAppCommand({ pkg, fileName }) {
  return `run-as ${pkg} base64 ${shellQuote(`${APP_FOLDER}/${fileName}`)}`;
}

/** What the app holds in its folder, for the evidence of a failed run. */
export function listAppFolderCommand({ pkg }) {
  return `run-as ${pkg} ls -ln ${APP_FOLDER}`;
}

/** A word for the device shell: single quotes keep every character, a single quote inside is closed, escaped and opened again. */
export function shellQuote(text) {
  return `${SINGLE_QUOTE}${String(text).replaceAll(SINGLE_QUOTE, `${SINGLE_QUOTE}\\${SINGLE_QUOTE}${SINGLE_QUOTE}`)}${SINGLE_QUOTE}`;
}

/**
 * "Open with" for a PDF in the folder of the app: a VIEW intent for the main activity of the app, with read, write and persistable grants as a file
 * manager sends them, so that the app opens the file as writable (EDN-001, FIL-018). The app queues it and the web side drains it (`CapOpenWith`).
 */
export function viewPdfCommand({ pkg, activity, fileName }) {
  return [
    'am start',
    '-a android.intent.action.VIEW',
    '-t application/pdf',
    `-d ${shellQuote(fileUri({ pkg, fileName }))}`,
    '--grant-read-uri-permission --grant-write-uri-permission --grant-persistable-uri-permission',
    `-n ${shellQuote(`${pkg}/${activity}`)}`,
  ].join(' ');
}

const ROOT_UID = 0;
const SYSTEM_UID = 1000;

/** A command as the user `uid` of the device: `su` exists on the userdebug images of the emulator (the AOSP `default` image), not on a production device. */
function asUid(uid, command) {
  return `su ${uid} sh -c ${shellQuote(command)}`;
}

/** A command as the root user: reads what the shell user may not (the probes of a failed run). */
export function asRoot(command) {
  return asUid(ROOT_UID, command);
}

/**
 * A command as the system user, for the intent of "Open with": the shell user may not name grant flags for a URI it holds no access to ("UID 2000 does
 * not have permission"), the system user is not checked.
 */
export function asSystem(command) {
  return asUid(SYSTEM_UID, command);
}
