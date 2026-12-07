// Which translation keys the application uses, and what is wrong with the language files (PIP-023).
// `sources` maps a path to its text; `languages` maps a language file name to its parsed content.

/** Namespaces the code addresses with `'<namespace>.' + name`; their names are found by the patterns below, never as a whole. */
const BY_NAME = ['a11y', 'tooltip'];
const BOTH = BY_NAME;

/** How a control names its texts. */
const NAME_PATTERNS = [
  { pattern: /(?<!\[)\blabelKey="(\w+)"/g, namespaces: BOTH },
  { pattern: /\blabelKey: '(\w+)'/g, namespaces: BOTH },
  { pattern: /(?<!\[)\bappLabel="(\w+)"/g, namespaces: BOTH },
];

/** Names that reach a control through a variable, by the file that lists them. Each must still find something. */
export const DYNAMIC_NAMES = [
  { file: 'app/features/files/file-item.ts', pattern: /\b(?:invalid|encrypted|empty|unknown): '(\w+)'/g, namespaces: BOTH },
  { file: 'app/features/organization/mark-tools.ts', pattern: /\bicon: '(\w+)'/g, namespaces: BOTH },
  { file: 'app/features/shell/tool-area.ts', pattern: /\btool: '(\w+)'/g, namespaces: BOTH },
  { file: 'app/features/shell/tool-button.ts', pattern: /'(stamp\d?)'/g, namespaces: BOTH },
  { file: 'app/features/organization/detection-tool.ts', pattern: /'(detect(?:Page|All|Cancel))'/g, namespaces: BOTH },
  { file: 'app/features/shell/document-view.ts', pattern: /\b(?:down|up)="(\w+)"/g, namespaces: BOTH },
  { file: 'app/ui/number-stepper/number-stepper.ts', pattern: /input\('(minus|plus)'\)/g, namespaces: BOTH },
  { file: 'app/features/shell/bottom-bar.ts', pattern: /'(\w+(?:Indicator|Slider))'/g, namespaces: ['a11y'] },
];

const flatten = (value, prefix = '') =>
  Object.entries(value).flatMap(([key, entry]) =>
    typeof entry === 'object' ? flatten(entry, `${prefix}${key}.`) : [[`${prefix}${key}`, entry]],
  );

/**
 * The problems of the language files, one line each: keys no source uses, keys a source names that a file lacks, and
 * empty texts. A key is used when it is written out in full, lies under a written prefix (`'a.b.' + x`, `` `a.b.${x}` ``)
 * or is named by one of the patterns above. `dynamic` is the list of per-file patterns, relative to `root`.
 */
export function findTranslationProblems({ sources, languages, root, dynamic = DYNAMIC_NAMES }) {
  const files = new Map(Object.entries(languages).map(([name, content]) => [name, new Map(flatten(content))]));
  const keys = new Set([...files.values()].flatMap((texts) => [...texts.keys()]));
  const namespaces = [...new Set([...keys].map((key) => key.split('.')[0]))].join('|');
  const written = new RegExp(`(['"\`])((?:${namespaces})\\.[\\w.-]*\\w)\\1`, 'g');
  const prefixed = new RegExp(`['\`]((?:${namespaces})\\.(?:[\\w-]+\\.)*)(?:'\\s*\\+|\\$\\{)`, 'g');

  const named = new Set();
  const prefixes = new Set();
  const problems = [];
  const collect = (text, { pattern, namespaces: into }) => {
    const names = [...text.matchAll(pattern)].map((match) => match[1]);
    for (const name of names) for (const namespace of into) named.add(`${namespace}.${name}`);
    return names.length;
  };
  for (const text of Object.values(sources)) {
    for (const entry of NAME_PATTERNS) collect(text, entry);
    for (const match of text.matchAll(written)) named.add(match[2]);
    for (const match of text.matchAll(prefixed)) {
      if (!BY_NAME.includes(match[1].slice(0, -1))) prefixes.add(match[1]);
    }
  }
  for (const entry of dynamic) {
    if (collect(sources[`${root}/${entry.file}`] ?? '', entry) === 0) {
      problems.push(`${entry.file}: the pattern ${entry.pattern.source} finds no key; update scripts/lib/translations.mjs`);
    }
  }

  const used = (key) => named.has(key) || [...prefixes].some((prefix) => key.startsWith(prefix));
  for (const [file, texts] of files) {
    for (const [key, text] of texts) {
      if (!used(key)) problems.push(`${file}: unused key ${key}`);
      else if (String(text).trim() === '') problems.push(`${file}: empty text ${key}`);
    }
    for (const key of named) {
      if (!texts.has(key)) problems.push(`${file}: missing key ${key}`);
    }
  }
  return problems;
}
