import { readFileSync } from 'node:fs';
import { PRIVACY_PAGE, privacyPage } from '../../scripts/lib/privacy-page.mjs';
import {
  CAPTIONS,
  CAPTION_SECTION,
  STORE_EDITIONS,
  STORE_FIELDS,
  STORE_LANGUAGES,
  parseStoreText,
} from '../../scripts/lib/store-texts.mjs';
import { TUNABLES } from '../config/tunables';

/** The fields that are missing, empty or longer than the limit, and the fields that are not expected. */
function findings(fields: Record<string, string>, limits: Record<string, number>): string[] {
  return [
    ...Object.entries(limits)
      .filter(([field, limit]) => !fields[field] || [...fields[field]].length > limit)
      .map(([field]) => `${field}: ${[...(fields[field] ?? '')].length}`),
    ...Object.keys(fields).filter((field) => !(field in limits)),
  ];
}

describe('store texts', () => {
  it('STO-010 the store texts cover the languages of the app', () => {
    expect(STORE_LANGUAGES).toEqual(TUNABLES.i18n.languages);
  });

  for (const [store, limits] of Object.entries(STORE_FIELDS)) {
    for (const language of STORE_LANGUAGES) {
      it(`STO-010 ${store} ${language} has every text of both listings within the store's limits`, () => {
        const sections = parseStoreText(readFileSync(`docs/store/${store}/${language}.md`, 'utf8'));
        expect(Object.keys(sections)).toEqual([...STORE_EDITIONS, CAPTION_SECTION]);
        for (const edition of STORE_EDITIONS) {
          expect(findings(sections[edition] ?? {}, limits)).toEqual([]);
        }
        expect(findings(sections[CAPTION_SECTION] ?? {}, CAPTIONS)).toEqual([]);
      });
    }
  }

  it('STO-015 the privacy page says what the translation files say', () => {
    expect(readFileSync(PRIVACY_PAGE, 'utf8')).toBe(privacyPage());
  });
});
