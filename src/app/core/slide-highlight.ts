/**
 * core/slide-highlight — the areas that mark the slides on the pages. Requirements: ORG-061, ORG-062.
 * All geometry in page display space (PDF points).
 */
import type { Rect } from './geometry';
import type { SlidePlan } from './slides';

export interface SlideArea {
  readonly rect: Rect;
  /** The slides made of these systems, counted from 1. */
  readonly slides: readonly number[];
  /** Index into the highlight colors. */
  readonly color: number;
  /** The systems of the area, 1-based in print order. */
  readonly firstSystem: number;
  readonly lastSystem: number;
}

/**
 * The areas of every page: one per piece of a slide, the systems it is made of. Slides made of exactly the same systems are
 * one, in the color of the first of them; slides that share only some are marked each, so that the shared area blends.
 */
export function slideAreas(slides: readonly SlidePlan[], pageCount: number, colors: number): SlideArea[][] {
  const distinct = new Map<string, { readonly plan: SlidePlan; readonly first: number; readonly numbers: number[] }>();
  slides.forEach((plan, index) => {
    const key = plan.regions.map((r) => `${r.pageIndex}:${r.firstSystem}-${r.lastSystem}`).join();
    const same = distinct.get(key);
    if (same) {
      same.numbers.push(index + 1);
    } else {
      distinct.set(key, { plan, first: index, numbers: [index + 1] });
    }
  });
  const byPage: SlideArea[][] = Array.from({ length: pageCount }, () => []);
  for (const { plan, first, numbers } of distinct.values()) {
    for (const { pageIndex, area, firstSystem, lastSystem } of plan.regions) {
      byPage[pageIndex]?.push({ rect: area, slides: numbers, color: first % colors, firstSystem, lastSystem });
    }
  }
  return byPage;
}
