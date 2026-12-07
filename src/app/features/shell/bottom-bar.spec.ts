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
import { SlideNavStore } from '../../state/slide-nav.store';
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

  it('ORG-058 the current percentage opens a choice of fit page, fit width and percentages', async () => {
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

  it('UIX-054 a narrow window has no zoom step buttons, in either mode, and keeps the zoom choice', async () => {
    const { fixture, button } = await mount(); // the test viewport is compact
    expect([button('Zoom out'), button('Zoom in')]).toEqual([null, null]);
    expect(button('Zoom level')).not.toBeNull();
    TestBed.inject(UiStore).setMode('annotation');
    await fixture.whenStable();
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


describe('BottomBar in annotation mode', () => {
  let size = { width: 1000, height: 700 };
  beforeEach(() => {
    size = { width: 1000, height: 700 };
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.width);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), fillRect: vi.fn(), clearRect: vi.fn() } as never);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  /** Two pages of three systems (150 high, 250 apart). */
  async function mount(complete = true) {
    const fixture = TestBed.createComponent(AppShell);
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await settle();
    TestBed.inject(UiStore).setMode('annotation'); // FIL-048: a file without stored systems opens in organization mode
    const doc = session.activeDocument()!;
    doc.detection.reset(2);
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: 600, height: 800, systems });
    if (complete) {
      doc.detection.finish(1, 'done', { pageIndex: 1, width: 600, height: 800, systems });
    }
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) => root.querySelector<HTMLElement>(`app-bottom-bar button[aria-label="${label}"]`)!;
    return { fixture, root, button, doc };
  }
  const indicator = (root: HTMLElement) => root.querySelector('app-bottom-bar .indicator')?.textContent;
  const disabled = (el: HTMLElement) => el.getAttribute('aria-disabled') === 'true';

  it('SLD-016 the indicator shows "1 / n" and next increments it', async () => {
    const { fixture, root, button, doc } = await mount();
    expect(indicator(root)).toBe(`1 / ${doc.slideCount()}`);
    button('Next').click();
    await fixture.whenStable();
    expect(indicator(root)).toBe(`2 / ${doc.slideCount()}`);
  });

  it('SLD-016 the indicator shows "n+" while detection is running', async () => {
    const { root, doc } = await mount(false);
    expect(indicator(root)).toBe(`1 / ${doc.slideCount()}+`);
  });

  it('NAV-020 previous and next are disabled at the first and the last slide', async () => {
    const { fixture, button, doc } = await mount();
    expect(disabled(button('Previous'))).toBe(true);
    expect(disabled(button('Next'))).toBe(false);
    doc.goToSlide(doc.slideCount() - 1);
    await fixture.whenStable();
    expect(disabled(button('Next'))).toBe(true);
    expect(disabled(button('Previous'))).toBe(false);
  });

  it('NAV-020 the slider spans the slides and drives the position', async () => {
    const frames: Array<() => void> = [];
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn));
    const { fixture, root, doc } = await mount();
    const slider = root.querySelector<HTMLInputElement>('app-bottom-bar .slider input')!;
    expect(slider.max).toBe(String(doc.slideCount()));
    slider.value = '3';
    slider.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(indicator(root)).toBe(`3 / ${doc.slideCount()}`);
    frames.splice(0).forEach((fn) => fn());
    expect(doc.currentSlideIndex()).toBe(2);
    vi.unstubAllGlobals();
  });

  it('UIX-055 the zoom choice of the slides holds fit page, fit width and the percentages, and marks where the view is', async () => {
    const { fixture, button, doc } = await mount();
    await settle();
    await fixture.whenStable();
    const nav = TestBed.inject(SlideNavStore);
    const choose = async (selector: string): Promise<HTMLElement> => {
      button('Zoom level').click();
      await fixture.whenStable();
      return overlayRoot().querySelector<HTMLElement>(`[data-testid="zoom-menu"] ${selector}`)!;
    };
    const marked = (): string[] =>
      Array.from(overlayRoot().querySelectorAll('[data-testid="zoom-menu"] [aria-current="true"]'), (entry) => entry.textContent!.trim());
    // a stage as wide as it is high: the slide, which is wider than high or not, is centered in it
    nav.stage.set({ width: 1000, height: 300 });
    await fixture.whenStable();
    const widthZoom = 1000 / (doc.slides()[0]!.width * nav.displayScale());
    const half = await choose('.level');
    expect(half.textContent!.trim()).toBe(`${TUNABLES.zoom.percentages[0]}%`);
    expect(marked()).toContain('Fit page');
    (await choose('.level:last-of-type')).click();
    await fixture.whenStable();
    expect(button('Zoom level').textContent!.trim()).toBe(`${Math.max(...TUNABLES.zoom.percentages)}%`);
    (await choose('[data-testid="zoom-fit-width"]')).click();
    await fixture.whenStable();
    expect(doc.slideView().zoom).toBeCloseTo(widthZoom);
    (await choose('[data-testid="zoom-fit-page"]')).click();
    expect(doc.slideView().zoom).toBe(1);
  });

  it('UIX-055 without a file the zoom choice is off and holds no number', async () => {
    size = { width: 300, height: 400 };
    TestBed.inject(UiStore).setMode('annotation'); // the app opens in organization mode
    const fixture = TestBed.createComponent(AppShell);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) => root.querySelector<HTMLElement>(`app-bottom-bar button[aria-label="${label}"]`)!;
    expect(disabled(button('Zoom level'))).toBe(true);
    expect(button('Zoom level').textContent!.trim()).toBe(''); // the sign is the style's (I18-001)
  });

  it('SLD-018 zoom in, zoom out and fit page drive the slide view and their enabled state', async () => {
    const { fixture, root, button, doc } = await mount();
    await settle();
    await fixture.whenStable();
    expect(disabled(button('Zoom level'))).toBe(false);
    button('Zoom in').click();
    await fixture.whenStable();
    expect(doc.slideView().zoom).toBeCloseTo(TUNABLES.zoom.buttonStep);
    expect(disabled(button('Zoom out'))).toBe(false);
    expect(root.querySelector('app-slide-view [data-testid="slide"]')).not.toBeNull();
    button('Zoom level').click();
    await fixture.whenStable();
    overlayRoot().querySelector<HTMLElement>('[data-testid="zoom-fit-page"]')!.click();
    expect(doc.slideView().zoom).toBe(1);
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
