// Translation keys (PIP-023): every key of the language files is used, every key the code names exists, and no text is empty.
// Specs and test helpers do not count as uses. Optional argument: source folder (lint self-test; it then has no per-file patterns).
import { readdir, readFile } from 'node:fs/promises';
import { DYNAMIC_NAMES, findTranslationProblems } from './lib/translations.mjs';

const root = process.argv[2] ?? 'src';
const isSource = (path) => /\.(ts|html)$/.test(path) && !/\.(spec|cases|d)\.ts$/.test(path) && !path.startsWith(`${root}/testing/`);

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(path, out);
    else out.push(path);
  }
  return out;
}

const paths = await walk(root);
const sources = Object.fromEntries(await Promise.all(paths.filter(isSource).map(async (path) => [path, await readFile(path, 'utf8')])));
const languages = Object.fromEntries(
  await Promise.all(
    paths
      .filter((path) => path.startsWith(`${root}/assets/i18n/`) && path.endsWith('.json'))
      .map(async (path) => [path, JSON.parse(await readFile(path, 'utf8'))]),
  ),
);
const problems = findTranslationProblems({ sources, languages, root, dynamic: process.argv[2] ? [] : DYNAMIC_NAMES });
if (problems.length > 0) {
  console.error(problems.map((line) => `${line} (PIP-023)`).join('\n'));
  process.exit(1);
}
console.log('translation check ok');
