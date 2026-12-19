export function stagedPath(fileName: string): string;
export function fileUri(options: { pkg: string; fileName: string }): string;
export function placeInAppCommand(options: { pkg: string; fileName: string }): string;
export function readFromAppCommand(options: { pkg: string; fileName: string }): string;
export function listAppFolderCommand(options: { pkg: string }): string;
export function shellQuote(text: string): string;
export function viewPdfCommand(options: { pkg: string; activity: string; fileName: string }): string;
export function asRoot(command: string): string;
export function asSystem(command: string): string;
