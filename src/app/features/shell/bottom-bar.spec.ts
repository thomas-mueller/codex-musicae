import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { DetectionService } from '../../state/detection.service';
import type { DocumentStore } from '../../state/document.store';
import { APP_VERSION } from '../../ports/app-version';
import { DetectionRun } from '../../state/detection-run';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { AppShell } from './app-shell';

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 400;
const PAGE_STEP = 800 * (VIEW_WIDTH / 600) + TUNABLES.rendering.orgPageGapPx; // fake pages are 600 x 800
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('BottomBar in organization mode', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), clearRect: vi.fn() } as never);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  async function mount() {
    const fixture = TestBed.createComponent(AppShell);
    TestBed.inject(UiStore).setMode('organization');
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await fixture.whenStable();
    await settle();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) => root.querySelector<HTMLElement>(`app-bottom-bar button[aria-label="${label}"]`)!;
    return { fixture, root, button, doc: session.activeDocument()!, view: TestBed.inject(OrgViewStore) };
  }
  const indicator = (root: HTMLElement) => root.querySelector('app-bottom-bar .indicator')?.textContent;

  const finishDetection = (doc: { detection: { finish(i: number, state: 'done', page: null): void } }) => {
    doc.detection.finish(0, 'done', null);
    doc.detection.finish(1, 'done', null);
  };

  it('ORG-004 ORG-064 once detection is complete the indicator shows "x / n" of all pages and follows the scroll position', async () => {
    const { fixture, root, doc } = await mount();
    finishDetection(doc);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 2');
    doc.orgScroll.set({ x: 0, y: PAGE_STEP });
    await fixture.whenStable();
    expect(indicator(root)).toBe('2 / 2');
  });

  it('NAV-032 previous and next are disabled at the first and last page and request a page scroll', async () => {
    const { fixture, button, doc, view } = await mount();
    expect(button('Previous').getAttribute('aria-disabled')).toBe('true');
    expect(button('Next').getAttribute('aria-disabled')).toBeNull();
    button('Next').click();
    expect(view.scrollRequest()).toMatchObject({ top: PAGE_STEP });
    doc.orgScroll.set({ x: 0, y: PAGE_STEP });
    await fixture.whenStable();
    expect(button('Next').getAttribute('aria-disabled')).toBe('true');
    expect(button('Previous').getAttribute('aria-disabled')).toBeNull();
  });

  it('ORG-058 the current percentage opens a choice of percentages and, below them, fit page and fit width', async () => {
    const { fixture, root, button, doc, view } = await mount();
    const percent = button('Zoom level');
    const entry = async (testId: string): Promise<HTMLElement> => {
      button('Zoom level').click();
      await fixture.whenStable();
      return overlayRoot().querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
    };
    (await entry('zoom-fit-width')).click();
    expect(view.pagesWidth()).toBeCloseTo(VIEW_WIDTH);
    await fixture.whenStable();
    expect(percent.textContent).toBe(`${view.zoomPercent()}%`);
    percent.click();
    await fixture.whenStable();
    const levels = Array.from(overlayRoot().querySelectorAll<HTMLButtonElement>('[data-testid="zoom-menu"] .level'));
    const items = [...overlayRoot().querySelectorAll('[data-testid="zoom-menu"] button')];
    expect(items.slice(-2).map((item) => item.getAttribute('data-testid'))).toEqual(['zoom-fit-page', 'zoom-fit-width']);
    expect(levels.map((level) => level.textContent!.trim())).toEqual(TUNABLES.zoom.percentages.map((value) => `${value}%`));
    levels[2]!.click(); // 100 %
    await fixture.whenStable();
    expect(view.zoomPercent()).toBe(100);
    const anchor = root.querySelector('app-bottom-bar .cm-menu-anchor')!;
    expect(anchor.getAttribute('aria-expanded')).toBe('false');
    expect(percent.textContent).toBe('100%');
    const page = await entry('zoom-fit-page');
    expect(overlayRoot().querySelector('[data-testid="zoom-menu"] .level[aria-current="true"]')?.textContent!.trim()).toBe('100%');
    page.click();
    expect(doc.orgZoom()).toBe(1);
  });

  it('UIX-054 a narrow window has no zoom step buttons and keeps the zoom choice', async () => {
    const { button } = await mount(); // the test viewport is compact
    expect([button('Zoom out'), button('Zoom in')]).toEqual([null, null]);
    expect(button('Zoom level')).not.toBeNull();
  });

  it('ORG-058 zoom out is disabled at fit-width when the page already fits, zoom in steps and reset returns', async () => {
    const { fixture, button, doc } = await mount();
    TestBed.inject(UiStore).setViewport(TUNABLES.layout.compactMaxWidthPx + 100, TUNABLES.layout.compactMaxHeightPx + 100); // step buttons: not on narrow windows
    await fixture.whenStable();
    expect(button('Zoom out').getAttribute('aria-disabled')).toBe('true');
    button('Zoom in').click();
    await fixture.whenStable();
    expect(doc.orgZoom()).toBeCloseTo(TUNABLES.zoom.buttonStep);
    expect(button('Zoom out').getAttribute('aria-disabled')).toBeNull();
    button('Zoom level').click();
    await fixture.whenStable();
    overlayRoot().querySelector<HTMLElement>('[data-testid="zoom-fit-page"]')!.click();
    expect(doc.orgZoom()).toBe(1);
  });

  it('UIX-067 UIX-070 the floating button over the pages, not the bar, enters full screen mode and is gone there', async () => {
    const { fixture, root, button } = await mount();
    const floating = () => root.querySelector<HTMLElement>('app-canvas-area button[aria-label="Play"]');
    expect(button('Play')).toBeNull();
    floating()!.click();
    expect(TestBed.inject(UiStore).mode()).toBe('presentation');
    await fixture.whenStable();
    expect(floating()).toBeNull();
  });

  it('UIX-070 without a file both floating buttons show and do nothing', async () => {
    const fixture = TestBed.createComponent(AppShell);
    await fixture.whenStable();
    const floating = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button.mat-mdc-fab'));
    expect(floating.map((button) => button.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
    floating.forEach((button) => button.click());
    expect(TestBed.inject(UiStore).mode()).toBe('organization');
    expect(TestBed.inject(UiStore).popup()).toBeNull();
  });

  it('ORG-064 the slider spans the pages and drives the scroll', async () => {
    const { fixture, root, view } = await mount();
    // The test viewport is compact: the slider lives in the popup opened from the indicator.
    root.querySelector<HTMLElement>('app-bottom-bar button.indicator')!.click();
    await fixture.whenStable();
    const slider = overlayRoot().querySelector<HTMLInputElement>('[data-testid="slider-popup"] .slider input')!;
    expect(slider.max).toBe('2');
    slider.value = '2';
    slider.dispatchEvent(new Event('input'));
    expect(view.scrollRequest()).toMatchObject({ top: PAGE_STEP, animate: false });
  });

  const page = (pageIndex: number) => ({ pageIndex, width: 600, height: 800, systems: [] });

  /** How full the line of a running detection is, in percent; null without one. */
  const line = (root: HTMLElement) => root.querySelector('app-bottom-bar [data-testid="detect-line"]')?.getAttribute('aria-valuenow') ?? null;
  const wide = () => TestBed.inject(UiStore).setViewport(TUNABLES.layout.compactMaxWidthPx + 100, TUNABLES.layout.compactMaxHeightPx + 100);

  it('ORG-064 while all pages are detected the counter stays "x / n" and a line shows the pages done, in both layouts', async () => {
    const { fixture, root, doc } = await mount();
    for (const layout of [() => undefined, wide]) {
      layout();
      doc.detection.reset(2);
      await fixture.whenStable();
      expect([indicator(root), line(root)]).toEqual(['1 / 2', '0']);
      doc.detection.finish(0, 'done', page(0));
      await fixture.whenStable();
      expect([indicator(root), line(root)]).toEqual(['1 / 2', '50']);
      doc.detection.finish(1, 'failed', null); // a failed page is processed too
      await fixture.whenStable();
      expect(line(root)).toBeNull();
    }
  });

  it('ORG-064 the line stays full while the detection that ran through is confirmed', async () => {
    const finished = signal<DocumentStore | null>(null);
    Object.defineProperty(TestBed.inject(DetectionService), 'justFinished', { value: finished });
    const { fixture, root, doc } = await mount();
    finishDetection(doc);
    finished.set(doc);
    await fixture.whenStable();
    expect(line(root)).toBe('100');
    finished.set(null);
    await fixture.whenStable();
    expect(line(root)).toBeNull();
  });

  it('ORG-064 on wide layouts the line takes the place of the slider\'s rail', async () => {
    const { fixture, root, doc } = await mount();
    wide();
    const hidden = () => root.querySelector('app-bottom-bar mat-slider')!.classList.contains('cm-over-track');
    doc.detection.reset(2);
    await fixture.whenStable();
    expect(hidden()).toBe(true);
    finishDetection(doc);
    await fixture.whenStable();
    expect(hidden()).toBe(false);
  });

  it('ORG-064 a rerun of all pages shows the line, a rerun of one page none', async () => {
    const { fixture, root, doc } = await mount();
    finishDetection(doc);
    const all = new DetectionRun();
    all.reset(2);
    doc.candidate.set(all);
    await fixture.whenStable();
    expect(line(root)).toBe('0');
    const one = new DetectionRun();
    one.seedForPage(doc.detection, 0);
    doc.candidate.set(one);
    await fixture.whenStable();
    expect([indicator(root), line(root)]).toEqual(['1 / 2', null]);
  });
});


