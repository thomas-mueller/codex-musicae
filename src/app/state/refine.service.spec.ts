import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import { err, ok } from '../ports/result';
import { DocumentStore } from './document.store';
import { RefineService } from './refine.service';
import { fakeRenderer } from './testing/fake-renderer';
import { ToolSettingsStore } from './tool-settings.store';
import { UiStore } from './ui.store';

const SIZE = { width: 600, height: 800 };
const DRAWN = { x: 100, y: 100, width: 300, height: 200 };
const INSIDE = { x: 150, y: 150, width: 100, height: 50 };

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};

/** A detected document of one page without systems; the engine finds `found` on it, given in page points. */
async function setup(found: readonly (typeof INSIDE)[] | 'fail' = [INSIDE]) {
  const batterySaver = signal<boolean | null>(null);
  const engine = {
    extractComponents: vi.fn(async (bitmap: ImageBitmap) => {
      const { width, height } = bitmap;
      bitmap.close();
      if (found === 'fail') {
        return err('unknown' as const);
      }
      const sx = width / SIZE.width;
      const sy = height / SIZE.height;
      const components = found.map((r) => ({ rect: { x: r.x * sx, y: r.y * sy, width: r.width * sx, height: r.height * sy }, area: 1 }));
      return ok({ width, height, components });
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideTestPorts(),
      { provide: DETECTION_ENGINE, useValue: engine },
      { provide: APP_LIFECYCLE, useValue: { visible: signal(true), userActive: signal(false), batterySaver, onPause: () => () => undefined } },
    ],
  });
  const doc = new DocumentStore('t1', fakeRenderer('invalid', 1));
  await doc.load(new Uint8Array([1]));
  doc.detection.reset(1);
  doc.detection.finish(0, 'done', { pageIndex: 0, ...SIZE, systems: [] });
  const ui = TestBed.inject(UiStore);
  const settings = TestBed.inject(ToolSettingsStore);
  await settings.ready;
  const refine = TestBed.inject(RefineService);
  const confirm = (): Promise<void> => {
    ui.refineDraft.set({ pageIndex: 0, rect: DRAWN });
    return refine.confirm(doc);
  };
  const saved = () => doc.systems().map((system) => system.box);
  return { doc, ui, settings, refine, confirm, saved, engine, batterySaver };
}

describe('RefineService', () => {
  it('ORG-036 without hint mode the rectangle is saved as drawn and no page is extracted', async () => {
    const { ui, confirm, saved, engine } = await setup();
    await confirm();
    expect(saved()).toEqual([DRAWN]);
    expect(ui.refineDraft()).toBeNull();
    expect(engine.extractComponents).not.toHaveBeenCalled();
  });

  it('ORG-037 hint mode saves the content inside; a page without component boxes is extracted once for them', async () => {
    const { doc, settings, confirm, saved, engine } = await setup();
    await settings.setRefineHint(true);
    await confirm();
    expect(saved()).toEqual([INSIDE]);
    expect(doc.detection.componentBoxes(0)).not.toBeNull();
    expect(doc.detection.states()).toEqual(['done']);
    doc.edits.organization.undo();
    await confirm();
    expect(engine.extractComponents).toHaveBeenCalledTimes(1);
  });

  it('ORG-038 hint mode saves the drawn rectangle when nothing is inside', async () => {
    const { settings, confirm, saved } = await setup([{ x: 10, y: 10, width: 20, height: 20 }]);
    await settings.setRefineHint(true);
    await confirm();
    expect(saved()).toEqual([DRAWN]);
  });

  it('ORG-038 hint mode saves the drawn rectangle when the page cannot be extracted', async () => {
    const { settings, confirm, saved } = await setup('fail');
    await settings.setRefineHint(true);
    await confirm();
    expect(saved()).toEqual([DRAWN]);
  });

  it('ORG-037 a draft dropped while hint mode looks for its content saves nothing', async () => {
    const { ui, settings, confirm, saved } = await setup();
    await settings.setRefineHint(true);
    const pending = confirm();
    expect(ui.refineDraft()?.saving).toBe(true);
    ui.refineDraft.set(null);
    await pending;
    await until(() => ui.refineDraft() === null);
    expect(saved()).toEqual([]);
  });

  it('ORG-037 hint mode waits while detection is paused and saves when it may run again', async () => {
    const { ui, settings, confirm, saved, engine, batterySaver } = await setup();
    await settings.setRefineHint(true);
    batterySaver.set(true);
    TestBed.tick();
    const pending = confirm();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ui.refineDraft()?.saving).toBe(true);
    expect(engine.extractComponents).not.toHaveBeenCalled();
    expect(saved()).toEqual([]);

    batterySaver.set(false);
    TestBed.tick();
    await pending;
    expect(saved()).toEqual([INSIDE]);
    expect(ui.refineDraft()).toBeNull();
  });

  it('ORG-037 a draft dropped while hint mode waits for detection saves nothing', async () => {
    const { ui, settings, confirm, saved, batterySaver } = await setup();
    await settings.setRefineHint(true);
    batterySaver.set(true);
    TestBed.tick();
    const pending = confirm();
    ui.refineDraft.set(null);
    batterySaver.set(false);
    TestBed.tick();
    await pending;
    expect(saved()).toEqual([]);
  });

  it('ORG-035 the choice is remembered and "Reset all settings" clears it', async () => {
    const { settings } = await setup();
    await settings.setRefineHint(true);
    const again = TestBed.runInInjectionContext(() => new ToolSettingsStore());
    await again.ready;
    expect(again.refineHint()).toBe(true);
    await settings.reset();
    expect(settings.refineHint()).toBe(false);
  });
});
