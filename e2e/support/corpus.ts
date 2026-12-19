import { readFileSync } from 'node:fs';

import { expect, type Page } from '@playwright/test';

import { DOCUMENT_OPEN_TIMEOUT_MS, FILE_CHOOSER_TIMEOUT_MS, RERUN_TIMEOUT_MS } from './timing';
import { label } from './score';

type ProfileParams = Record<'minSystemWidth' | 'maxSystemWidth' | 'minSystemHeight' | 'maxSystemHeight' | 'dpi', number>;
const PROFILES = JSON.parse(readFileSync('e2e/corpus/profiles.json', 'utf8')) as Record<string, { params: ProfileParams }>;

type CorpusHook = {
  systemCounts: () => { params: ProfileParams | null; counts: (number | null)[] };
  detectionState: () => { complete: boolean };
  redetect: (params: ProfileParams) => void;
};

/** Opens `bytes` through the file input (the caller ran `forceFileInput` and `goto`). */
export async function openPdfBytes(page: Page, name: string, bytes: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser', { timeout: FILE_CHOOSER_TIMEOUT_MS });
  await page.getByRole('button', { name: label('openFile'), exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/pdf', buffer: bytes });
}

/** Waits until the document is open (its pages are known) and returns the page count; a slower device passes a longer `timeoutMs`. */
export async function pageCountOf(page: Page, timeoutMs: number = DOCUMENT_OPEN_TIMEOUT_MS): Promise<number> {
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as { __cm: CorpusHook }).__cm.systemCounts().counts.length), { timeout: timeoutMs })
    .toBeGreaterThan(0);
  return page.evaluate(() => (globalThis as unknown as { __cm: CorpusHook }).__cm.systemCounts().counts.length);
}

/**
 * The one place that turns a profile of e2e/corpus/profiles.json into a call of the debug hook: a profile is a set of detection
 * parameters. With `rerun` all pages are detected again with it; then waits until detection of the active document is complete
 * with that set and returns the system count per page.
 */
export async function runProfile(page: Page, profile: string, rerun: boolean, timeoutMs: number = RERUN_TIMEOUT_MS): Promise<(number | null)[]> {
  const params = PROFILES[profile]?.params;
  if (params === undefined) throw new Error(`unknown corpus profile "${profile}"`);
  if (rerun) {
    await page.evaluate((p) => (globalThis as unknown as { __cm: CorpusHook }).__cm.redetect(p), params);
  }
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const hook = (globalThis as unknown as { __cm: CorpusHook }).__cm;
          const { params, counts } = hook.systemCounts();
          // A document that is still opening has no pages yet and counts as complete; a failed page stays null.
          return { params, complete: hook.detectionState().complete && counts.length > 0 && counts.every((c) => c !== null) };
        }),
      { timeout: timeoutMs },
    )
    .toEqual({ params, complete: true });
  return page.evaluate(
    () => (globalThis as unknown as { __cm: CorpusHook }).__cm.systemCounts().counts,
  );
}