describe('BottomBar without a file', () => {
  it('UIX-070 UIX-055 there is no full screen button, and the zoom choice is off, which holds no number', async () => {
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
    const fixture = TestBed.createComponent(AppShell);
    await fixture.whenStable();
    const zoom = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-bottom-bar button[aria-label="Zoom level"]')!;
    expect(zoom.getAttribute('aria-disabled')).toBe('true');
    expect((fixture.nativeElement as HTMLElement).querySelector('button[aria-label="Full screen"]')).toBeNull();
    expect(zoom.textContent!.trim()).toBe(''); // the sign is the style's (I18-001)
  });
});

describe('BottomBar: held previous and next', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), clearRect: vi.fn() } as never);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('NAV-029 UIX-049 holding next steps until release; the release is no further click, and previous and next have no touch tooltip', async () => {
    const fixture = TestBed.createComponent(AppShell);
    TestBed.inject(UiStore).setMode('organization');
    await TestBed.inject(SessionStore).openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await fixture.whenStable();
    await settle();
    await fixture.whenStable();
    const next = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('app-bottom-bar button[aria-label="Next"]')!;
    const steps = vi.spyOn(TestBed.inject(OrgViewStore), 'next').mockImplementation(() => undefined);
    const pointer = (type: string) => next.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType: 'touch', button: 0, clientX: 0, clientY: 0 }));
    vi.useFakeTimers();
    pointer('pointerdown');
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs + 1);
    expect(steps).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2 * TUNABLES.gestures.holdRepeatIntervalMs);
    expect(steps).toHaveBeenCalledTimes(3);
    for (const label of ['Previous', 'Next']) {
      const button = fixture.debugElement.query(By.css(`app-bottom-bar button[aria-label="${label}"]`));
      expect(button.injector.get(MatTooltip).touchGestures, label).toBe('off');
    }
    pointer('pointerup');
    next.click();
    vi.advanceTimersByTime(5 * TUNABLES.gestures.holdRepeatIntervalMs);
    expect(steps).toHaveBeenCalledTimes(3);
  });
});
