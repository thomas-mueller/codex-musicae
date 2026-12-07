/**
 * Fixtures: core/layout
 * Requirements: UIX-003
 * Expected values were computed with an independent reference implementation (docs/reference/core-reference.mjs
 * and docs/reference/core-reference-2.mjs). Compare floating-point numbers with a tolerance (toBeCloseTo(expected, 9)).
 * Do not edit expected values without recording the reason in docs/changelog.md.
 */

export const sizeClassLimits = { compactMaxWidthPx: 600, compactMaxHeightPx: 480 } as const;

export const sizeClassCases: ReadonlyArray<{ id: string; req: string; width: number; height: number; expected: 'compact' | 'expanded' }> = [
  { id: 'SZ1', req: 'UIX-003', width: 320, height: 568, expected: 'compact' },
  { id: 'SZ2', req: 'UIX-003', width: 599, height: 800, expected: 'compact' },
  { id: 'SZ3', req: 'UIX-003', width: 600, height: 800, expected: 'expanded' },
  { id: 'SZ4', req: 'UIX-003', width: 800, height: 479, expected: 'compact' },
  { id: 'SZ5', req: 'UIX-003', width: 800, height: 480, expected: 'expanded' },
  { id: 'SZ6', req: 'UIX-003', width: 360, height: 800, expected: 'compact' },
  { id: 'SZ7', req: 'UIX-003', width: 800, height: 360, expected: 'compact' },
  { id: 'SZ8', req: 'UIX-003', width: 1280, height: 800, expected: 'expanded' },
  { id: 'SZ9', req: 'UIX-003', width: 2560, height: 1440, expected: 'expanded' },
  { id: 'SZ10', req: 'UIX-003', width: 600, height: 480, expected: 'expanded' },
];

export const narrowCases: ReadonlyArray<{ id: string; req: string; width: number; expected: boolean }> = [
  { id: 'NW1', req: 'UIX-077', width: 0, expected: false },
  { id: 'NW2', req: 'UIX-077', width: 320, expected: true },
  { id: 'NW3', req: 'UIX-077', width: 599, expected: true },
  { id: 'NW4', req: 'UIX-077', width: 600, expected: false },
  { id: 'NW5', req: 'UIX-077', width: 800, expected: false },
];

export const sidenavLimits = { ...sizeClassLimits, sidenavWideMinWidthPx: 1200 } as const;

export const sidenavCases: ReadonlyArray<{ id: string; req: string; width: number; height: number; expected: 'wide' | 'medium' | 'overlay' }> = [
  { id: 'SN1', req: 'UIX-068', width: 0, height: 0, expected: 'overlay' },
  { id: 'SN2', req: 'UIX-068', width: 599, height: 800, expected: 'overlay' },
  { id: 'SN3', req: 'UIX-068', width: 600, height: 800, expected: 'medium' },
  { id: 'SN4', req: 'UIX-068', width: 1199, height: 800, expected: 'medium' },
  { id: 'SN5', req: 'UIX-068', width: 1200, height: 800, expected: 'wide' },
  { id: 'SN6', req: 'UIX-068', width: 1280, height: 479, expected: 'overlay' },
  { id: 'SN7', req: 'UIX-068', width: 800, height: 360, expected: 'overlay' },
];
