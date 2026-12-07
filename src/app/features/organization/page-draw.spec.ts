import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import type { Point, Rect } from '../../core';
import { DrawSurfaces } from '../../input/draw-surface';
import { InkInput } from '../../input/ink-input';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { PageDraw } from './page-draw';

const SIZE = { width: 600, height: 800 };
const SCALE = 0.5;
/** Two pages below each other with a gap of 20 px; the view shows 300x400 px of them, 100 px down, its corner at (10, 20). */
const PAGES: readonly Rect[] = [{ x: 0, y: 0, width: 300, height: 400 }, { x: 0, y: 420, width: 300, height: 400 }];
const STAGE: Rect = { x: 0, y: 0, width: 400, height: 500 };
/** The client position of a point of the scroll content. */
const clientOf = (p: Point): Point => ({ x: p.x + 10, y: p.y - 100 + 20 });

describe('PageDraw', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      new Proxy({}, { get: () => () => undefined, set: () => true }) as never,
    );
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  });
  afterEach(() => vi.restoreAllMocks());

  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    const fixture = TestBed.createComponent(PageDraw);
    const scroller = (fixture.nativeElement as HTMLElement).ownerDocument.createElement('div');
    Object.defineProperties(scroller, { clientWidth: { value: 300 }, clientHeight: { value: 400 } });
    scroller.scrollTop = 100;
    scroller.getBoundingClientRect = () => ({ left: 10, top: 20 }) as DOMRect;
    fixture.componentRef.setInput('document', doc);
    fixture.componentRef.setInput('scroller', scroller);
    fixture.componentRef.setInput('pages', PAGES);
    fixture.componentRef.setInput('pageSizes', [SIZE, SIZE]);
    fixture.componentRef.setInput('scale', SCALE);
    await fixture.whenStable();
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setTool('pen');
    return { doc, surfaces: TestBed.inject(DrawSurfaces) };
  }

  it('ANN-062 the page under the pointer is drawn on, in its own units, through scrolling and zoom', async () => {
    const { surfaces } = await mount();
    const place = surfaces.at(clientOf({ x: 50, y: 430 }), STAGE)!;
    expect(place.composition.contents.map((content) => content.pageIndex)).toEqual([1]);
    expect(place.pxPerUnit).toBe(SCALE);
    expect(place.toUnits(clientOf({ x: 50, y: 430 }))).toEqual({ x: 100, y: 20 });
  });

  it('ANN-062 between the pages and outside the view there is nothing to draw on', async () => {
    const { surfaces } = await mount();
    expect(surfaces.at(clientOf({ x: 50, y: 410 }), STAGE)).toBeNull(); // the gap
    expect(surfaces.at(clientOf({ x: 50, y: 50 }), STAGE)).toBeNull(); // scrolled out above
    expect(surfaces.at(clientOf({ x: 320, y: 200 }), STAGE)).toBeNull(); // beside the view
  });

  it('ANN-062 ANN-009 a stroke belongs to the page it starts on, also where it leaves that page', async () => {
    const { doc } = await mount();
    const ink = TestBed.inject(InkInput);
    expect(ink.begin(clientOf({ x: 50, y: 390 }), STAGE)).toBe(true);
    ink.move([clientOf({ x: 60, y: 450 })]);
    ink.end();
    const [stroke] = doc.strokes();
    const height = doc.pageInfos()[0]!.box.view[3];
    expect(stroke?.pageIndex).toBe(0);
    expect(stroke?.points[0]).toEqual({ x: 100, y: height - 780 });
    expect(stroke?.points.at(-1)).toEqual({ x: 120, y: height - 900 });
  });
});
