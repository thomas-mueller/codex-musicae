export const DEVICE_FOLDER: string;
export function devicePath(fileName: string): string;
export function documentUri(fileName: string): string;
export function shellQuote(text: string): string;
export function viewPdfCommand(options: { pkg: string; activity: string; fileName: string }): string;
export function asRoot(command: string): string;
export function asSystem(command: string): string;
