import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DETECTION_ENGINE } from '../ports/detection-engine';
import { ok } from '../ports/result';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { DocumentStore } from './document.store';
import { Scheduler } from './scheduler';
import { FakeClock } from './testing/fake-clock';
import { fakeRenderer } from './testing/fake-renderer';

const PAGES = 2;
const SETTLE_MS = 20;

const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !condition(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(condition()).toBe(true);
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

/** An app that is hidden from the start, on a platform with or without the pause rule. */
async function hiddenApp(pausesWhenHidden: boolean) {
  const renderer = fakeRenderer('invalid', PAGES);
  const lifecycle = { pausesWhenHidden, visible: signal(false), userActive: signal(false), batterySaver: signal<boolean | null>(null), onPause: () => () => undefined };
  TestBed.configureTestingModule({
    providers: [
      { provide: DETECTION_ENGINE, useValue: { extractComponents: vi.fn((bitmap: ImageBitmap) => (bitmap.close(), Promise.resolve(ok({ width: 1, height: 1, components: [] })))) } },
      { provide: APP_LIFECYCLE, useValue: lifecycle },
      { provide: CLOCK, useValue: new FakeClock() },
    ],
  });
  const service = TestBed.inject(DetectionService);
  const doc = new DocumentStore('t1', renderer);
  await doc.load(new Uint8Array([1]));
  return { service, doc, lifecycle };
}

describe('Detection of a hidden app', () => {
  it('DET-027 on the web a hidden app is detected to the end', async () => {
    const { service, doc } = await hiddenApp(false);
    service.start(doc);
    await until(() => doc.detectionComplete());
    expect(doc.detection.states()).toEqual(['done', 'done']);
  });

  it('DET-028 on the native platforms detection waits and resumes on return', async () => {
    const { service, doc, lifecycle } = await hiddenApp(true);
    service.start(doc);
    await settle();
    expect(doc.detection.states()).toEqual(['pending', 'pending']);
    lifecycle.visible.set(true);
    TestBed.tick();
    await until(() => doc.detectionComplete());
  });

  for (const pauses of [false, true]) {
    it(`DET-027 NFR-003 prefetch waits in a hidden app, ${pauses ? 'native' : 'web'}`, async () => {
      await hiddenApp(pauses);
      const run = vi.fn(() => Promise.resolve());
      void TestBed.inject(Scheduler).submit('prefetch', run);
      await settle();
      expect(run).not.toHaveBeenCalled();
    });
  }
});
