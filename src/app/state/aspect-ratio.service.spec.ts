import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestDetectionPorts, provideTestSavePorts } from '../../testing/provide-test-ports';
import { FILE_ACCESS } from '../ports/file-access';
import { PDF_RENDERER } from '../ports/pdf-renderer';
import { PREFERENCES } from '../ports/preferences';
import { AspectRatioService } from './aspect-ratio.service';
import { CLOCK } from './clock';
import { PageBreakStore } from './page-break.store';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';
import { SettingsRegistry } from './settings-registry';
import { FakeClock } from './testing/fake-clock';
import { fakeFileAccess, memoryPreferences } from './testing/fake-ports';
import { fakeRenderer } from './testing/fake-renderer';

async function setup(stored: Record<string, unknown> = {}, viewport = { width: 1200, height: 800 }) {
  const clock = new FakeClock();
  TestBed.configureTestingModule({
    providers: [
      { provide: PDF_RENDERER, useValue: fakeRenderer() },
      { provide: FILE_ACCESS, useValue: fakeFileAccess() },
      { provide: PREFERENCES, useValue: memoryPreferences(stored) },
      { provide: CLOCK, useValue: clock },
      ...provideTestDetectionPorts(),
      ...provideTestSavePorts(),
    ],
  });
  TestBed.inject(UiStore).setViewport(viewport.width, viewport.height);
  const pageBreak = TestBed.inject(SettingsRegistry);
  TestBed.inject(PageBreakStore);
  await pageBreak.entries().find((entry) => entry.definition.id === 'pageBreak')!.ready;
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  const doc = session.activeDocument();
  if (!doc) {
    throw new Error('no document');
  }
  return { service: TestBed.inject(AspectRatioService), doc, clock };
}

describe('AspectRatioService', () => {
  it('SLD-020 the start value is the screen ratio of the orientation (1280x800 screen)', async () => {
    const { doc } = await setup();
    expect(doc.aspectRatio()).toBe(1.6);
    TestBed.inject(UiStore).setViewport(800, 1200);
    expect(doc.aspectRatio()).toBe(0.63);
  });

  it('SLD-020 a stored default ratio of an earlier version is not used', async () => {
    const { doc } = await setup({ 'ratio.landscape': 1.3 });
    expect(doc.aspectRatio()).toBe(1.6);
  });

  it('SLD-030 reset removes the override of the current orientation only and is off without one', async () => {
    const { service, doc } = await setup();
    expect(service.canReset()).toBe(false);
    doc.ratioOverride.set({ landscape: 1.2, portrait: 0.7 });
    expect(service.canReset()).toBe(true);
    service.reset();
    expect(doc.ratioOverride()).toEqual({ portrait: 0.7 });
    expect(doc.aspectRatio()).toBe(1.6);
    expect(service.canReset()).toBe(false);
  });

  it('SLD-022 the new ratio is highlighted after a step and a reset, for the time of the tunable', async () => {
    const { service, clock } = await setup();
    expect(service.highlighted()).toBeNull();
    service.showMore();
    expect(service.highlighted()).toBe(1.5);
    clock.advance(TUNABLES.layout.ratioHighlightMs - 1);
    service.reset();
    clock.advance(TUNABLES.layout.ratioHighlightMs - 1);
    expect(service.highlighted()).toBe(1.6);
    clock.advance(1);
    expect(service.highlighted()).toBeNull();
  });

  it('SLD-027 with n slides per page the buttons are off, the override is ignored and kept', async () => {
    const { service, doc } = await setup({ 'setting.pageBreak': '2' });
    doc.ratioOverride.set({ landscape: 0.8 });
    expect(doc.aspectRatio()).toBe(1.6);
    expect([service.canShowMore(), service.canShowLess(), service.canReset()]).toEqual([false, false, false]);
    service.showMore();
    service.reset();
    expect(doc.ratioOverride()).toEqual({ landscape: 0.8 });
  });

  it('SLD-015 showMore and showLess write the override of the current orientation', async () => {
    const { service, doc } = await setup();
    service.showMore();
    expect(doc.ratioOverride()).toEqual({ landscape: 1.5 });
    service.showLess();
    service.showLess();
    expect(doc.ratioOverride().landscape).toBe(1.7);
    expect(doc.ratioOverride().portrait).toBeUndefined();
  });

  it('SLD-015 an override works on a read-only document (memory only)', async () => {
    const { service, doc } = await setup();
    doc.readOnly.set(true);
    service.showMore();
    expect(doc.aspectRatio()).toBe(1.5);
  });

  it('SLD-013 the buttons are disabled when the step would not change the value', async () => {
    const { service, doc } = await setup();
    doc.ratioOverride.set({ landscape: TUNABLES.aspectRatio.min });
    expect(service.canShowMore()).toBe(false);
    expect(service.canShowLess()).toBe(true);
    doc.ratioOverride.set({ landscape: TUNABLES.aspectRatio.max });
    expect(service.canShowLess()).toBe(false);
    service.showLess();
    expect(doc.aspectRatio()).toBe(TUNABLES.aspectRatio.max);
  });
});
