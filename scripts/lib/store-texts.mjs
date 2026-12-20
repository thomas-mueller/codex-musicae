// STO-010: the store text files of docs/store/ and the length limits of the stores, in characters. Checked by
// src/testing/store-texts.spec.ts. The limits are not tunables, so that they stay out of the app bundle.
export const STORE_LANGUAGES = ['en', 'de', 'es', 'fr', 'it', 'pt-BR', 'nl'];
export const STORE_EDITIONS = ['free', 'paid'];

export const STORE_FIELDS = {
  'google-play': { name: 30, 'short description': 80, 'full description': 4000, "what's new": 500 },
  'app-store': { name: 30, subtitle: 30, 'promotional text': 170, description: 4000, keywords: 100, "what's new": 4000 },
};

export const CAPTION_SECTION = 'screenshot captions';
export const CAPTIONS = { systems: 80, order: 80, play: 80, annotate: 80, marks: 80, files: 80 };

/** `{ section: { field: text } }` of a file with `## section` and `### field` headings. */
export function parseStoreText(source) {
  const sections = {};
  for (const part of source.split(/^## /m).slice(1)) {
    const [head, ...fields] = part.split(/^### /m);
    sections[head.trim()] = Object.fromEntries(
      fields.map((field) => {
        const end = field.indexOf('\n');
        return [field.slice(0, end).trim(), field.slice(end + 1).trim()];
      }),
    );
  }
  return sections;
}
