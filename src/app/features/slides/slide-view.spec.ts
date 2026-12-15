import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { composeSlide, displayToUser, pictureHeight, slidesAround } from '../../core';
import type { InkStroke } from '../../core';
import { PDF_RENDERER } from '../../ports/pdf-renderer';
import { ok } from '../../ports/result';
import { BitmapCache } from '../../state/bitmap-cache';
import { DocumentStore } from '../../state/document.store';
import { ResourceGovernor } from '../../state/resource-governor';
import { SessionStore } from '../../state/session.store';
import { SettingsRegistry } from '../../state/settings-registry';
import { SlideTurnStore } from '../../state/slide-turn.store';
import { fakeBitmap } from '../../state/testing/fake-bitmap';
import type { FakeBitmap } from '../../state/testing/fake-bitmap';
import { fakeRenderer } from '../../state/testing/fake-renderer';
import type { FakeHandle } from '../../state/testing/fake-renderer';
import { SlideView } from './slide-view';

const STAGE_WIDTH = 300;
const STAGE_HEIGHT = 400;
const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const SCALE = STAGE_WIDTH / PAGE_WIDTH;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('SlideView', () => {
  type Fn = ReturnType<typeof vi.fn>;
  let context: {
    drawImage: Fn; fillRect: Fn; fillStyle: string; globalAlpha: number;
    clearRect: Fn; beginPath: Fn; moveTo: Fn; lineTo: Fn; quadraticCurveTo: Fn; stroke: Fn;
    lineCap: string; lineJoin: string; strokeStyle: string; lineWidth: number; globalCompositeOperation: string;
  };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(STAGE_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(STAGE_HEIGHT);
    context = {
      drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '', globalAlpha: 1,
      clearRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(), stroke: vi.fn(),
      lineCap: '', lineJoin: '', strokeStyle: '', lineWidth: 0, globalCompositeOperation: 'source-over',
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), ...provideTestPorts()] });
  });
  afterEach(() => vi.restoreAllMocks());

  /** Two pages of three systems (200 high, 300 apart): two systems fit on a slide of ratio 1. */
  async function openDocument(complete = true): Promise<{ doc: DocumentStore; handle: FakeHandle }> {
    const renderer = TestBed.inject(PDF_RENDERER) as ReturnType<typeof fakeRenderer>;
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    doc.detection.reset(2);
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    if (complete) {
      doc.detection.finish(1, 'done', { pageIndex: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    }
    return { doc, handle: renderer.handles[0] as FakeHandle };
  }

  /** SLD-008: slide `index` with the neighboring slides above and below it, as the view composes it. */
  function composeAt(doc: DocumentStore, index: number) {
    const slides = doc.slides();
    const plan = slides[index]!;
    return composeSlide(slides[index]!, doc.geoms(), doc.pageInfos(), plan.width, {
      around: slidesAround(slides, index),
      height: pictureHeight(plan, STAGE_HEIGHT, SCALE),
    });
  }

  async function show(doc: DocumentStore) {
    const fixture = TestBed.createComponent(SlideView);
    fixture.componentRef.setInput('document', doc);
    await fixture.whenStable();
    await settle();
    return fixture;
  }

  it('SLD-007 shows a spinner while detection runs and no slide exists yet', async () => {
    const renderer = TestBed.inject(PDF_RENDERER) as ReturnType<typeof fakeRenderer>;
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    doc.detection.reset(2);
    const fixture = await show(doc);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="slide-empty-processing"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="slide-empty-error"]')).toBeNull();
  });

  it('SLD-007 shows the error icon when detection is complete and found no system', async () => {
    const renderer = TestBed.inject(PDF_RENDERER) as ReturnType<typeof fakeRenderer>;
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    doc.detection.reset(1);
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: [] });
    const fixture = await show(doc);
    expect(fixture.nativeElement.querySelector('[data-testid="slide-empty-error"]')).not.toBeNull();
  });

  it('SLD-008 SLD-038 fetches every piece of the slide at the display scale and draws it once', async () => {
    const { doc, handle } = await openDocument();
    TestBed.inject(ResourceGovernor).reportFailure(); // level 1: no prefetch, so only the slide's own requests remain
    const fixture = await show(doc);
    const composition = composeAt(doc, 0);
    const requests = handle.renderRegion.mock.calls.map(([request]) => request);
    expect(requests).toHaveLength(composition.contents.length);
    composition.contents.forEach((content, i) => {
      expect(requests[i]?.region).toEqual(content.source);
      expect(requests[i]?.scale).toBeCloseTo(SCALE);
    });
    expect(context.drawImage).toHaveBeenCalledTimes(composition.contents.length);
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    expect(parseFloat(canvas.style.width)).toBeCloseTo(composition.width * SCALE);
    expect(parseFloat(canvas.style.height)).toBeCloseTo(composition.height * SCALE);
    expect(parseFloat(canvas.style.height)).toBeCloseTo(STAGE_HEIGHT); // SLD-038: the stage is higher than the slide and is filled
  });

  it('SLD-008 a detection result for another page does not re-render the slide on display', async () => {
    const { doc, handle } = await openDocument(false);
    TestBed.inject(ResourceGovernor).reportFailure();
    await show(doc);
    const calls = handle.renderRegion.mock.calls.length;
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    doc.detection.finish(1, 'done', { pageIndex: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    await settle();
    expect(handle.renderRegion.mock.calls.length).toBe(calls);
  });

  it('SLD-011 a normal slide keeps the same display scale on the next slide', async () => {
    const { doc, handle } = await openDocument();
    TestBed.inject(ResourceGovernor).reportFailure();
    await show(doc);
    handle.renderRegion.mockClear();
    doc.goToSlide(1);
    await settle();
    expect(handle.renderRegion).toHaveBeenCalled();
    for (const [request] of handle.renderRegion.mock.calls) {
      expect(request.scale).toBeCloseTo(SCALE);
    }
  });

  it('SLD-008 the previous slide stays on the canvas until every piece of the next one has arrived', async () => {
    const { doc, handle } = await openDocument();
    TestBed.inject(ResourceGovernor).reportFailure();
    await show(doc);
    const drawn = context.fillRect.mock.calls.length;
    const releases: Array<() => void> = [];
    handle.renderRegion.mockImplementation(() => new Promise((resolve) => releases.push(() => resolve(ok(fakeBitmap())))));
    doc.goToSlide(1);
    await settle();
    expect(context.fillRect.mock.calls.length).toBe(drawn);
    // the scheduler runs a limited number of tasks per class, so the pieces are requested one after another
    expect(context.fillRect.mock.calls.length).toBe(drawn);
    for (let round = 0; round < 3; round++) {
      releases.splice(0).forEach((release) => release());
      await settle();
    }
    expect(context.fillRect.mock.calls.length).toBeGreaterThan(drawn);
  });

  it('SLD-008 prefetches the pieces of the neighbors (none under pressure, see the first fetch test)', async () => {
    const { doc, handle } = await openDocument();
    doc.goToSlide(1);
    await show(doc);
    const composition = composeAt(doc, 1);
    expect(handle.renderRegion.mock.calls.length).toBeGreaterThan(composition.contents.length);
  });

  it('NFR-027 prefetches no neighbors when the cache budget has no room for them next to the displayed slide', async () => {
    Object.defineProperty(TestBed.inject(BitmapCache), 'budgetBytes', { value: 1 });
    const { doc, handle } = await openDocument();
    doc.goToSlide(1);
    await show(doc);
    const composition = composeAt(doc, 1);
    expect(handle.renderRegion.mock.calls.length).toBe(composition.contents.length);
  });

  it('NFR-022 a piece whose render failed is asked for again, a limited number of times', async () => {
    const { doc, handle } = await openDocument();
    TestBed.inject(ResourceGovernor).reportFailure(); // no prefetch
    handle.renderRegion.mockImplementation(() => Promise.resolve({ ok: false, error: 'unknown' } as const));
    await show(doc);
    const composition = composeAt(doc, 0);
    expect(handle.renderRegion).toHaveBeenCalledTimes(composition.contents.length * (1 + TUNABLES.rendering.tileRetryMax));
  });

  /** A cache with room for one bitmap: each render that arrives closes the one before; drawing a closed one throws. */
  function evictingRenderer(handle: FakeHandle): void {
    const closed = new Set<unknown>();
    let last: ImageBitmap | null = null;
    handle.renderRegion.mockImplementation(() =>
      new Promise((resolve) => setTimeout(() => {
        closed.add(last);
        last = fakeBitmap();
        resolve(ok(last));
      })),
    );
    context.drawImage.mockImplementation((bitmap) => {
      if (closed.has(bitmap)) {
        throw new Error('The image source is detached');
      }
    });
  }

  it('NFR-022 the slide is painted from copies of its pieces, which are closed afterwards', async () => {
    const copies: FakeBitmap[] = [];
    vi.stubGlobal('createImageBitmap', () => {
      copies.push(fakeBitmap());
      return Promise.resolve(copies[copies.length - 1]);
    });
    const { doc, handle } = await openDocument();
    TestBed.inject(ResourceGovernor).reportFailure(); // no prefetch
    evictingRenderer(handle);
    await show(doc);
    await settle();
    const composition = composeAt(doc, 0);
    expect(context.drawImage.mock.calls.map(([bitmap]) => bitmap)).toEqual(copies);
    expect(copies).toHaveLength(composition.contents.length);
    expect(copies.every((copy) => copy.close.mock.calls.length === 1)).toBe(true);
    vi.unstubAllGlobals();
  });

  describe('ink (M14 S4)', () => {
    interface Inked {
      strokes: Array<{ color: string; alpha: number; op: string; width: number }>;
      clears: number;
    }
    let contexts: Map<HTMLCanvasElement, Inked>;

    beforeEach(() => {
      contexts = new Map();
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
        let inked = contexts.get(this);
        if (!inked) {
          const record: Inked = { strokes: [], clears: 0 };
          const ctx = {
            fillStyle: '', globalAlpha: 1, lineCap: '', lineJoin: '', strokeStyle: '', lineWidth: 0, globalCompositeOperation: 'source-over',
            drawImage: vi.fn(), fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(),
            clearRect: vi.fn(() => record.clears++),
            stroke: vi.fn(() => record.strokes.push({ color: ctx.strokeStyle, alpha: ctx.globalAlpha, op: ctx.globalCompositeOperation, width: ctx.lineWidth })),
          };
          inked = Object.assign(record, { ctx }) as Inked;
          contexts.set(this, inked);
          (this as unknown as { __ctx: unknown }).__ctx = ctx;
        }
        return (this as unknown as { __ctx: never }).__ctx;
      });
    });

    const byId = (root: HTMLElement, id: string) => contexts.get(root.querySelector(`[data-testid="${id}"]`) as HTMLCanvasElement);

    /** A stroke across the first piece of the slide on display (user space of its page). */
    async function strokeOnSlide(doc: DocumentStore, id: string, over: Partial<InkStroke> = {}): Promise<InkStroke> {
      const content = composeAt(doc, 0).contents[0]!;
      const box = doc.pageInfos()[content.pageIndex]!.box;
      const { source } = content;
      const a = displayToUser({ x: source.x + source.width * 0.3, y: source.y + source.height / 2 }, box);
      const b = displayToUser({ x: source.x + source.width * 0.6, y: source.y + source.height / 2 }, box);
      return { id, pageIndex: content.pageIndex, points: [a, b], color: '#D32F2F', widthPt: 3, opacity: 1, multiply: false, ...over };
    }

    it('ANN-012 the strokes of the page on display are drawn: pens on the pen canvas, the highlighter with opacity and multiply on its own', async () => {
      const { doc } = await openDocument();
      doc.addStroke(await strokeOnSlide(doc, 'pen'));
      doc.addStroke(await strokeOnSlide(doc, 'marker', { color: '#FDD835', widthPt: 14, opacity: 0.35, multiply: true }));
      const fixture = await show(doc);
      const root: HTMLElement = fixture.nativeElement;
      expect(byId(root, 'ink-canvas')?.strokes).toEqual([{ color: '#D32F2F', alpha: 1, op: 'source-over', width: expect.any(Number) }]);
      expect(byId(root, 'ink-highlighter-canvas')?.strokes).toEqual([{ color: '#FDD835', alpha: 0.35, op: 'multiply', width: expect.any(Number) }]);
    });

    it('SLD-036 the dimming has a canvas of its own above both ink canvases, with the geometry of the page', async () => {
      const { doc } = await openDocument();
      const fixture = await show(doc);
      const root: HTMLElement = fixture.nativeElement;
      const order = [...root.querySelectorAll<HTMLCanvasElement>('.slide canvas')].map((canvas) => canvas.dataset['testid']);
      expect(order).toEqual(['slide-canvas', 'ink-highlighter-canvas', 'ink-canvas', 'dimming-canvas']);
      const [page, dimming] = [root.querySelector<HTMLCanvasElement>('[data-testid="slide-canvas"]')!, root.querySelector<HTMLCanvasElement>('[data-testid="dimming-canvas"]')!];
      expect([dimming.width, dimming.height, dimming.style.width]).toEqual([page.width, page.height, page.style.width]);
    });

    it('ANN-012 the highlighter canvas is blended with the page by CSS multiply', async () => {
      const { doc } = await openDocument();
      const fixture = await show(doc);
      const canvas = fixture.nativeElement.querySelector('[data-testid="ink-highlighter-canvas"]') as HTMLCanvasElement;
      expect(getComputedStyle(canvas).mixBlendMode).toBe('multiply');
    });

    it('ANN-014 the ink follows add, undo and redo', async () => {
      const { doc } = await openDocument();
      const fixture = await show(doc);
      const root: HTMLElement = fixture.nativeElement;
      expect(byId(root, 'ink-canvas')?.strokes).toEqual([]);
      doc.addStroke(await strokeOnSlide(doc, 'a'));
      await fixture.whenStable();
      expect(byId(root, 'ink-canvas')?.strokes).toHaveLength(1);
      doc.undo();
      await fixture.whenStable();
      expect(byId(root, 'ink-canvas')?.strokes).toHaveLength(1); // not drawn again: cleared and nothing to draw
      doc.redo();
      await fixture.whenStable();
      expect(byId(root, 'ink-canvas')?.strokes).toHaveLength(2);
    });

    it('ANN-012 ink on a page that is not on the slide is not drawn', async () => {
      const { doc } = await openDocument();
      doc.addStroke({ ...(await strokeOnSlide(doc, 'far')), points: [{ x: 5000, y: 5000 }, { x: 5001, y: 5001 }] });
      const fixture = await show(doc);
      expect(byId(fixture.nativeElement, 'ink-canvas')?.strokes).toEqual([]);
    });
  });

  it('SLD-029 a stage wider than the slide asks for the page beside it', async () => {
    const { doc, handle } = await openDocument();
    // systems narrower than the page, and a slide of ratio 0.5 in the 3:4 stage
    const systems = [0, 1, 2].map((i) => ({ x: 200, y: 50 + i * 250, width: 200, height: 150 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    doc.detection.finish(1, 'done', { pageIndex: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    doc.ratioOverride.set({ landscape: 0.5 });
    TestBed.inject(ResourceGovernor).reportFailure();
    const fixture = await show(doc);
    const plan = doc.slides()[0]!;
    expect(plan.width).toBeLessThan(PAGE_WIDTH);
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    expect(parseFloat(canvas.style.width)).toBeCloseTo(STAGE_WIDTH);
    expect(handle.renderRegion.mock.calls.at(-1)![0].region.width).toBeCloseTo(PAGE_WIDTH);
  });

  describe('slide change animation', () => {
    interface FakeAnimation { target: HTMLElement; from: Keyframe; to: Keyframe; duration: number; cancel: Fn; onfinish: (() => void) | null }
    let animations: FakeAnimation[];

    beforeEach(() => {
      animations = [];
      // jsdom has no Web Animations
      HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
        const animation: FakeAnimation = {
          target: this, from: keyframes[0]!, to: keyframes[1]!, duration: Number(options.duration), cancel: vi.fn(), onfinish: null,
        };
        animations.push(animation);
        return animation as unknown as Animation;
      };
    });
    afterEach(() => delete (HTMLElement.prototype as Partial<HTMLElement>).animate);

    /** The slide on screen, and a step of the user as the navigation makes it. */
    async function shown() {
      const { doc } = await openDocument();
      const session = TestBed.inject(SessionStore);
      vi.spyOn(session, 'activeDocument').mockReturnValue(doc);
      const fixture = await show(doc);
      const root = fixture.nativeElement as HTMLElement;
      const leaving = root.querySelector<HTMLCanvasElement>('[data-testid="leaving-canvas"]')!;
      const slide = root.querySelector<HTMLElement>('[data-testid="slide"]')!;
      const step = async (direction: 1 | -1) => {
        TestBed.inject(SlideTurnStore).run(direction, () => doc.goToSlide(doc.currentSlideIndex() + direction));
        await fixture.whenStable();
        await settle();
      };
      return { doc, fixture, leaving, slide, step };
    }

    const angle = (keyframe: Keyframe): string => /rotateY\((.*)\)/.exec(String(keyframe['transform']))![1]!;

    it('NAV-035 a step forward turns the previous slide away, above the new one', async () => {
      const { leaving, step } = await shown();
      context.drawImage.mockClear();
      await step(1);
      expect(animations).toHaveLength(1);
      const [turn] = animations as [FakeAnimation];
      expect([turn.target, angle(turn.from), angle(turn.to), turn.duration]).toEqual([leaving, '0deg', '-90deg', TUNABLES.navigation.turnAnimation.durationMs]);
      expect(leaving.hidden).toBe(false);
      // the copy holds the page, both ink layers and, on top, the dimming (SLD-036)
      const copied = context.drawImage.mock.calls.slice(0, 4).map(([source]) => (source as HTMLElement).dataset['testid']);
      expect(copied).toEqual(['slide-canvas', 'ink-highlighter-canvas', 'ink-canvas', 'dimming-canvas']);
    });

    it('NAV-035 a step back turns the earlier slide in, above the copy of the one left', async () => {
      const { leaving, slide, step } = await shown();
      await step(1);
      animations = [];
      await step(-1);
      expect(animations).toHaveLength(1);
      const [turn] = animations as [FakeAnimation];
      expect([turn.target, angle(turn.from), angle(turn.to)]).toEqual([slide, '-90deg', '0deg']);
      expect([turn.from['zIndex'], turn.to['zIndex']]).toEqual([1, 1]);
      expect(leaving.hidden).toBe(false);
    });

    it('NAV-035 sideways, the new slide pushes the previous one out: forward from the right, back from the left', async () => {
      const { leaving, slide, step } = await shown();
      await TestBed.inject(SettingsRegistry).entries().find((entry) => entry.definition.id === 'turnAnimation')!.set('push');
      const moves = () => animations.map(({ target, from, to }) => [target, from['transform'], to['transform']]);
      await step(1);
      expect(moves()).toEqual([
        [leaving, 'translateX(0px)', `translateX(-${STAGE_WIDTH}px)`],
        [slide, `translateX(${STAGE_WIDTH}px)`, 'translateX(0px)'],
      ]);
      const forward = [...animations];
      animations = [];
      await step(-1);
      forward.forEach((animation) => expect(animation.cancel).toHaveBeenCalled());
      expect(moves()).toEqual([
        [leaving, 'translateX(0px)', `translateX(${STAGE_WIDTH}px)`],
        [slide, `translateX(-${STAGE_WIDTH}px)`, 'translateX(0px)'],
      ]);
    });

    it('NAV-035 the copy is released when the animation ends', async () => {
      const { leaving, step } = await shown();
      await step(1);
      animations[0]!.onfinish!();
      expect(leaving.hidden).toBe(true);
      expect([leaving.width, leaving.height]).toEqual([0, 0]);
    });

    it('NAV-035 a further step ends the running animation and is animated itself; closing the view ends it too', async () => {
      const { fixture, step } = await shown();
      await step(1);
      await step(1);
      expect(animations).toHaveLength(2);
      expect(animations[0]!.cancel).toHaveBeenCalled();
      fixture.destroy();
      expect(animations[1]!.cancel).toHaveBeenCalled();
    });

    it('NAV-035 the first slide and a change that is no step are shown without animation', async () => {
      const { doc, fixture } = await shown();
      doc.goToSlide(1); // as after a recomputation of the slides
      await fixture.whenStable();
      await settle();
      expect(animations).toEqual([]);
    });
  });
});
