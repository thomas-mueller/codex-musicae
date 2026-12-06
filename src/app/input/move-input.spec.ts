import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideTestPorts } from '../../testing/provide-test-ports';
import type { Point, Rect } from '../core';
import { synComposition } from '../core/fixtures/annotation.cases';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { TextEditStore } from '../state/text-edit.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { InkInput } from './ink-input';
import { MoveInput } from './move-input';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
const STAGE: Rect = { x: 0, y: 0, width: 800, height: 600 };

async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  await settle();
  const doc = session.activeDocument() as DocumentStore;
  doc.detection.reset(2);
  const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
  for (const pageIndex of [0, 1]) {
    doc.detection.finish(pageIndex, 'done', { pageIndex, width: 600, height: 800, systems });
  }
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setTool('stamp');
  const nav = TestBed.inject(SlideNavStore);
  nav.stage.set({ width: STAGE.width, height: STAGE.height });
  const ink = TestBed.inject(InkInput);
  const hidden = vi.fn();
  ink.attach({ composition: () => synComposition, live: { begin: () => undefined, add: () => undefined, clear: () => undefined }, hideStrokes: hidden });
  const surface = { drag: vi.fn(), drop: vi.fn() };
  const mover = TestBed.inject(MoveInput);
  mover.attach(surface);
  const clientOf = (p: Point): Point => {
    const scale = nav.displayScale();
    return { x: STAGE.width / 2 + (p.x - synComposition.width / 2) * scale, y: STAGE.height / 2 + (p.y - synComposition.height / 2) * scale };
  };
  const pageHeight = doc.pageInfos()[0]!.box.view[3];
  const stamp = { id: 's', pageIndex: 0, at: { x: 50, y: pageHeight - 20 }, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0 } as const;
  doc.loadSavedStamps([stamp]);
  const events: string[] = [];
  doc.changes.subscribe((e) => events.push(e.type));
  return { doc, ui, ink, mover, surface, hidden, clientOf, stamp, events };
}

