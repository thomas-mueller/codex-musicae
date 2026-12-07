import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { displayToUser } from '../../core';
import type { InkStroke, Movable, StampNote, TextNote } from '../../core';
import { DrawSurfaces } from '../../input/draw-surface';
import { PDF_RENDERER } from '../../ports/pdf-renderer';
import { DocumentStore } from '../../state/document.store';
import { SlideNavStore } from '../../state/slide-nav.store';
import { fakeRenderer } from '../../state/testing/fake-renderer';
import { TextEditStore } from '../../state/text-edit.store';
import { UiStore } from '../../state/ui.store';
import { SlideView } from './slide-view';

const PAGE = { width: 600, height: 800 };
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

/** What each canvas has been told to draw, by its test id; every other member of a context does nothing. */
const drawn = new Map<string, string[]>();
const stage = { width: 300, height: 400 };
let surface: { drag(item: Movable, delta: { x: number; y: number }): void; drop(): void };
let resized: () => void;

function context(canvas: HTMLCanvasElement): unknown {
  const calls = (): string[] => {
    const id = canvas.getAttribute('data-testid') ?? '';
    return drawn.get(id) ?? drawn.set(id, []).get(id)!;
  };
  return new Proxy({ measureText: () => ({ width: 10 }) } as Record<string, unknown>, {
    get: (target, key: string) =>
      key in target ? target[key] : (...args: unknown[]) => void calls().push(key === 'fillText' ? `text:${String(args[0])}` : key),
    set: () => true,
  });
}

async function setup() {
  drawn.clear();
  stage.width = 300;
  stage.height = 400;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => stage.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => stage.height);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return context(this) as never;
  });
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe(): void { /* the spec calls back itself */ }
    disconnect(): void { /* nothing to end */ }
  });
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), ...provideTestPorts()] });
  vi.spyOn(TestBed.inject(DrawSurfaces), 'attach').mockImplementation((attached) => {
    surface = attached;
    return () => undefined;
  });
  const doc = new DocumentStore('t1', TestBed.inject(PDF_RENDERER) as ReturnType<typeof fakeRenderer>);
  await doc.load(new Uint8Array([1]));
  doc.detection.reset(1);
  const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
  doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems });
  const box = doc.pageInfos()[0]!.box;
  const at = displayToUser({ x: 100, y: 100 }, box);
  const text: TextNote = { id: 't', pageIndex: 0, at, text: 'dolce', sizePt: 14, color: '#000000', rotate: 0 };
  const stamp: StampNote = { id: 's', pageIndex: 0, at, symbol: 'dc', sizePt: 20, color: '#000000', rotate: 0 };
  const stroke: InkStroke = { id: 'k', pageIndex: 0, points: [at, { x: at.x + 5, y: at.y }], color: '#000000', widthPt: 1, opacity: 1, multiply: false };
  doc.loadSavedStrokes([stroke]);
  doc.loadSavedTexts([text]);
  doc.loadSavedStamps([stamp]);
  const ui = TestBed.inject(UiStore);
  ui.setMode('annotation'); // the app opens in organization mode
  ui.hasDocument.set(true);
  const fixture = TestBed.createComponent(SlideView);
  fixture.componentRef.setInput('document', doc);
  const whenDrawn = async (): Promise<void> => {
    await fixture.whenStable();
    await settle();
  };
  await whenDrawn();
  const root = fixture.nativeElement as HTMLElement;
  const texts = (id: string): string[] => (drawn.get(id) ?? []).filter((call) => call.startsWith('text:'));
  return { doc, ui, fixture, root, text, stamp, stroke, texts, whenDrawn };
}

describe('SlideView, annotations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('SAV-018 ANN-012 draws the texts and stamps of the slide on the pen layer', async () => {
    const { texts } = await setup();
    expect(texts('ink-canvas')).toEqual(expect.arrayContaining(['text:dolce', 'text:D.C.']));
  });

  it('ANN-052 a drag shows the one being moved on the live layer and leaves its place empty until the drop', async () => {
    const { text, stamp, stroke, texts } = await setup();
    const cases: readonly [Movable, string, string][] = [
      [{ kind: 'text', note: text }, 'text:dolce', 'text:dolce'],
      [{ kind: 'stamp', note: stamp }, 'text:D.C.', 'text:D.C.'],
      [{ kind: 'stroke', note: stroke }, 'stroke', 'stroke'],
    ];
    for (const [item, onLive, onLayer] of cases) {
      drawn.clear();
      surface.drag(item, { x: 5, y: 5 });
      expect(drawn.get('live-canvas')).toContain(onLive);
      expect(drawn.get('ink-canvas') ?? []).not.toContain(onLayer);
      drawn.clear();
      surface.drop();
      expect(drawn.get('live-canvas')).toContain('clearRect');
      expect(item.kind === 'stroke' ? drawn.get('ink-canvas') : texts('ink-canvas')).toContain(onLayer);
    }
  });

  it('ANN-040 ANN-042 has the input only with the text tool, and does not draw the text that it is changing', async () => {
    const { ui, doc, root, text, texts, whenDrawn } = await setup();
    expect(root.querySelector('app-text-editor')).toBeNull();
    ui.setTool('text');
    await whenDrawn();
    expect(root.querySelector('app-text-editor')).not.toBeNull();
    drawn.clear();
    TestBed.inject(TextEditStore).open(doc, { pageIndex: 0, dx: 0, dy: 0 }, { ...text, before: text, value: text.text });
    await whenDrawn();
    expect(texts('ink-canvas')).not.toContain('text:dolce');
    expect(texts('ink-canvas')).toContain('text:D.C.');
  });

  it('ANN-040 ANN-041 while a text is typed a lower stage is not laid out anew; another width confirms the text', async () => {
    const { ui, doc, whenDrawn } = await setup();
    ui.setTool('text');
    await whenDrawn();
    const edit = TestBed.inject(TextEditStore);
    const nav = TestBed.inject(SlideNavStore);
    edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, { before: null, pageIndex: 0, at: { x: 1, y: 1 }, sizePt: 14, color: '#000000', rotate: 0, value: 'p' });
    stage.height = 200; // an on-screen keyboard
    resized();
    expect(nav.stage()).toEqual({ width: 300, height: 400 });
    expect(edit.editing()).toBe(true);
    stage.width = 400; // the device was turned
    resized();
    expect(edit.editing()).toBe(false);
    expect(nav.stage()).toEqual({ width: 400, height: 200 });
    expect(doc.texts().map((t) => t.text)).toContain('p');
  });
});
