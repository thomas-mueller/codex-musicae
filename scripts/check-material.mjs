// Material first (V2-M15b, UIX-044, UIX-045): no hand-built controls and no styling of Material internals. Optional arguments: source
// folder, exceptions file, pending file (lint self-test).
import { readdir, readFile } from 'node:fs/promises';
import { findMaterialViolations, judgeMaterialViolations } from './lib/material-check.mjs';
import { parseExceptions } from './lib/unused-code.mjs';

const root = process.argv[2] ?? 'src';
const exceptionsPath = process.argv[3] ?? 'docs/material-exceptions.md';
const pendingPath = process.argv[4] ?? 'scripts/material-pending.json';

const files = {};
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (path !== 'src/testing' && !entry.name.startsWith('lint-selftest-')) await walk(path);
    } else if (/\.(ts|html|css|scss)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
      files[path] = await readFile(path, 'utf8');
    }
  }
}
await walk(root);

const exceptions = new Set(parseExceptions(await readFile(exceptionsPath, 'utf8')).keys());
const pending = new Set(JSON.parse(await readFile(pendingPath, 'utf8')).files);
const lines = judgeMaterialViolations({ violations: findMaterialViolations(files), exceptions, pending });
if (lines.length > 0) {
  console.error(lines.join('\n'));
  process.exit(1);
}
console.log(`material check ok: ${pending.size} files not yet migrated, ${exceptions.size} exceptions`);
