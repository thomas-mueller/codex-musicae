import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestDetectionPorts, provideTestSavePorts } from '../../testing/provide-test-ports';
import { FILE_ACCESS } from '../ports/file-access';
import { PDF_RENDERER } from '../ports/pdf-renderer';
import { PREFERENCES } from '../ports/preferences';
import { AspectRatioService } from './aspect-ratio.service';
import { CLOCK } from './clock';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';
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
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  const doc = session.activeDocument();
  if (!doc) {
    throw new Error('no document');
  }
  return { service: TestBed.inject(AspectRatioService), doc, clock };
}

/** The fake screen is 1280 x 800 (landscape) or 800 x 1280 (portrait), rounded as SLD-014 says. */
const rounded = (ratio: number): number => Number(ratio.toFixed(TUNABLES.aspectRatio.roundDecimals));

describe('AspectRatioService', () => {
  it('SLD-020 the start value is the screen ratio of the orientation (1280x800 screen)', async () => {
    const { doc } = await setup();
    expect(doc.aspectRatio()).toBe(rounded(1280 / 800));
    TestBed.inject(UiStore).setViewport(800, 1200);
    expect(doc.aspectRatio()).toBe(rounded(800 / 1280));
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

  it('SLD-033 the new shape is highlighted after a change and a reset, for the time of the tunable', async () => {
    const { service, clock } = await setup();
    expect(service.highlighted()).toBe(false);
    service.set(1.5);
    TestBed.tick();
    expect(service.highlighted()).toBe(true);
    clock.advance(TUNABLES.layout.ratioHighlightMs - 1);
    service.reset();
    TestBed.tick();
    clock.advance(TUNABLES.layout.ratioHighlightMs - 1);
    expect(service.highlighted()).toBe(true);
    clock.advance(1);
    expect(service.highlighted()).toBe(false);
  });

  it('SLD-033 under a covering sidenav the highlight stays, and its time starts when the sidenav is closed', async () => {
    const { service, clock } = await setup({}, { width: TUNABLES.layout.compactMaxWidthPx - 1, height: 800 });
    const ui = TestBed.inject(UiStore);
    ui.toggleSidenav();
    service.set(1.5);
    TestBed.tick();
    clock.advance(TUNABLES.layout.ratioHighlightMs * 2);
    expect(service.highlighted()).toBe(true);
    ui.closeSidenav();
    TestBed.tick();
    clock.advance(TUNABLES.layout.ratioHighlightMs - 1);
    expect(service.highlighted()).toBe(true);
    clock.advance(1);
    expect(service.highlighted()).toBe(false);
  });

  it('ORG-063 the slides are previewed for that time after a change of the ratio or of the slides per page, which outlines nothing', async () => {
    const { service, clock } = await setup();
    for (const change of [() => service.set(1.5), () => service.setPageBreak(2)]) {
      change();
      TestBed.tick();
      expect(service.previewingSlides()).toBe(true);
      clock.advance(TUNABLES.layout.ratioHighlightMs);
      expect(service.previewingSlides()).toBe(false);
    }
    service.setPageBreak('auto');
    expect([service.previewingSlides(), service.highlighted()]).toEqual([true, false]);
  });

  it('SLD-027 with n slides per page the the ratio cannot be changed, the override is ignored and kept', async () => {
    const { service, doc } = await setup();
    doc.pageBreak.set(2);
    doc.ratioOverride.set({ landscape: 0.8 });
    expect(doc.aspectRatio()).toBe(1.6);
    expect([service.canAdjust(), service.canReset()]).toEqual([false, false]);
    service.set(1.2);
    service.reset();
    expect(doc.ratioOverride()).toEqual({ landscape: 0.8 });
  });

  it('SLD-015 a ratio is written as the override of the current orientation', async () => {
    const { service, doc } = await setup();
    service.set(1.5);
    expect(doc.ratioOverride()).toEqual({ landscape: 1.5 });
    TestBed.inject(UiStore).setViewport(800, 1200);
    service.set(0.7);
    expect(doc.ratioOverride()).toEqual({ landscape: 1.5, portrait: 0.7 });
  });

  it('SLD-015 an override works on a read-only document (memory only)', async () => {
    const { service, doc } = await setup();
    doc.readOnly.set(true);
    service.set(1.5);
    expect(doc.aspectRatio()).toBe(1.5);
  });
});
