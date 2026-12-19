import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { DocumentStore } from '../../state/document.store';
import { Scheduler } from '../../state/scheduler';
import { fakeRenderer } from '../../state/testing/fake-renderer';
import { PageTiles } from './page-tiles';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
const SIZE = { width: 600, height: 800 };
/** How long a cancelled render takes to end. */
const STOP_MS = 40;

describe('PageTiles', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    TestBed.configureTestingModule({ providers: [provideTestPorts()] });
  });
  afterEach(() => vi.restoreAllMocks());

  it('FIL-005 tiles of the previous document are replaced when another tab is selected', async () => {
    const renderer = fakeRenderer();
    const first = new DocumentStore('t1', renderer);
    const second = new DocumentStore('t2', renderer);
    await first.load(new Uint8Array([1]));
    await second.load(new Uint8Array([1]));
    const fixture = TestBed.createComponent(PageTiles);
    const rect = { x: 0, y: 0, width: SIZE.width, height: SIZE.height };
    fixture.componentRef.setInput('document', first);
    fixture.componentRef.setInput('pageIndex', 0);
    fixture.componentRef.setInput('pageSize', SIZE);
    fixture.componentRef.setInput('settledScale', 1);
    fixture.componentRef.setInput('liveScale', 1);
    fixture.componentRef.setInput('visibleRect', rect);
    fixture.componentRef.setInput('viewportRect', rect);
    await fixture.whenStable();
    await settle();
    expect(renderer.handles[0]?.renderRegion).toHaveBeenCalled();
    expect(renderer.handles[1]?.renderRegion).not.toHaveBeenCalled();

    fixture.componentRef.setInput('document', second);
    await fixture.whenStable();
    await settle();
    // same page, scale and rectangles: only the document differs, and its content must be rendered
    expect(renderer.handles[1]?.renderRegion).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('canvas')).toHaveLength(renderer.handles[1]?.renderRegion.mock.calls.length ?? -1);
  });

  it('ORG-002 a margin page above the viewport starts its lower tile first, one below it its upper tile first', async () => {
    const tall = { width: 600, height: TUNABLES.resources.tileSizePx * 2.5 };
    const starts = async (tab: string, viewport: { y: number }): Promise<number[]> => {
      const renderer = fakeRenderer();
      const doc = new DocumentStore(tab, renderer); // a tab of its own: the bitmap cache is keyed by it
      await doc.load(new Uint8Array([1]));
      const fixture = TestBed.createComponent(PageTiles);
      fixture.componentRef.setInput('document', doc);
      fixture.componentRef.setInput('pageIndex', 0);
      fixture.componentRef.setInput('pageSize', tall);
      fixture.componentRef.setInput('settledScale', 1);
      fixture.componentRef.setInput('liveScale', 1);
      fixture.componentRef.setInput('visibleRect', { x: 0, y: 0, width: tall.width, height: tall.height });
      fixture.componentRef.setInput('viewportRect', { x: 0, width: tall.width, height: 400, ...viewport });
      await fixture.whenStable();
      await settle();
      return renderer.handles[0]!.renderRegion.mock.calls.map(([request]) => request.region.y);
    };
    const below = await starts('above', { y: -1000 }); // the viewport lies above the page
    const above = await starts('below', { y: tall.height + 600 }); // the viewport lies below the page
    expect(below).toEqual([...below].sort((a, b) => a - b));
    expect(above).toEqual([...above].sort((a, b) => b - a));
    expect(above).toHaveLength(3);
  });

  // V2-M14: the cancelled tile of the first scale stayed, done and undrawn.
  it('NFR-022 zooming back to a scale whose tiles were cancelled renders them', async () => {
    const renderer = fakeRenderer();
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    const handle = renderer.handles[0]!;
    const good = handle.renderRegion.getMockImplementation()!;
    // Renders that end only when they are cancelled, and a moment after that, as slow ones from the source scan.
    handle.renderRegion.mockImplementation((_req, signal) =>
      new Promise((resolve) => signal.addEventListener('abort', () => setTimeout(() => resolve({ ok: false, error: 'cancelled' }), STOP_MS))),
    );
    const scheduler = TestBed.inject(Scheduler);
    const fixture = TestBed.createComponent(PageTiles);
    fixture.componentRef.setInput('document', doc);
    fixture.componentRef.setInput('pageIndex', 0);
    fixture.componentRef.setInput('pageSize', SIZE);
    // What the viewer does when a zoom has settled: the view key first, then the scale.
    const zoomTo = async (scale: number): Promise<void> => {
      const rect = { x: 0, y: 0, width: SIZE.width * scale, height: SIZE.height * scale };
      scheduler.setViewKey(`t1|org|${scale}`);
      fixture.componentRef.setInput('settledScale', scale);
      fixture.componentRef.setInput('liveScale', scale);
      fixture.componentRef.setInput('visibleRect', rect);
      fixture.componentRef.setInput('viewportRect', rect);
      await fixture.whenStable();
      await settle();
    };
    await zoomTo(1);
    await zoomTo(2);
    await new Promise((resolve) => setTimeout(resolve, 2 * STOP_MS)); // the render of the first scale has ended
    handle.renderRegion.mockImplementation(good);
    await zoomTo(1);
    await new Promise((resolve) => setTimeout(resolve, 2 * STOP_MS)); // until the cancelled renders have ended
    const canvases: HTMLCanvasElement[] = Array.from(fixture.nativeElement.querySelectorAll('canvas'));
    expect(canvases.map((c) => c.style.visibility)).toEqual(['visible']);
  });

  async function mount() {
    const renderer = fakeRenderer();
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    const fixture = TestBed.createComponent(PageTiles);
    fixture.componentRef.setInput('document', doc);
    fixture.componentRef.setInput('pageIndex', 0);
    fixture.componentRef.setInput('pageSize', SIZE);
    const scheduler = TestBed.inject(Scheduler);
    const zoomTo = async (scale: number): Promise<void> => {
      const rect = { x: 0, y: 0, width: SIZE.width * scale, height: SIZE.height * scale };
      scheduler.setViewKey(`t1|org|${scale}`);
      fixture.componentRef.setInput('settledScale', scale);
      fixture.componentRef.setInput('liveScale', scale);
      fixture.componentRef.setInput('visibleRect', rect);
      fixture.componentRef.setInput('viewportRect', rect);
      await fixture.whenStable();
      await settle();
    };
    const canvases = (): HTMLCanvasElement[] => Array.from(fixture.nativeElement.querySelectorAll('canvas'));
    return { handle: renderer.handles[0]!, scheduler, zoomTo, canvases };
  }

  it('NFR-022 a tile cancelled by a view change is not asked for again, and the tiles of the earlier level stay', async () => {
    const { handle, scheduler, zoomTo, canvases } = await mount();
    await zoomTo(1);
    const earlier = canvases();
    handle.renderRegion.mockImplementation((_req, signal) =>
      new Promise((resolve) => signal.addEventListener('abort', () => resolve({ ok: false, error: 'cancelled' }))),
    );
    await zoomTo(2);
    handle.renderRegion.mockClear();
    scheduler.setViewKey('t1|org|3'); // the view has moved on; the tiles do not know the new scale yet
    await settle();
    expect(handle.renderRegion).not.toHaveBeenCalled();
    expect(canvases()).toEqual(expect.arrayContaining(earlier));
    expect(earlier.map((c) => c.style.visibility)).toEqual(earlier.map(() => 'visible'));
  });

  it('NFR-022 the retries of a failed tile start again at a new scale', async () => {
    const { handle, zoomTo } = await mount();
    handle.renderRegion.mockImplementation(() => Promise.resolve({ ok: false, error: 'unknown' } as const));
    const attempts = async (scale: number): Promise<number> => {
      handle.renderRegion.mockClear();
      await zoomTo(scale);
      await settle();
      return handle.renderRegion.mock.calls.filter(([request]) => request.region.x === 0 && request.region.y === 0).length;
    };
    expect(await attempts(1)).toBe(1 + TUNABLES.rendering.tileRetryMax);
    await attempts(0.5);
    expect(await attempts(1)).toBe(1 + TUNABLES.rendering.tileRetryMax);
  });

  it('NFR-008 a tile whose render failed is rendered again, not left blank', async () => {
    const renderer = fakeRenderer();
    const doc = new DocumentStore('t1', renderer);
    await doc.load(new Uint8Array([1]));
    const handle = renderer.handles[0]!;
    const good = handle.renderRegion.getMockImplementation()!;
    handle.renderRegion.mockImplementationOnce(() => Promise.resolve({ ok: false, error: 'unknown' } as const));
    handle.renderRegion.mockImplementation(good);
    const fixture = TestBed.createComponent(PageTiles);
    const rect = { x: 0, y: 0, width: SIZE.width, height: SIZE.height };
    fixture.componentRef.setInput('document', doc);
    fixture.componentRef.setInput('pageIndex', 0);
    fixture.componentRef.setInput('pageSize', SIZE);
    fixture.componentRef.setInput('settledScale', 1);
    fixture.componentRef.setInput('liveScale', 1);
    fixture.componentRef.setInput('visibleRect', rect);
    fixture.componentRef.setInput('viewportRect', rect);
    await fixture.whenStable();
    await settle();
    await settle();
    const canvases: HTMLCanvasElement[] = Array.from(fixture.nativeElement.querySelectorAll('canvas'));
    expect(handle.renderRegion.mock.calls.length).toBeGreaterThan(canvases.length); // the failed call plus one call per tile
    expect(canvases.length).toBeGreaterThan(0);
    expect(canvases.every((c) => c.style.visibility === 'visible')).toBe(true);
  });
});
