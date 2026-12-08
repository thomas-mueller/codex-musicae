import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { displayToUser } from '../../core';
import type { InkStroke, StampNote, TextNote } from '../../core';
import { PDF_RENDERER } from '../../ports/pdf-renderer';
import { DocumentStore } from '../../state/document.store';
import { fakeRenderer } from '../../state/testing/fake-renderer';
import { SlideView } from './slide-view';

const PAGE = { width: 600, height: 800 };
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

/** What each canvas has been told to draw, by its test id; every other member of a context does nothing. */
const drawn = new Map<string, string[]>();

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
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return context(this) as never;
  });
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), ...provideTestPorts()] });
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
  const fixture = TestBed.createComponent(SlideView);
  fixture.componentRef.setInput('document', doc);
  await fixture.whenStable();
  await settle();
  return { texts: (id: string): string[] => (drawn.get(id) ?? []).filter((call) => call.startsWith('text:')) };
}

describe('SlideView, annotations', () => {
  afterEach(() => vi.restoreAllMocks());

  it('SAV-018 ANN-012 draws the texts and stamps of the slide on the pen layer', async () => {
    const { texts } = await setup();
    expect(texts('ink-canvas')).toEqual(expect.arrayContaining(['text:dolce', 'text:D.C.']));
  });
});
