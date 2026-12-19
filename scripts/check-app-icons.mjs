// App icon check (V2-M19 S1, STO-008, STO-009): every icon file that scripts/build-app-icons.mjs generates exists with the right
// dimensions and alpha rule, the sources are usable, and no launcher icon is left in android/app/src/main/res. Optional argument:
// repository root (lint self-test). Exits non-zero with one line per violation.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { findIconProblems, parseAppIconTunables } from './lib/app-icons.mjs';

const root = process.argv[2] ?? '.';
const read = (path) => {
  try {
    return readFileSync(join(root, path));
  } catch {
    return undefined;
  }
};
const list = (dir) => {
  try {
    return readdirSync(join(root, dir));
  } catch {
    return [];
  }
};
const tunables = readFileSync(join(root, 'src/config/tunables.ts'), 'utf8');
const problems = findIconProblems({ spec: parseAppIconTunables(tunables), read, list, tunables });
if (problems.length > 0) {
  console.error(problems.map((problem) => `${problem} (STO-009)`).join('\n'));
  process.exit(1);
}
console.log('app icons ok');
