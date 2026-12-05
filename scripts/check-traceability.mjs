// Requirement traceability (M17 S4, PLT-011, TST-006): every `done` requirement is named by a test or listed with a reason in
// docs/traceability-exceptions.md; every ID a test names exists; no test names only retired (changed or dropped) IDs
// (TST-030); no test is skipped without a reason. Writes docs/traceability.md (generated, deterministic); with --check it
// fails instead when that file is stale (used by `npm run lint`). An argument other than --check is the root that docs/, src/
// and e2e/ are read from (`.` by default; the lint self-test passes a small tree).
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const check = process.argv.includes('--check');
const root = process.argv.slice(2).find((argument) => argument !== '--check') ?? '.';
const REQUIREMENTS = join(root, 'docs/requirements.md');
const EXCEPTIONS = join(root, 'docs/traceability-exceptions.md');
const OUTPUT = join(root, 'docs/traceability.md');
const ID = /\b[A-Z][A-Z0-9]{2}-\d{3}\b/g;
const REQUIREMENT_LINE = /^- \*\*([A-Z][A-Z0-9]{2}-\d{3})\*\* \[(v1|v1-optional|v2|backlog)·(todo|done|changed|dropped)·M(\d+[a-z]?)\]/;
const EXCEPTION_LINE = /^- \*\*([A-Z][A-Z0-9]{2}-\d{3})\*\*\s+(\S.*)$/;
const TEST_CALL = /\b(?:it|test|desktopTest|describe)(?:\.\w+)*\s*\(\s*(['"`])/g;
const EACH_CALL = /\b(?:it|test|desktopTest|describe)(?:\.\w+)*\.each\s*\(/g;
const CASE_TITLE = /caseTitle\([^,()]+,\s*'([^']+)'\)/g;
const FIXTURE_REQ = /\breq:\s*'([^']+)'/g;
const SKIP_CALL = /\b(?:test|it|describe)\.(?:skip|fixme)\s*\(/g;
const idsOf = (text) => text.match(ID) ?? [];

async function walk(dir, accept, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') await walk(path, accept, out);
    } else if (accept(path)) {
      out.push(path);
    }
  }
  return out;
}

/** The text between the quote that opens at `start` and its closing quote (escapes skipped). */
function stringAt(source, start) {
  const quote = source[start];
  let i = start + 1;
  while (i < source.length && source[i] !== quote) i += source[i] === '\\' ? 2 : 1;
  return source.slice(start + 1, i);
}

/** Top-level arguments of the call whose "(" is at `open`, and where its ")" is. */
function argumentsAt(source, open) {
  const args = [];
  let depth = 0;
  let from = open + 1;
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (c === "'" || c === '"' || c === '`') {
      i += stringAt(source, i).length + 1;
    } else if ('([{'.includes(c)) {
      depth++;
    } else if (')]}'.includes(c)) {
      depth--;
      if (depth === 0) {
        args.push(source.slice(from, i).trim());
        return { args: args.filter((a) => a !== ''), end: i };
      }
    } else if (c === ',' && depth === 1) {
      args.push(source.slice(from, i).trim());
      from = i + 1;
    }
  }
  return { args, end: source.length };
}

