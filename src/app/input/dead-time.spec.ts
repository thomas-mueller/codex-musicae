import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CLOCK } from '../state/clock';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { SettingsRegistry } from '../state/settings-registry';
import { FakeClock } from '../state/testing/fake-clock';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';
import { NavigationHandler } from './navigation-handler';

const DEAD_MS = TUNABLES.navigation.deadTime.defaultSec * 1000;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('dead time in slide mode', () => {
  async function setup() {
    const clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: CLOCK, useValue: clock }] });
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
    TestBed.inject(NavigationHandler);
    const bus = TestBed.inject(CommandBus);
    const send = (type: Command['type'], pointer = false) => bus.dispatch((pointer ? { type, pointer: true } : { type }) as Command);
    ui.setMode('presentation');
    TestBed.tick();
    const registry = TestBed.inject(SettingsRegistry);
    return { clock, doc, ui, send, registry, setting: TestBed.inject(SettingsRegistry).entries().find((entry) => entry.definition.id === 'deadTime')! };
  }

  it('NAV-025 a trigger within the dead time is dropped, not queued', async () => {
    const { clock, doc, send } = await setup();
    send('Next');
    expect(doc.currentSlideIndex()).toBe(1);
    clock.advance(DEAD_MS - 1);
    send('Next');
    send('Previous');
    send('Last');
    send('First');
    expect(doc.currentSlideIndex()).toBe(1);
    clock.advance(1);
    expect(doc.currentSlideIndex()).toBe(1); // nothing was waiting
    send('Next');
    expect(doc.currentSlideIndex()).toBe(2);
  });

  it('NAV-025 a trigger that changes nothing starts no dead time', async () => {
    const { doc, send } = await setup();
    send('Previous'); // already at the first slide
    send('Next');
    expect(doc.currentSlideIndex()).toBe(1);
  });

  it('NAV-027 the dead time applies in slide mode only, and entering slide mode starts none', async () => {
    const { doc, ui, send } = await setup();
    send('Next');
    ui.setMode('organization');
    TestBed.tick();
    ui.setMode('presentation');
    TestBed.tick();
    const shown = doc.currentSlideIndex();
    send('Next');
    expect(doc.currentSlideIndex()).toBe(shown + 1);
  });

  it('NAV-026 the dead time is a setting in seconds in the Slide mode group; 0 switches it off', async () => {
    const { doc, send, setting } = await setup();
    expect(setting.definition).toMatchObject({ group: 'slideMode', type: 'seconds', persist: true,
      defaultValue: TUNABLES.navigation.deadTime.defaultSec,
      min: TUNABLES.navigation.deadTime.minSec,
      max: TUNABLES.navigation.deadTime.maxSec,
      step: TUNABLES.navigation.deadTime.stepSec,
    });
    await setting.set(0);
    send('Next');
    send('Next');
    expect(doc.currentSlideIndex()).toBe(2);
  });

  it('NAV-026 pointer input (touch, pen, mouse, wheel) has a dead time of its own: none by default, and the one of keys and pedals does not apply to it', async () => {
    const { clock, doc, send, registry } = await setup();
    const touch = registry.entries().find((entry) => entry.definition.id === 'deadTimeTouch')!;
    expect(touch.definition).toMatchObject({ group: 'slideMode', type: 'seconds', persist: true,
      defaultValue: TUNABLES.navigation.deadTime.touchDefaultSec,
      min: TUNABLES.navigation.deadTime.minSec,
      max: TUNABLES.navigation.deadTime.maxSec,
      step: TUNABLES.navigation.deadTime.stepSec,
    });
    send('Next', true);
    send('Next', true);
    expect(doc.currentSlideIndex()).toBe(2);
    send('Next'); // a key or pedal, right after a slide change: its own dead time applies
    expect(doc.currentSlideIndex()).toBe(2);
    clock.advance(DEAD_MS);
    await touch.set(1);
    send('Next', true);
    send('Next', true);
    expect(doc.currentSlideIndex()).toBe(3);
  });
});
