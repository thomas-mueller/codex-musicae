import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { CLOCK } from './clock';
import type { DocumentStore } from './document.store';
import { HeldStep } from './held-step';
import { SessionStore } from './session.store';
import { FakeClock } from './testing/fake-clock';
import { UiStore } from './ui.store';

const DELAY = TUNABLES.layout.longPressMs;
const INTERVAL = TUNABLES.gestures.holdRepeatIntervalMs;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('HeldStep', () => {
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
    ui.setMode('annotation');
    const held = TestBed.inject(HeldStep);
    const step = vi.fn(() => doc.goToSlide(doc.currentSlideIndex() + 1));
    return { clock, doc, ui, held, step };
  }

  it('NAV-029 repeats after the delay and then at the interval until it is stopped', async () => {
    const { clock, held, step } = await setup();
    const stop = held.hold(1, step, DELAY);
    clock.advance(DELAY - 1);
    expect(step).not.toHaveBeenCalled();
    clock.advance(1);
    expect(step).toHaveBeenCalledTimes(1);
    clock.advance(2 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(3);
    stop();
    clock.advance(5 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('NAV-029 ends at the last slide', async () => {
    const { clock, doc, held, step } = await setup();
    held.hold(1, step, DELAY);
    clock.advance(DELAY + 20 * INTERVAL);
    expect(doc.currentSlideIndex()).toBe(doc.slideCount() - 1);
    expect(step).toHaveBeenCalledTimes(doc.slideCount() - 1);
  });

  it('NAV-029 waits while a stroke is drawn and ends when the mode changes', async () => {
    const { clock, ui, held, step } = await setup();
    ui.strokeInProgress.set(true);
    held.hold(1, step, DELAY);
    clock.advance(DELAY + INTERVAL);
    expect(step).not.toHaveBeenCalled();
    ui.strokeInProgress.set(false);
    clock.advance(INTERVAL);
    expect(step).toHaveBeenCalledTimes(1);
    ui.setMode('presentation');
    clock.advance(INTERVAL);
    ui.setMode('annotation');
    clock.advance(5 * INTERVAL);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it('NAV-029 slide mode does not repeat', async () => {
    const { clock, ui, held, step } = await setup();
    ui.setMode('presentation');
    held.hold(1, step, DELAY);
    clock.advance(DELAY + 5 * INTERVAL);
    expect(step).not.toHaveBeenCalled();
  });
});
