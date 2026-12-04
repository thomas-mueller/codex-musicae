/**
 * The advance widths of the built-in PDF font Helvetica with WinAnsiEncoding, in thousandths of the text size. The keys are also
 * the only characters a text annotation can hold (LIM-044). The values are those of the font's own metrics; a spec compares
 * every one of them with pdf-lib. DEC-201
 */
const GROUPS: ReadonlyArray<readonly [advance: number, characters: string]> = [
  [191, '\''],
  [222, 'ijl‘’‚'],
  [260, '|¦'],
  [278, ' !,./:;I[\\]ft\u00a0·ÌÍÎÏìíîï'],
  [333, '()-`r¡¨\u00ad¯²³´¸¹ˆ˜“”„‹›'],
  [334, '{}'],
  [350, '•'],
  [355, '"'],
  [365, 'º'],
  [370, 'ª'],
  [389, '*'],
  [400, '°'],
  [469, '^'],
  [500, 'JcksvxyzçýÿšŸž'],
  [537, '¶'],
  [556, '#$0123456789?L_abdeghnopqu¢£¤¥§«µ»àáâãäåèéêëðñòóôõöùúûüþƒ–†‡€'],
  [584, '+<=>~¬±×÷'],
  [611, 'FTZ¿ßøŽ'],
  [667, '&ABEKPSVXYÀÁÂÃÄÅÈÉÊËÝÞŠ'],
  [722, 'CDHNRUwÇÐÑÙÚÛÜ'],
  [737, '©®'],
  [778, 'GOQÒÓÔÕÖØ'],
  [833, 'Mm'],
  [834, '¼½¾'],
  [889, '%æ'],
  [944, 'Wœ'],
  [1000, 'ÆŒ—…‰™'],
  [1015, '@'],
];

export const HELVETICA_ADVANCES: Readonly<Record<string, number>> = Object.fromEntries(
  GROUPS.flatMap(([advance, characters]) => Array.from(characters, (character) => [character, advance])),
);
