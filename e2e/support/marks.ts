import type { Locator, Page } from '@playwright/test';

import type { OrgTool } from '../../src/app/state/ui.store';
import { label } from './score';
import { openTools } from './overlays';

const TOOL_ICONS: Record<Exclude<OrgTool, 'refine' | 'delete'>, string> = { bookmark: 'bookmark', start: 'startMark', stop: 'stop', jump: 'jump', break: 'slideBreak' };

/** Presses an organization tool: in the strip on wide layouts, behind the organization FAB on compact ones. */
export async function pressTool(page: Page, tool: Exclude<OrgTool, 'refine' | 'delete'>): Promise<void> {
  const button = page.getByTestId(`tool-${tool}`);
  if (!(await button.isVisible())) {
    const fab = page.getByLabel(label('orgFab'), { exact: true });
    if ((await fab.locator('mat-icon').getAttribute('data-mat-icon-name')) === TOOL_ICONS[tool]) {
      await fab.click(); // UIX-051: the floating button releases the active tool
      return;
    }
    await openTools(page, 'orgFab');
  }
  await button.click();
}

/** The active area at one end of the system with this print number (1-based); needs an active mark tool. */
export function systemEnd(page: Page, system: number, end: 'left' | 'right'): Locator {
  return page.locator(`[data-testid="mark-zone"][data-print="${system}"][data-end="${end}"]`);
}

/** With the jump tool active: a jump from junction `origin` to junction `target` (right end of one system, left end of another). */
export async function tapJump(page: Page, origin: number, target: number): Promise<void> {
  await systemEnd(page, origin, 'right').click();
  await systemEnd(page, target + 1, 'left').click();
}

/** Sets a stop or toggles a slide break at a junction; no tool is active afterwards (the stop tool releases itself). */
export async function markJunction(page: Page, tool: 'stop' | 'break', junction: number): Promise<void> {
  await pressTool(page, tool);
  await systemEnd(page, junction, 'right').click();
  if (tool === 'break') {
    await pressTool(page, tool);
  }
}

/** Creates a jump with the default pass and releases the tool again; the pass stepper is closed by that. */
export async function createJump(page: Page, origin: number, target: number): Promise<void> {
  await pressTool(page, 'jump');
  await tapJump(page, origin, target);
  await page.getByTestId('pass-stepper').waitFor();
  await pressTool(page, 'jump');
}
