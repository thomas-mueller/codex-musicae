import { TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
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

  it('ORG-004 ORG-032 once detection is complete the indicator shows "x / n" of all pages and follows the scroll position', async () => {
    const { fixture, root, doc } = await mount();
    finishDetection(doc);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 2');
    doc.orgScroll.set({ x: 0, y: PAGE_STEP });
    await fixture.whenStable();
    expect(indicator(root)).toBe('2 / 2');
  });

  it('ORG-005 previous and next are disabled at the first and last page and request a page scroll', async () => {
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

  it('ORG-047 the bar has fit page, fit width and the current percentage, which opens the choice', async () => {
    const { fixture, root, button, doc, view } = await mount();
    button('Fit width').click();
    expect(view.pagesWidth()).toBeCloseTo(VIEW_WIDTH);
    const percent = button('Zoom level');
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
    button('Zoom level').click();
    await fixture.whenStable();
    expect(overlayRoot().querySelector('[data-testid="zoom-menu"] .level[aria-current="true"]')?.textContent!.trim()).toBe('100%');
    button('Fit page').click();
    expect(doc.orgZoom()).toBe(1);
  });

  it('ORG-047 the percentage stands between zoom in and fit page, and its choice opens at it', async () => {
    const { fixture, root, button } = await mount();
    const order = Array.from(root.querySelectorAll('app-bottom-bar button')).map((b) => b.getAttribute('aria-label'));
    expect(order.slice(order.indexOf('Zoom in'), order.indexOf('Zoom in') + 4)).toEqual(['Zoom in', 'Zoom level', 'Fit page', 'Fit width']);
    button('Zoom level').click();
    await fixture.whenStable();
    expect(button('Zoom level').parentElement!.querySelector('.cm-menu-anchor')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('ORG-047 annotation mode has neither fit width nor the percentage', async () => {
    const { fixture, button } = await mount();
    TestBed.inject(UiStore).setMode('annotation');
    await fixture.whenStable();
    expect(button('Fit width')).toBeNull();
    expect(button('Zoom level')).toBeNull();
  });

  it('ORG-003 zoom out is disabled at fit-width when the page already fits, zoom in steps and reset returns', async () => {
    const { fixture, button, doc } = await mount();
    expect(button('Zoom out').getAttribute('aria-disabled')).toBe('true');
    button('Zoom in').click();
    await fixture.whenStable();
    expect(doc.orgZoom()).toBeCloseTo(TUNABLES.zoom.buttonStep);
    expect(button('Zoom out').getAttribute('aria-disabled')).toBeNull();
    button('Fit page').click();
    expect(doc.orgZoom()).toBe(1);
  });

  it('ORG-005 the slider spans the pages and drives the scroll', async () => {
    const { fixture, root, view } = await mount();
    // The test viewport is compact: the slider lives in the popup opened from the indicator.
    root.querySelector<HTMLElement>('app-bottom-bar button.indicator')!.click();
    await fixture.whenStable();
    const slider = overlayRoot().querySelector<HTMLInputElement>('.cm-sheet .slider input')!;
    expect(slider.max).toBe('2');
    slider.value = '2';
    slider.dispatchEvent(new Event('input'));
    expect(view.scrollRequest()).toMatchObject({ top: PAGE_STEP, animate: false });
  });

  const page = (pageIndex: number) => ({ pageIndex, width: 600, height: 800, systems: [] });

  it('ORG-032 while detection runs n is the number of processed pages with "+", also below the page on screen', async () => {
    const { fixture, root, doc } = await mount();
    expect(indicator(root)).toBe('1 / 0+');
    doc.orgScroll.set({ x: 0, y: PAGE_STEP });
    doc.detection.finish(0, 'done', page(0));
    await fixture.whenStable();
    expect(indicator(root)).toBe('2 / 1+');
    doc.detection.finish(1, 'failed', null); // a failed page is processed too
    await fixture.whenStable();
    expect(indicator(root)).toBe('2 / 2');
  });

  it('ORG-032 beyond compact layouts the number of pages follows during detection', async () => {
    const { fixture, root, doc } = await mount();
    TestBed.inject(UiStore).setViewport(TUNABLES.layout.compactMaxWidthPx + 100, TUNABLES.layout.compactMaxHeightPx + 100);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 0+ / 2');
    finishDetection(doc);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 2');
  });

  it('ORG-032 during a rerun n counts the pages the rerun has processed', async () => {
    const { fixture, root, doc } = await mount();
    finishDetection(doc);
    const candidate = new DetectionRun();
    candidate.reset(2);
    doc.candidate.set(candidate);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 0+');
    candidate.finish(0, 'done', page(0));
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 1+');
    doc.candidate.set(null);
    await fixture.whenStable();
    expect(indicator(root)).toBe('1 / 2');
  });

  it('ORG-033 there is no separate progress counter beside the page counter', async () => {
    const { root, doc } = await mount();
    expect(doc.detectionComplete()).toBe(false);
    expect(root.querySelector('[data-testid="detection-progress"]')).toBeNull();
    expect(root.querySelector('app-bottom-bar mat-icon[data-mat-icon-name="processing"]')).toBeNull();
    expect(root.querySelectorAll('app-bottom-bar [role="status"]').length).toBeLessThanOrEqual(1); // compact: the indicator is a button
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
    const doc = session.activeDocument()!;
    doc.detection.reset(2);
    const systems = [0, 1, 2].map((i) => ({ x: 50, y: 50 + i * 250, width: 500, height: 150 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: 600, height: 800, systems });
    if (complete) {
      doc.detection.finish(1, 'done', { pageIndex: 1, width: 600, height: 800, systems });
    }
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const button = (label: string) => root.querySelector<HTMLElement>(`app-bottom-bar button[aria-label="${label}"], app-popup-host button[aria-label="${label}"]`)!;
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

  it('SLD-017 show more and show less change the slide count and disable at the limits', async () => {
    const { fixture, button, doc } = await mount();
    const before = doc.slideCount();
    button('Higher').click();
    await fixture.whenStable();
    expect(doc.aspectRatio()).toBeLessThan(1.6); // the fake 1280x800 screen
    expect(doc.slideCount()).toBeLessThanOrEqual(before);
    button('Wider').click();
    button('Wider').click();
    await fixture.whenStable();
    expect(doc.slideCount()).toBeGreaterThanOrEqual(before);
    doc.ratioOverride.set({ landscape: TUNABLES.aspectRatio.max });
    await fixture.whenStable();
    expect(disabled(button('Wider'))).toBe(true);
    expect(disabled(button('Higher'))).toBe(false);
  });

  it('SLD-019 SLD-030 the ratio reset sits after the step buttons and is on only with an override', async () => {
    const { fixture, root, button, doc } = await mount();
    await settle();
    await fixture.whenStable();
    const labels = Array.from(root.querySelectorAll('app-bottom-bar button'), (b) => b.getAttribute('aria-label'));
    expect(labels.slice(-3)).toEqual(['Higher', 'Wider', 'Screen ratio']);
    expect(disabled(button('Screen ratio'))).toBe(true);
    button('Higher').click();
    await fixture.whenStable();
    button('Screen ratio').click();
    await fixture.whenStable();
    expect(doc.ratioOverride()).toEqual({});
    expect(doc.aspectRatio()).toBe(1.6);
  });

  it('SLD-018 zoom in, zoom out and reset drive the slide view and their enabled state', async () => {
    const { fixture, root, button, doc } = await mount();
    await settle();
    await fixture.whenStable();
    expect(disabled(button('Zoom out'))).toBe(true);
    expect(disabled(button('Fit page'))).toBe(true);
    button('Zoom in').click();
    await fixture.whenStable();
    expect(doc.slideView().zoom).toBeCloseTo(TUNABLES.zoom.buttonStep);
    expect(disabled(button('Zoom out'))).toBe(false);
    expect(root.querySelector('app-slide-view [data-testid="slide"]')).not.toBeNull();
    button('Fit page').click();
    await fixture.whenStable();
    expect(doc.slideView().zoom).toBe(1);
  });

  it('UIX-035 UIX-036 UIX-040 SLD-019 SLD-030 the More menu stands at its button, holds the three slide-ratio buttons only, and is there in the compact annotation layout only', async () => {
    size = { width: 300, height: 400 };
    const { fixture, button } = await mount();
    button('More').click();
    await fixture.whenStable();
    const menu = overlayRoot().querySelector<HTMLElement>('[data-testid="more-menu"]')!;
    expect(menu.hasAttribute('data-popup')).toBe(true);
    expect(Array.from(menu.querySelectorAll('button'), (b) => b.getAttribute('aria-label'))).toEqual(['Higher', 'Wider', 'Screen ratio']);
    TestBed.inject(UiStore).setMode('organization');
    await fixture.whenStable();
    expect(button('More')).toBeNull();
    expect(overlayRoot().querySelector('[data-testid="more-menu"]')).toBeNull();
  });

  it('SLD-017 compact layouts keep the ratio buttons in the overflow menu and the slider in the indicator popup', async () => {
    size = { width: 300, height: 400 };
    const { fixture, root, button, doc } = await mount();
    expect(root.querySelector('app-bottom-bar button[aria-label="Higher"]')).toBeNull();
    button('More').click();
    await fixture.whenStable();
    expect(overlayRoot().querySelector('[data-testid="more-menu"] button[aria-label="Higher"]')).not.toBeNull();
    root.querySelector<HTMLElement>('app-bottom-bar button.indicator')!.click();
    await fixture.whenStable();
    expect(overlayRoot().querySelector<HTMLInputElement>('.cm-sheet .slider input')!.max).toBe(String(doc.slideCount()));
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
