import { TUNABLES } from '../../../config/tunables';
import { composeSlide } from '../../core';
import { composeSlideCases, wideComposeCases } from '../../core/fixtures/composition.cases';
import { drawComposition, drawOverlays } from './draw-composition';
import type { SlideContext } from './draw-composition';

type Call = readonly [string, ...unknown[]];

/** Records fillStyle / globalAlpha assignments and calls in order. */
function recorder(): { context: SlideContext; calls: Call[] } {
  const calls: Call[] = [];
  const context: SlideContext = {
    set fillStyle(value) {
      calls.push(['fillStyle', value]);
    },
    get fillStyle() {
      return '';
    },
    set globalAlpha(value) {
      calls.push(['globalAlpha', value]);
    },
    get globalAlpha() {
      return 1;
    },
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    drawImage: (image, ...args) => calls.push(['drawImage', image, ...args]),
  };
  return { context, calls };
}

const bitmapsFor = (count: number): ImageBitmap[] => Array.from({ length: count }, () => ({}) as ImageBitmap);

function expected(id: string, pxPerUnit: number, bitmaps: ImageBitmap[]): Call[] {
  const c = composeSlideCases.find((x) => x.id === id);
  if (!c) {
    throw new Error(`fixture ${id} missing`);
  }
  const grey = TUNABLES.colors.canvasGrey;
  const p = pxPerUnit;
  const e = c.expected;
  const calls: Call[] = [['fillStyle', grey], ['fillRect', 0, 0, e.width * p, e.height * p]];
  e.contents.forEach((content, i) => {
    calls.push(['drawImage', bitmaps[i], content.dest.x * p, content.dest.y * p, content.dest.width * p, content.dest.height * p]);
  });
  return calls;
}

function dimming(id: string, pxPerUnit: number): Call[] {
  const c = composeSlideCases.find((x) => x.id === id)!;
  const composition = composeSlide(c.plan, c.systems, c.pages);
  const { context, calls } = recorder();
  drawOverlays(context, composition, pxPerUnit);
  return calls;
}

function draw(id: string, pxPerUnit: number): { calls: Call[]; bitmaps: ImageBitmap[] } {
  const c = composeSlideCases.find((x) => x.id === id);
  if (!c) {
    throw new Error(`fixture ${id} missing`);
  }
  const composition = composeSlide(c.plan, c.systems, c.pages);
  const bitmaps = bitmapsFor(composition.contents.length);
  const { context, calls } = recorder();
  drawComposition(context, composition, bitmaps, pxPerUnit);
  return { calls, bitmaps };
}

describe('drawComposition', () => {
  for (const id of ['CP01', 'CP02', 'CP06']) {
    it(`SLD-007 ${id}: grey background and one drawImage per content, no dimming`, () => {
      const { calls, bitmaps } = draw(id, 1);
      const want = expected(id, 1, bitmaps);
      expect(calls.length).toBe(want.length);
      calls.forEach((call, i) => {
        const [name, ...args] = call;
        const [wantName, ...wantArgs] = want[i] ?? [];
        expect(name).toBe(wantName);
        args.forEach((arg, k) => (typeof arg === 'number' ? expect(arg).toBeCloseTo(wantArgs[k] as number, 9) : expect(arg).toBe(wantArgs[k])));
      });
    });
  }

  it('SLD-036 the dimming is drawn on its own, with the overlay opacity, and the alpha is reset after each overlay', () => {
    const calls = dimming('CP02', 1);
    const alphas = calls.filter((c) => c[0] === 'globalAlpha').map((c) => c[1]);
    expect(alphas.length).toBeGreaterThan(0);
    expect(alphas.length % 2).toBe(0);
    alphas.forEach((a, i) => expect(a).toBe(i % 2 === 0 ? TUNABLES.colors.overlayOpacity : 1));
    expect(draw('CP02', 1).calls.some((c) => c[0] === 'globalAlpha')).toBe(false);
  });

  it('SLD-021 every coordinate scales with pxPerUnit', () => {
    const one = draw('CP01', 1).calls;
    const two = draw('CP01', 2).calls;
    expect(two.length).toBe(one.length);
    one.forEach((call, i) => {
      if (call[0] === 'fillRect') {
        (two[i] ?? []).slice(1).forEach((v, k) => expect(v as number).toBeCloseTo((call[k + 1] as number) * 2, 9));
      }
    });
  });

  it('SLD-007 a missing bitmap leaves the grey background there', () => {
    const c = composeSlideCases.find((x) => x.id === 'CP01');
    if (!c) {
      throw new Error('fixture CP01 missing');
    }
    const composition = composeSlide(c.plan, c.systems, c.pages);
    const { context, calls } = recorder();
    drawComposition(context, composition, [], 1);
    expect(calls.some((call) => call[0] === 'drawImage')).toBe(false);
    expect(calls[1]?.[0]).toBe('fillRect');
  });

  it('SLD-021 SLD-029 a wider picture is canvas gray all over where the page has no content', () => {
    const c = wideComposeCases[1]!; // picture 1200 x 600, overlay from 100 to 1100
    const composition = composeSlide(c.plan, c.systems, c.pages, c.picture);
    const { context, calls } = recorder();
    drawComposition(context, composition, bitmapsFor(composition.contents.length), 2);
    expect(calls.slice(0, 2)).toEqual([['fillStyle', TUNABLES.colors.canvasGrey], ['fillRect', 0, 0, 2400, 1200]]);
    const dim = recorder();
    drawOverlays(dim.context, composition, 2);
    expect(dim.calls.filter((call) => call[0] === 'fillRect').at(-1)).toEqual(['fillRect', 200, 1000, 2000, 200]);
  });
});