/** Where the title of every test starts: `it('…')` and, behind the table, `it.each(…)('…')`. */
function titlesOf(source) {
  const titles = [...source.matchAll(TEST_CALL)].map((match) => ({ index: match.index, quote: match.index + match[0].length - 1 }));
  for (const match of source.matchAll(EACH_CALL)) {
    const after = argumentsAt(source, match.index + match[0].length - 1).end + 1;
    const call = /^\s*\(\s*(?=['"`])/.exec(source.slice(after));
    if (call) titles.push({ index: match.index, quote: after + call[0].length });
  }
  return titles;
}

const lineOf = (source, index) => source.slice(0, index).split('\n').length;

const requirements = new Map();
for (const line of (await readFile(REQUIREMENTS, 'utf8')).split('\n')) {
  const match = REQUIREMENT_LINE.exec(line);
  if (match) requirements.set(match[1], { target: match[2], status: match[3] });
}

const exceptions = new Map();
for (const line of (await readFile(EXCEPTIONS, 'utf8').catch(() => '')).split('\n')) {
  const match = EXCEPTION_LINE.exec(line);
  if (match) exceptions.set(match[1], match[2]);
}

const violations = [];
const tests = new Map(); // ID -> count
/** Counts the IDs of one title or `req`; one that names retired requirements only is a violation (TST-030). */
const count = (title, file, line) => {
  const ids = [...new Set(idsOf(title))];
  for (const id of ids) {
    if (!requirements.has(id)) {
      violations.push(`${file}:${line}: a test names ${id}, which is not in ${REQUIREMENTS}`);
    } else {
      tests.set(id, (tests.get(id) ?? 0) + 1);
    }
  }
  const retired = (id) => ['changed', 'dropped'].includes(requirements.get(id)?.status);
  if (ids.length > 0 && ids.every(retired)) {
    violations.push(`${file}:${line}: a test names only retired requirements (${ids.join(', ')}); name the requirement that replaced them or remove the test`);
  }
};

const specs = [
  ...(await walk(join(root, 'src'), (p) => p.endsWith('.spec.ts'))),
  ...(await walk(join(root, 'e2e'), (p) => p.endsWith('.ts'))),
].sort();
const fixtures = await walk(join(root, 'src'), (p) => /\/fixtures\/[^/]+\.ts$/.test(p));

for (const file of specs) {
  const source = await readFile(file, 'utf8');
  for (const { index, quote } of titlesOf(source)) {
    count(stringAt(source, quote), file, lineOf(source, index));
  }
  for (const match of source.matchAll(CASE_TITLE)) {
    count(match[1], file, lineOf(source, match.index));
  }
  // "No silent skips": a skip names its condition and its reason.
  for (const match of source.matchAll(SKIP_CALL)) {
    const { args } = argumentsAt(source, match.index + match[0].length - 1);
    const quoted = (a) => /^['"`]/.test(a);
    if (args.length < 2 || quoted(args[0]) || !args.slice(1).some(quoted)) {
      violations.push(`${file}:${lineOf(source, match.index)}: a skip needs a condition and a reason string`);
    }
  }
}
for (const file of fixtures) {
  const source = await readFile(file, 'utf8');
  for (const match of source.matchAll(FIXTURE_REQ)) {
    count(match[1], file, lineOf(source, match.index));
  }
}

for (const [id, { status }] of requirements) {
  if (status === 'done' && !tests.has(id) && !exceptions.has(id)) {
    violations.push(`${id} is done but no test names it and it is not in ${EXCEPTIONS}`);
  }
}
for (const [id] of exceptions) {
  const requirement = requirements.get(id);
  if (!requirement) violations.push(`${EXCEPTIONS}: ${id} is not in ${REQUIREMENTS}`);
  else if (requirement.status !== 'done') violations.push(`${EXCEPTIONS}: ${id} is ${requirement.status}, not done`);
  else if (tests.has(id)) violations.push(`${EXCEPTIONS}: ${id} has tests now; remove the exception`);
}

const rows = [...requirements].sort(([a], [b]) => a.localeCompare(b)).map(([id, { target, status }]) => {
  const n = tests.get(id) ?? 0;
  return `| ${id} | ${target} | ${status} | ${n} | ${exceptions.has(id) ? 'exception' : ''} |`;
});
const document = [
  '# Traceability',
  '',
  'Generated by `scripts/check-traceability.mjs` (`npm run traceability`); do not edit. Tests = test titles that name the ID plus fixture cases with a `req` field; `exception` = a `done` requirement without an automated test, with its reason in `traceability-exceptions.md`.',
  '',
  '| ID | Target | Status | Tests | Note |',
  '|---|---|---|---|---|',
  ...rows,
  '',
].join('\n');

if (check) {
  if ((await readFile(OUTPUT, 'utf8').catch(() => '')) !== document) {
    violations.push(`${OUTPUT} is stale: run "npm run traceability" and commit it`);
  }
} else {
  await writeFile(OUTPUT, document, 'utf8');
}

if (violations.length > 0) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`traceability ok: ${requirements.size} requirements, ${tests.size} with tests, ${exceptions.size} exceptions`);
}
