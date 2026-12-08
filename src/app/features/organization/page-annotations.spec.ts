import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { DocumentStore } from '../../state/document.store';
import { fakeRenderer } from '../../state/testing/fake-renderer';
import { PageAnnotations } from './page-annotations';

const SIZE = { width: 600, height: 800 };
const ALL = { x: 0, y: 0, width: 600, height: 800 };

/** Counts what is drawn; every other member of a context does nothing. */
function recorder() {
  const calls = { stroke: 0, fill: 0, fillText: 0 };
  const context = new Proxy(
    {
      stroke: () => calls.stroke++,
      fill: () => calls.fill++,
      fillText: () => calls.fillText++,
      measureText: () => ({ width: 10 }),
    } as Record<string, unknown>,
    { get: (target, key: string) => (key in target ? target[key] : () => undefined), set: () => true },
  );
  return { calls, context };
}

async function setup(kind: 'pen' | 'highlighter') {
  const drawn = recorder();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(drawn.context as never);
  TestBed.configureTestingModule({ providers: [provideTestPorts()] });
  const doc = new DocumentStore('t1', fakeRenderer());
  await doc.load(new Uint8Array([1]));
  const height = doc.pageInfos()[0]!.box.view[3];
  const fixture = TestBed.createComponent(PageAnnotations);
  const set = (name: string, value: unknown): void => fixture.componentRef.setInput(name, value);
  set('kind', kind);
  set('document', doc);
  set('pageIndex', 0);
  set('pageSize', SIZE);
  set('settledScale', 1);
  set('liveScale', 1);
  set('visibleRect', ALL);
  const show = async (): Promise<HTMLCanvasElement[]> => {
    await fixture.whenStable();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('canvas')];
  };
  const pen = { id: 'k', pageIndex: 0, points: [{ x: 10, y: height - 10 }], color: '#000000', widthPt: 1, opacity: 1, multiply: false };
  const marker = { ...pen, id: 'h', opacity: 0.45, multiply: true };
  const text = { id: 't', pageIndex: 0, at: { x: 20, y: height - 20 }, text: 'mf', sizePt: 14, color: '#000000', rotate: 0 as const };
  const stamp = { id: 's', pageIndex: 0, at: { x: 50, y: height - 50 }, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0 as const };
  return { doc, fixture, set, show, drawn: drawn.calls, pen, marker, text, stamp };
}

describe('PageAnnotations', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ANN-062 what the eraser or a drag has taken is left out until it is shown again', async () => {
    const { doc, set, show, drawn, pen } = await setup('pen');
    doc.loadSavedStrokes([pen, { ...pen, id: 'l' }]);
    await show();
    const before = drawn.stroke + drawn.fill;
    set('hidden', new Set(['k']));
    await show();
    const one = drawn.stroke + drawn.fill - before;
    set('hidden', new Set());
    await show();
    expect(one).toBeGreaterThan(0);
    expect(drawn.stroke + drawn.fill - before - one).toBe(2 * one);
  });

  it('ANN-062 a page without annotations has no canvas', async () => {
    const { show } = await setup('pen');
    expect(await show()).toEqual([]);
  });

  it('ANN-062 the pen layer draws pen strokes, texts and stamps, the highlighter layer the highlighter only', async () => {
    for (const kind of ['pen', 'highlighter'] as const) {
      TestBed.resetTestingModule();
      vi.restoreAllMocks();
      const { doc, show, drawn, pen, marker, text, stamp } = await setup(kind);
      doc.loadSavedStrokes([pen, marker]);
      doc.loadSavedTexts([text]);
      doc.loadSavedStamps([stamp]);
      const canvases = await show();
      expect(canvases.length).toBeGreaterThan(0);
      // one stroke per tile; texts and stamps on the pen layer only
      expect(drawn.stroke).toBe(canvases.length);
      expect([drawn.fillText, drawn.fill]).toEqual(kind === 'pen' ? [canvases.length, canvases.length] : [0, 0]);
    }
  });

  it('ANN-062 NFR-007 follows a change, is scaled while zooming without a redraw, and is released with the page', async () => {
    const { doc, set, show, drawn, pen, fixture } = await setup('pen');
    doc.addStroke(pen);
    const [first] = await show();
    expect(parseFloat(first!.style.width)).toBeLessThanOrEqual(TUNABLES.resources.tileSizePx);
    const width = parseFloat(first!.style.width);
    const strokes = drawn.stroke;
    set('liveScale', 2);
    set('visibleRect', { x: 0, y: 0, width: 1200, height: 1600 });
    const zoomed = await show();
    expect(parseFloat(zoomed[0]!.style.width)).toBeCloseTo(width * 2, 6);
    expect(drawn.stroke).toBe(strokes);
    doc.undo();
    expect(await show()).toEqual([]);
    doc.redo();
    expect((await show()).length).toBeGreaterThan(0);
    const canvas = (await show())[0]!;
    fixture.destroy();
    expect([canvas.width, canvas.isConnected]).toEqual([0, false]);
  });

  it('ANN-062 once a zoom has settled the ink is drawn anew, with the pixels of that size', async () => {
    const { doc, set, show, drawn, pen } = await setup('pen');
    doc.addStroke(pen);
    set('visibleRect', { x: 0, y: 0, width: 300, height: 400 });
    const [first] = await show();
    const [strokes, pixels] = [drawn.stroke, first!.width];
    set('liveScale', 2);
    set('settledScale', 2);
    const sharp = await show();
    expect(drawn.stroke).toBeGreaterThan(strokes);
    expect(sharp[0]!.width).toBeGreaterThan(pixels);
  });
});
