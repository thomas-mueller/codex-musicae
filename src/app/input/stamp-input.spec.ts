import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import type { Point, Rect } from '../core';
import { synComposition } from '../core/fixtures/annotation.cases';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { InkInput } from './ink-input';
import { StampInput } from './stamp-input';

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
  TestBed.inject(InkInput).attach({ composition: () => synComposition, live: { begin: () => undefined, add: () => undefined, clear: () => undefined }, hideStrokes: () => undefined });
  const settings = TestBed.inject(ToolSettingsStore);
  await settings.ready;
  const stamp = TestBed.inject(StampInput);
  const tap = (p: Point): void => {
    const scale = nav.displayScale();
    stamp.tap({ x: STAGE.width / 2 + (p.x - synComposition.width / 2) * scale, y: STAGE.height / 2 + (p.y - synComposition.height / 2) * scale }, STAGE);
  };
  return { doc, settings, tap };
}

describe('StampInput', () => {
  it('ANN-056 ANN-032 ANN-033 every tap places the selected stamp in the pen color and the stamp size, one undo step each', async () => {
    const { doc, settings, tap } = await setup();
    await settings.setStamp('mf');
    await settings.setStampSize(30);
    tap({ x: 50, y: 20 });
    tap({ x: 50, y: 130 }); // clear of the first (ANN-054)
    expect(doc.stamps()).toHaveLength(2);
    expect(doc.stamps()[0]).toMatchObject({ symbol: 'mf', sizePt: 30, color: settings.setting('pen').color, pageIndex: 0 });
    expect(doc.stamps()[0]!.at.x).toBeCloseTo(50, 6);
    doc.undo();
    expect(doc.stamps()).toHaveLength(1);
  });

  it('ANN-047 a stamp counts as used when it is placed, not when it is picked', async () => {
    const { settings, tap } = await setup();
    const before = settings.recentStamps();
    await settings.setStamp('coda');
    expect(settings.recentStamps()).toEqual(before);
    tap({ x: 50, y: 20 });
    expect(settings.recentStamps()).toEqual(['coda', ...before.slice(0, -1)]);
  });

  it('ANN-010 a tap on canvas grey places nothing', async () => {
    const { doc, tap } = await setup();
    tap({ x: 150, y: 20 });
    expect(doc.stamps()).toEqual([]);
  });

  it('ANN-054 where the stamp would overlap one, a tap places nothing', async () => {
    const { doc, settings, tap } = await setup();
    await settings.setStampSize(30);
    tap({ x: 50, y: 20 });
    tap({ x: 60, y: 30 });
    expect(doc.stamps()).toHaveLength(1);
  });
});
