/**
 * Fixtures: core/detection-params (popup values and rerun values) and core/mark-change (stale steps at a rerun)
 * Requirements: DET-025, DET-026, DET-030, DET-031, ANN-015
 * Expected values were derived by hand from the rules of V2-M08 S2.
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */
import type { DetectionParamKey, DetectionParams, ParamLimits, RerunScope } from '../detection-params';
import type { MarkStep } from '../mark-change';

export const LIMITS: ParamLimits = {
  width: { min: 0, max: 1, step: 0.05, precision: 0.01 },
  height: { min: 0, max: 1, step: 0.05, precision: 0.01 },
  dpi: { min: 50, max: 300, step: 10, precision: 1 },
};
export const BASE: DetectionParams = { minSystemWidth: 0.5, maxSystemWidth: 0.9, minSystemHeight: 0.1, maxSystemHeight: 0.4, dpi: 150 };

export const withParamCases: ReadonlyArray<{ id: string; name: string; key: DetectionParamKey; value: number; expected: Partial<DetectionParams> }> = [
  { id: 'WP01', name: 'a value in range is taken', key: 'minSystemWidth', value: 0.6, expected: { minSystemWidth: 0.6 } },
  { id: 'WP02', name: 'a size is rounded to the precision, not to a step', key: 'maxSystemHeight', value: 0.347, expected: { maxSystemHeight: 0.35 } },
  { id: 'WP03', name: 'a rounded size has no binary rest', key: 'minSystemHeight', value: 0.07, expected: { minSystemHeight: 0.07 } },
  { id: 'WP04', name: 'above the range', key: 'maxSystemWidth', value: 5, expected: { maxSystemWidth: 1 } },
  { id: 'WP05', name: 'below the range', key: 'minSystemHeight', value: -1, expected: { minSystemHeight: 0 } },
  { id: 'WP06', name: 'a resolution may be any whole number', key: 'dpi', value: 154, expected: { dpi: 154 } },
  { id: 'WP07', name: 'a resolution below the range', key: 'dpi', value: 1, expected: { dpi: 50 } },
  { id: 'WP08', name: 'a resolution above the range', key: 'dpi', value: 1000, expected: { dpi: 300 } },
  { id: 'WP09', name: 'a minimum width above the maximum takes the maximum with it', key: 'minSystemWidth', value: 0.95, expected: { minSystemWidth: 0.95, maxSystemWidth: 0.95 } },
  { id: 'WP10', name: 'a maximum width under the minimum takes the minimum with it', key: 'maxSystemWidth', value: 0.2, expected: { minSystemWidth: 0.2, maxSystemWidth: 0.2 } },
  { id: 'WP11', name: 'the heights follow each other the same way', key: 'minSystemHeight', value: 0.7, expected: { minSystemHeight: 0.7, maxSystemHeight: 0.7 } },
  { id: 'WP12', name: 'a maximum height under the minimum', key: 'maxSystemHeight', value: 0.05, expected: { minSystemHeight: 0.05, maxSystemHeight: 0.05 } },
  { id: 'WP13', name: 'an empty field (NaN) changes nothing', key: 'dpi', value: Number.NaN, expected: {} },
  { id: 'WP14', name: 'infinity changes nothing', key: 'maxSystemWidth', value: Number.POSITIVE_INFINITY, expected: {} },
];

const EDIT: DetectionParams = { ...BASE, dpi: 200 };
const PAGE_SET: DetectionParams = { ...BASE, dpi: 100 };

export const rerunParamCases: ReadonlyArray<{ id: string; name: string; edit: DetectionParams | null; pageSet: DetectionParams | null; scope: RerunScope; expected: DetectionParams }> = [
  { id: 'RP01', name: 'all pages without a change: the file set, also on a page with its own', edit: null, pageSet: PAGE_SET, scope: 'all', expected: BASE },
  { id: 'RP02', name: 'one page without a change: the set of the page', edit: null, pageSet: PAGE_SET, scope: 'page', expected: PAGE_SET },
  { id: 'RP03', name: 'one page without a change and without its own set: the file set', edit: null, pageSet: null, scope: 'page', expected: BASE },
  { id: 'RP04', name: 'a change wins for all pages', edit: EDIT, pageSet: PAGE_SET, scope: 'all', expected: EDIT },
  { id: 'RP05', name: 'a change wins for one page', edit: EDIT, pageSet: PAGE_SET, scope: 'page', expected: EDIT },
];

const at = (pageIndex: number) => ({ pageIndex, system: 1 });
const bookmark = (id: number, pageIndex: number) => ({ kind: 'bookmark' as const, mark: { id, at: at(pageIndex) } });

interface NamedStep extends MarkStep {
  readonly name: string;
}
const step = (name: string, pages: number[], marks: ReturnType<typeof bookmark>[] = [], removes = false): NamedStep => ({
  name, pages, change: removes ? { removed: marks, added: [] } : { removed: [], added: marks },
});
const rerunOf = (name: string, pageIndex: number, countChanged: boolean, removed: ReturnType<typeof bookmark>[] = []): NamedStep => ({
  ...step(name, [pageIndex], removed, true), replaces: { pageIndex, countChanged },
});

export const staleAtRerunCases: ReadonlyArray<{ id: string; name: string; steps: NamedStep[]; changed: number[]; stale: string[] }> = [
  { id: 'SR01', name: 'without a page step only the steps on changed pages go', steps: [step('a', [0], [bookmark(1, 0)]), step('b', [1], [bookmark(2, 1)])], changed: [1], stale: ['b'] },
  { id: 'SR02', name: 'a page step goes although no count changed; a step on that page stays when its count never did', steps: [step('a', [0], [bookmark(1, 0)]), rerunOf('r', 0, false)], changed: [], stale: ['r'] },
  { id: 'SR03', name: 'a page step that changed a count takes the older steps of its page with it', steps: [step('a', [0], [bookmark(1, 0)]), step('b', [1], [bookmark(2, 1)]), rerunOf('r', 0, true)], changed: [], stale: ['a', 'r'] },
  { id: 'SR04', name: 'and every step on a mark it had removed', steps: [step('a', [2], [bookmark(7, 2)]), rerunOf('r', 0, true, [bookmark(7, 2)])], changed: [], stale: ['a', 'r'] },
  { id: 'SR05', name: 'nothing to drop', steps: [step('a', [0], [bookmark(1, 0)])], changed: [], stale: [] },
];