describe('MoveInput', () => {
  it('ANN-052 a press on a stamp and a drag moves it as one undo step, between stroke start and end', async () => {
    const { doc, mover, surface, clientOf, stamp, events } = await setup();
    expect(mover.press(clientOf({ x: 50, y: 20 }), STAGE)).toBe(true);
    expect(events).toEqual([]);
    mover.start();
    mover.drag(clientOf({ x: 70, y: 30 }));
    expect(surface.drag).toHaveBeenCalled();
    mover.release(clientOf({ x: 70, y: 30 }));
    expect(events).toEqual(['strokeStart', 'change', 'strokeEnd']);
    expect(surface.drop).toHaveBeenCalledTimes(1);
    const [moved] = doc.stamps();
    expect(doc.stamps()).toHaveLength(1);
    expect(moved!.id).not.toBe('s');
    expect(moved!.at.x).toBeCloseTo(stamp.at.x + 20, 6);
    expect(moved!.at.y).toBeCloseTo(stamp.at.y - 10, 6);
    doc.undo();
    expect(doc.stamps()).toEqual([stamp]);
  });

  it('ANN-052 a press that is not dragged, a cancelled drag and a press on nothing change nothing', async () => {
    const { doc, mover, clientOf, stamp, events, surface } = await setup();
    mover.press(clientOf({ x: 50, y: 20 }), STAGE);
    mover.release(clientOf({ x: 50, y: 20 }));
    expect(events).toEqual([]);
    mover.press(clientOf({ x: 50, y: 20 }), STAGE);
    mover.start();
    mover.drag(clientOf({ x: 70, y: 30 }));
    mover.cancel();
    expect(surface.drop).toHaveBeenCalledTimes(1);
    expect(mover.press(clientOf({ x: 80, y: 80 }), STAGE)).toBe(false);
    expect(doc.stamps()).toEqual([stamp]);
    expect(doc.canUndo()).toBe(false);
  });

  it('ANN-052 while a text is typed nothing can be dragged', async () => {
    const { doc, mover, clientOf } = await setup();
    TestBed.inject(TextEditStore).open(doc, { pageIndex: 0, dx: 0, dy: 0 }, { before: null, pageIndex: 0, at: { x: 1, y: 1 }, sizePt: 14, color: '#000000', rotate: 0, value: '' });
    expect(mover.press(clientOf({ x: 50, y: 20 }), STAGE)).toBe(false);
  });

  it('ANN-045 one swipe of the eraser removes a stroke, a text and a stamp as one step', async () => {
    const { doc, ui, ink, clientOf, stamp, hidden } = await setup();
    const pageHeight = doc.pageInfos()[0]!.box.view[3];
    const text = { id: 't', pageIndex: 0, at: { x: 45, y: pageHeight - 15 }, text: 'mf', sizePt: 14, color: '#000000', rotate: 0 as const };
    const stroke = { id: 'k', pageIndex: 0, points: [{ x: 50, y: pageHeight - 20 }], color: '#000000', widthPt: 1, opacity: 1, multiply: false };
    doc.loadSavedTexts([text]);
    doc.loadSavedStrokes([stroke]);
    ui.setTool('eraser');
    ink.begin(clientOf({ x: 50, y: 20 }), STAGE);
    expect(hidden).toHaveBeenLastCalledWith(new Set(['k', 't', 's']));
    ink.end();
    expect([doc.strokes(), doc.texts(), doc.stamps()]).toEqual([[], [], []]);
    doc.undo();
    expect([doc.strokes(), doc.texts(), doc.stamps()]).toEqual([[stroke], [text], [stamp]]);
    expect(doc.canUndo()).toBe(false);
  });

  it('ANN-052 the mover drags a stroke; with the stamp tool a stroke is not taken', async () => {
    const { doc, ui, mover, clientOf } = await setup();
    const pageHeight = doc.pageInfos()[0]!.box.view[3];
    const stroke = { id: 'k', pageIndex: 0, points: [{ x: 80, y: pageHeight - 70 }], color: '#000000', widthPt: 1, opacity: 1, multiply: false };
    doc.loadSavedStrokes([stroke]);
    expect(mover.press(clientOf({ x: 80, y: 70 }), STAGE)).toBe(false);
    ui.setTool('mover');
    expect(mover.press(clientOf({ x: 80, y: 70 }), STAGE)).toBe(true);
    mover.start();
    mover.release(clientOf({ x: 90, y: 75 }));
    expect(doc.strokes()).toHaveLength(1);
    expect(doc.strokes()[0]!.points[0]).toEqual({ x: expect.closeTo(90, 6), y: expect.closeTo(pageHeight - 75, 6) });
    doc.undo();
    expect(doc.strokes()).toEqual([stroke]);
  });

  it('ANN-054 with the stamp tool a press where the stamp would overlap one takes that one, also beside it', async () => {
    const { mover, clientOf } = await setup();
    const settings = TestBed.inject(ToolSettingsStore);
    await settings.ready;
    await settings.setStampSize(40);
    const beside = clientOf({ x: 62, y: 20 }); // 12 pt beside the middle: past the hit radius, within the two boxes
    expect(mover.overlapsStamp(beside, STAGE)).toBe(true);
    expect(mover.press(beside, STAGE)).toBe(true);
    expect(mover.overlapsStamp(clientOf({ x: 80, y: 70 }), STAGE)).toBe(false);
  });

  it('ANN-052 a text is dragged with the text tool as a stamp is', async () => {
    const { doc, ui, mover, clientOf } = await setup();
    const pageHeight = doc.pageInfos()[0]!.box.view[3];
    const text = { id: 't', pageIndex: 0, at: { x: 75, y: pageHeight - 65 }, text: 'mf', sizePt: 14, color: '#000000', rotate: 0 as const };
    doc.loadSavedTexts([text]);
    ui.setTool('text');
    expect(mover.press(clientOf({ x: 80, y: 70 }), STAGE)).toBe(true);
    mover.start();
    mover.release(clientOf({ x: 90, y: 75 }));
    expect(doc.texts()).toHaveLength(1);
    expect(doc.texts()[0]!.at).toEqual({ x: expect.closeTo(85, 6), y: expect.closeTo(pageHeight - 70, 6) });
    expect(doc.texts()[0]!.id).not.toBe('t');
  });
});
