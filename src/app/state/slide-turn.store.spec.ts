import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { DEVICE_INFO } from '../ports/device-info';
import type { DocumentStore } from './document.store';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';
import { SlideTurnStore } from './slide-turn.store';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

/** Two open files of several slides each; the first one is on screen. */
async function setup() {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
  const session = TestBed.inject(SessionStore);
  await session.openFiles(['a', 'b'].map((id) => ({ ref: { id, name: `${id}.pdf` }, bytes: new Uint8Array([1]), writable: true })));
  await settle();
  const [first, second] = session.tabs().map((tab) => {
    session.show(tab.id);
    return session.activeDocument() as DocumentStore;
  }) as [DocumentStore, DocumentStore];
  for (const doc of [first, second]) {
    doc.detection.reset(1);
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: 600, height: 800, systems });
  }
  session.show(first.tabId);
  const turns = TestBed.inject(SlideTurnStore);
  const setting = TestBed.inject(SettingsRegistry).entries().find((entry) => entry.definition.id === 'turnAnimation')!;
  return { session, turns, setting, first, second };
}

describe('SlideTurnStore', () => {
  it('NAV-035 the animation is a choice of full screen mode: none, sideways or page turn, which is the default', async () => {
    const { setting } = await setup();
    expect(setting.definition).toMatchObject({ group: 'slideMode', type: 'choice', defaultValue: 'turn', persist: true });
    expect((setting.definition as unknown as { options: { value: string }[] }).options.map((option) => option.value)).toEqual(['none', 'push', 'turn']);
  });

  it('NAV-035 a step that changes the slide is handed out once, with its kind and direction', async () => {
    const { turns, first } = await setup();
    turns.run(1, () => first.goToSlide(1));
    expect(turns.take(first, 1)).toEqual({ style: 'turn', direction: 1 });
    expect(turns.take(first, 1)).toBeNull();
  });

  it('NAV-035 a step that changes nothing, or a slide it did not lead to, is not animated', async () => {
    const { turns, first } = await setup();
    turns.run(-1, () => first.goToSlide(0));
    expect(turns.take(first, 0)).toBeNull();
    turns.run(1, () => first.goToSlide(1));
    expect(turns.take(first, 0)).toBeNull(); // another slide is drawn
    expect(turns.take(first, 1)).toBeNull(); // and the step is gone with it
  });

  it('NAV-035 a step into another file is animated in the direction of the step', async () => {
    const { session, turns, second } = await setup();
    turns.run(1, () => session.show(second.tabId));
    expect(turns.take(second, 0)).toEqual({ style: 'turn', direction: 1 });
  });

  it('NAV-035 the chosen kind is handed out', async () => {
    const { turns, setting, first } = await setup();
    await setting.set('push');
    turns.run(1, () => first.goToSlide(1));
    expect(turns.take(first, 1)).toEqual({ style: 'push', direction: 1 });
  });

  it('NAV-035 no animation where none is chosen', async () => {
    const { turns, setting, first } = await setup();
    await setting.set('none');
    turns.run(1, () => first.goToSlide(1));
    expect(turns.take(first, 1)).toBeNull();
  });

  it('NAV-035 no animation where the system asks for reduced motion', async () => {
    const { turns, first } = await setup();
    vi.spyOn(TestBed.inject(DEVICE_INFO), 'prefersReducedMotion').mockReturnValue(true);
    turns.run(1, () => first.goToSlide(1));
    expect(turns.take(first, 1)).toBeNull();
  });
});
