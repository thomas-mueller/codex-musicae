// @vitest-environment node
/** core/slides, page-break modes. Fixtures: fixtures/page-break.cases.ts */
import { pageBreakCases } from './fixtures/page-break.cases';
import type { PageBreakCase } from './fixtures/page-break.cases';
import { buildSlides } from './slides';
import type { SlidePlan } from './slides';

const WIDTH = 940;

function slidesOf(c: PageBreakCase): SlidePlan[] {
  const entries = c.entries ?? c.systems.map((s) => s.index);
  const forcedBreakAfter = entries.slice(1).map((_, i) => c.breaksAfter?.includes(i) ?? false);
  // the slide breaks as the app gives them: by the system they follow
  const breakJunctions = new Set((c.breaksAfter ?? []).map((i) => entries[i]!));
  return buildSlides({ entries, forcedBreakAfter, breakJunctions, systems: c.systems, slideWidth: WIDTH, aspectRatio: WIDTH / c.slideHeight }, c.pageBreak);
}

const written = (slide: SlidePlan): string =>
  `${slide.entryStart}-${slide.entryEnd}:${slide.regions.map((r) => `${r.firstSystem}-${r.lastSystem}`).join('+')}`;

describe('buildSlides', () => {
  for (const c of pageBreakCases) {
    it(`${c.req} ${c.id}: page break ${c.pageBreak}`, () => {
      expect(slidesOf(c).map(written)).toEqual(c.expected);
    });
  }

  it('SLD-026 a part is shown whole: its area holds every system of it, and one taller than the slide is shrunk to fit', () => {
    const [first, second] = slidesOf(pageBreakCases.find((c) => c.id === 'PB22')!);
    expect(second!.regions[0]!.area).toEqual({ x: 30, y: 900, width: 940, height: 840 });
    expect(first!.enlarged).toBe(false);
    expect(first!.height).toBeCloseTo(900, 9);
    const [tall] = slidesOf(pageBreakCases.find((c) => c.id === 'PB21')!);
    expect(tall!.enlarged).toBe(true);
    expect(tall!.height).toBe(2000);
    expect(tall!.width).toBeCloseTo((2000 * WIDTH) / 900, 9);
  });
});
