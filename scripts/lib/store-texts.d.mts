export const STORE_LANGUAGES: string[];
export const STORE_EDITIONS: string[];
export const STORE_FIELDS: Record<string, Record<string, number>>;
export const CAPTION_SECTION: string;
export const CAPTIONS: Record<string, number>;
export function parseStoreText(source: string): Record<string, Record<string, string>>;
