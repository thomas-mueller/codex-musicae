import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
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

/** Width and height of a JPEG, from its first start-of-frame marker. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes[at + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error('no frame header');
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

  for (const language of STORE_LANGUAGES) {
    it(`STO-013 the flyer in ${language} is a one-page PDF and a JPG of the same A4 page`, async () => {
      const pdf = await PDFDocument.load(new Uint8Array(readFileSync(`public/codex-musicae-${language}.pdf`)));
      expect(pdf.getPageCount()).toBe(1);
      const jpg = readFileSync(`public/codex-musicae-${language}.jpg`);
      expect([jpg[0], jpg[1]]).toEqual([0xff, 0xd8]);
      const { width, height } = jpegSize(jpg);
      const page = pdf.getPage(0).getSize();
      expect(height / width).toBeCloseTo(page.height / page.width, 2);
    });
  }
});
