import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { slideIndexOfEntry } from '../core';
import { addJump } from '../../testing/junction-edits';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { PDF_RENDERER } from '../ports/pdf-renderer';
import { DetectionService } from './detection.service';
import { OrgViewStore } from './org-view.store';
import { SessionStore } from './session.store';
import { fakeRenderer } from './testing/fake-renderer';
import { UiStore } from './ui.store';

const PAGES = 3;
const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const VIEW_WIDTH = 300;
const GAP = TUNABLES.rendering.orgPageGapPx;
const SCALE = VIEW_WIDTH / PAGE_WIDTH;
const PAGE_STEP = PAGE_HEIGHT * SCALE + GAP; // viewport height 400: fit-page and fit-width coincide

describe('OrgViewStore', () => {
  async function setup(viewHeight = 400) {
    TestBed.configureTestingModule({
      providers: [provideTestPorts(), { provide: PDF_RENDERER, useValue: fakeRenderer('invalid', PAGES) }],
    });
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const store = TestBed.inject(OrgViewStore);
    store.viewport.set({ width: VIEW_WIDTH, height: viewHeight });
    return { store, ui, doc: session.activeDocument()! };
  }

  it('ORG-064 the current page is the one covering the viewport center and n counts all pages', async () => {
    const { store, doc } = await setup();
    expect(store.pageCount()).toBe(PAGES);
    expect(store.currentPage()).toBe(0);
    doc.orgScroll.set({ x: 0, y: PAGE_STEP - 100 }); // center at the start of page 1 minus half a gap -> page 1
    expect(store.currentPage()).toBe(1);
    doc.orgScroll.set({ x: 0, y: 2 * PAGE_STEP });
    expect(store.currentPage()).toBe(2);
    doc.orgScroll.set({ x: 0, y: 10 * PAGE_STEP });
    expect(store.currentPage()).toBe(PAGES - 1);
  });

  it('NAV-032 next and previous scroll to the page tops and are disabled at the ends', async () => {
    const { store } = await setup();
    expect(store.canPrevious()).toBe(false);
    expect(store.canNext()).toBe(true);
    store.next();
    expect(store.scrollRequest()).toMatchObject({ top: PAGE_STEP, animate: true });
    store.goToPage(PAGES - 1, false);
    expect(store.scrollRequest()).toMatchObject({ top: 2 * PAGE_STEP, animate: false });
  });

  it('NAV-032 the buttons are disabled at the last and first page', async () => {
    const { store, doc } = await setup();
    doc.orgScroll.set({ x: 0, y: 2 * PAGE_STEP });
    expect(store.canNext()).toBe(false);
    expect(store.canPrevious()).toBe(true);
    const before = store.scrollRequest();
    store.next();
    expect(store.scrollRequest()).toBe(before);
  });

  it('NAV-028 a pan moves the content with the fingers, within the scrollable range', async () => {
    const { store, doc } = await setup(); // 300 x 400 viewport
    store.zoomIn();
    doc.orgScroll.set({ x: 20, y: 100 });
    store.panBy(5, 30);
    expect(doc.orgScroll()).toEqual({ x: 15, y: 70 });
    expect(store.scrollRequest()).toMatchObject({ left: 15, top: 70, animate: false });
    store.panBy(1000, 1000);
    expect(doc.orgScroll()).toEqual({ x: 0, y: 0 });
    store.panBy(-10_000, -10_000);
    expect(doc.orgScroll()).toEqual({ x: store.sizerWidth() - VIEW_WIDTH, y: store.sizerHeight() - 400 });
  });

  it('ORG-058 the default zoom is fit-page: the whole widest page fits the viewport', async () => {
    const { store, doc } = await setup(200); // 300 x 200 viewport, 600 x 800 pages: height decides
    expect(doc.orgZoom()).toBe(1);
    expect(store.scale()).toBeCloseTo(200 / PAGE_HEIGHT);
    expect(store.pagesWidth()).toBeCloseTo(PAGE_WIDTH * (200 / PAGE_HEIGHT));
  });

  it('ORG-058 zoom in and out step by buttonStep; the range reaches from fit-page to the largest percentage here', async () => {
    const { store, doc } = await setup(200);
    const { min, max } = store.zoomLimits();
    expect(min).toBe(1);
    // 400 % is more than zoom.max x fit-width here; fit-page is half of fit-width
    expect(max).toBeCloseTo((4 * TUNABLES.zoom.cssPxPerPt) / SCALE / 0.5);
    expect(store.canZoomOut()).toBe(false);
    store.zoomIn();
    expect(doc.orgZoom()).toBeCloseTo(TUNABLES.zoom.buttonStep);
    store.zoomOut();
    expect(doc.orgZoom()).toBe(min);
    store.zoomOut();
    expect(doc.orgZoom()).toBe(min);
    for (let i = 0; i < 40; i++) {
      store.zoomIn();
    }
    expect(doc.orgZoom()).toBe(max);
    expect(store.canZoomIn()).toBe(false);
    expect(store.scale()).toBeCloseTo(4 * TUNABLES.zoom.cssPxPerPt); // 400 %
  });

  it('ORG-001 content smaller than the viewport is centered vertically, narrower content horizontally', async () => {
    const tall = await setup(2000); // all three pages (3 * 400 + 2 gaps) fit into 2000 px
    const content = 3 * PAGE_HEIGHT * SCALE + 2 * GAP;
    expect(tall.store.sizerHeight()).toBe(2000);
    expect(tall.store.offsetY()).toBeCloseTo((2000 - content) / 2);
    expect(tall.store.sizerWidth()).toBe(VIEW_WIDTH);
  });

  it('ORG-001 pages narrower than the viewport are centered horizontally', async () => {
    const { store } = await setup(200); // fit-page: pages are 150 px wide in a 300 px viewport
    expect(store.pagesWidth()).toBeCloseTo(150);
    expect(store.sizerWidth()).toBe(VIEW_WIDTH);
    expect(store.offsetY()).toBe(0);
  });

  it('ORG-058 reset returns to fit-page and the viewport center stays anchored', async () => {
    const { store, doc } = await setup(200);
    doc.orgScroll.set({ x: 0, y: 100 });
    store.zoomIn();
    const zoom = TUNABLES.zoom.buttonStep;
    expect(doc.orgScroll().y).toBeCloseTo((100 + 100) * zoom - 100); // ((s + a) * n / o) - a with o = 1
    store.zoomReset();
    expect(doc.orgZoom()).toBe(1);
    expect(store.scale()).toBeCloseTo(200 / PAGE_HEIGHT);
  });

  it('ORG-058 fit width fills the width with the widest page and fit page returns', async () => {
    const { store, doc } = await setup(200);
    store.zoomFitWidth();
    expect(store.pagesWidth()).toBeCloseTo(VIEW_WIDTH);
    expect(doc.orgZoom()).toBeCloseTo(2);
    store.zoomReset();
    expect(doc.orgZoom()).toBe(1);
  });

  it('ORG-058 a percentage shows the page at that share of its real size', async () => {
    const { store } = await setup(200);
    for (const percent of TUNABLES.zoom.percentages) {
      store.zoomToPercent(percent);
      expect(store.scale()).toBeCloseTo((percent / 100) * TUNABLES.zoom.cssPxPerPt);
      expect(store.zoomPercent()).toBe(percent);
    }
  });

  it('ORG-058 on a large viewport the range reaches down to the smallest percentage', async () => {
    const { store } = await setup(4000); // fit-page = fit-width = 0.5 of 300 px
    store.viewport.set({ width: 1200, height: 4000 }); // fit-page = fit-width = 2, far above 50 %
    store.zoomToPercent(50);
    expect(store.zoomPercent()).toBe(50);
    expect(store.canZoomOut()).toBe(false);
  });

  it('ORG-048 a restored zoom is kept within the limits of the window before the position is applied', async () => {
    const { store, doc } = await setup(200);
    doc.orgZoom.set(1000);
    doc.orgRestore.set({ page: 1, offset: 0 });
    TestBed.tick();
    expect(doc.orgZoom()).toBe(store.zoomLimits().max);
    expect(doc.orgScroll().y).toBeCloseTo(store.layout()[1]!.top);
    expect(doc.orgRestore()).toBeNull();
  });

  it('ORG-050 where several pages fit above the middle, next and previous move one page from the top and skip none', async () => {
    const { store, doc } = await setup(900); // pages 400 high: the page in the middle is already the second one
    expect(store.currentPage()).toBe(1);
    expect(store.canPrevious()).toBe(false);
    store.next();
    expect(store.scrollRequest()).toMatchObject({ top: PAGE_STEP });
    const end = store.sizerHeight() - 900; // where the browser stops
    doc.orgScroll.set({ x: 0, y: end });
    expect(store.canNext()).toBe(false);
    expect(store.canPrevious()).toBe(true);
    store.previous();
    expect(store.scrollRequest()).toMatchObject({ top: 0 });
  });

  it('NAV-032 a page higher than the view is stepped through one screen at a time, across page breaks, up to the ends', async () => {
    const { store, doc } = await setup(400);
    doc.orgZoom.set(store.zoomLimits().max);
    const view = 400;
    const max = store.sizerHeight() - view;
    expect(store.layout()[0]!.height).toBeGreaterThan(view);
    expect(store.canPrevious()).toBe(false);
    let y = 0;
    while (store.canNext()) {
      store.next();
      const top = Math.min(y + view, max);
      expect(store.scrollRequest()!.top).toBeCloseTo(top);
      y = top;
      doc.orgScroll.set({ x: 7, y });
      TestBed.tick();
    }
    expect(y).toBeCloseTo(max);
    store.previous();
    expect(store.scrollRequest()!.top).toBeCloseTo(max - view);
    expect(store.scrollRequest()!.left).toBeUndefined();
  });

  it('NAV-032 a press while the view still moves counts from where it is heading; after a move by hand it counts from the view', async () => {
    const { store, doc } = await setup(400);
    doc.orgZoom.set(store.zoomLimits().max);
    store.next();
    doc.orgScroll.set({ x: 0, y: 150 }); // on the way
    TestBed.tick();
    store.next();
    expect(store.scrollRequest()!.top).toBeCloseTo(800);
    doc.orgScroll.set({ x: 0, y: 800 });
    TestBed.tick();
    doc.orgScroll.set({ x: 0, y: 500 }); // by hand
    TestBed.tick();
    store.next();
    expect(store.scrollRequest()!.top).toBeCloseTo(900);
  });

  it('UIX-067 ORG-056 leaving full screen mode the first system of the current slide is at the top of the view', async () => {
    const { store, ui, doc } = await setup(200);
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(PAGES);
    const systems = [100, 500].map((y) => ({ x: 50, y, width: 400, height: 100 }));
    for (let page = 0; page < PAGES; page++) {
      doc.detection.finish(page, 'done', { pageIndex: page, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    }
    ui.setMode('presentation');
    TestBed.tick();
    doc.goToSlide(doc.slideCount() - 2);
    const slide = doc.slides()[doc.currentSlideIndex()]!;
    const region = slide.regions[0]!;
    ui.setMode('organization');
    TestBed.tick();
    expect(doc.orgRestore()).not.toBeNull(); // the viewer has not measured itself yet
    store.viewport.set({ width: VIEW_WIDTH, height: 200 });
    TestBed.tick();
    const scale = Math.min(VIEW_WIDTH / slide.width, 200 / slide.height);
    expect(store.scale()).toBeCloseTo(scale);
    expect(store.scrollRequest()!.top).toBeCloseTo(store.layout()[region.pageIndex]!.top + region.area.y * scale);
    expect(store.scrollRequest()!.left).toBe(0);
    expect(doc.orgRestore()).toBeNull();
  });

  /** Three pages of two systems, shown in full screen mode on slide `slide`, then as pages. */
  async function inOrganizationFrom(slide: number) {
    const context = await setup(200);
    const { store, ui, doc } = context;
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(PAGES);
    const systems = [100, 500].map((y) => ({ x: 50, y, width: 400, height: 100 }));
    for (let page = 0; page < PAGES; page++) {
      doc.detection.finish(page, 'done', { pageIndex: page, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    }
    ui.setMode('presentation');
    TestBed.tick();
    doc.goToSlide(slide);
    ui.setMode('organization');
    TestBed.tick();
    store.viewport.set({ width: VIEW_WIDTH, height: 200 });
    TestBed.tick();
    /** Scrolls so that system `n` (1-based) is the first one in view. */
    const scrollToSystem = (n: number) => {
      const system = doc.systems()[n - 1]!;
      const top = store.layout()[system.pageIndex]!.top + store.offsetY() + system.box.y * store.scale();
      doc.orgScroll.set({ x: 0, y: top });
      TestBed.tick();
    };
    const leave = () => {
      ui.setMode('presentation');
      TestBed.tick();
      return doc.slides()[doc.currentSlideIndex()]!;
    };
    return { ...context, scrollToSystem, leave };
  }

  it('ORG-056 a slide narrower than the page is not zoomed past fit-width', async () => {
    const { store, ui, doc } = await setup(600);
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(PAGES);
    const systems = [{ x: 100, y: 100, width: 400, height: 100 }];
    for (let page = 0; page < PAGES; page++) {
      doc.detection.finish(page, 'done', { pageIndex: page, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    }
    doc.ratioOverride.set({ landscape: 4, portrait: 4 }); // flat slides, one system each
    ui.setMode('presentation');
    TestBed.tick();
    doc.goToSlide(1);
    const slide = doc.slides()[1]!;
    ui.setMode('organization');
    TestBed.tick();
    store.viewport.set({ width: VIEW_WIDTH, height: 600 });
    TestBed.tick();
    expect(Math.min(VIEW_WIDTH / slide.width, 600 / slide.height)).toBeGreaterThan(SCALE); // fitted alone, it would zoom further
    expect(store.scale()).toBeCloseTo(SCALE);
  });

  it('ORG-056 a view that gets narrower right after still shows the whole width, and the slide stays', async () => {
    const { store, doc, leave } = await inOrganizationFrom(3);
    store.viewport.set({ width: VIEW_WIDTH / 2, height: 600 }); // counted from fit-page, the old zoom would be too wide here
    TestBed.tick();
    expect(store.pagesWidth()).toBeLessThanOrEqual(VIEW_WIDTH / 2 + 1e-6);
    leave();
    expect(doc.currentSlideIndex()).toBe(3);
  });

  it('ORG-056 a zoom of the user stays when the view changes its size', async () => {
    const { store, doc } = await inOrganizationFrom(3);
    store.zoomIn();
    store.zoomIn();
    TestBed.tick();
    const zoom = doc.orgZoom();
    store.viewport.set({ width: VIEW_WIDTH / 2, height: 600 });
    TestBed.tick();
    expect(doc.orgZoom()).toBe(zoom);
  });

  const firstSlideWith = (doc: Awaited<ReturnType<typeof inOrganizationFrom>>['doc'], system: number) =>
    slideIndexOfEntry(doc.slides(), doc.playingOrder().entries.indexOf(system));

  it('ORG-057 after scrolling, full screen mode shows the first slide with the first system in view', async () => {
    const { doc, scrollToSystem, leave } = await inOrganizationFrom(0);
    scrollToSystem(5);
    leave();
    expect(doc.currentSlideIndex()).toBe(firstSlideWith(doc, 5));
    expect(doc.currentSlideIndex()).toBeGreaterThan(0);
  });

  it('ORG-056 ORG-057 a small scroll after returning keeps the slide: nothing before it is in view', async () => {
    for (const slide of [1, 2, 3]) {
      const { doc, leave } = await inOrganizationFrom(slide);
      doc.orgScroll.set({ x: 0, y: doc.orgScroll().y + 5 });
      TestBed.tick();
      leave();
      expect(doc.currentSlideIndex()).toBe(slide);
      TestBed.resetTestingModule();
    }
  });

  it('ORG-057 at the end of the document, where its first system cannot reach the top, the slide on display stays while that is in view', async () => {
    const { store, doc, leave } = await inOrganizationFrom(0);
    const last = doc.slideCount() - 1;
    doc.goToSlide(last);
    store.viewport.set({ width: VIEW_WIDTH, height: 600 }); // a view that also shows what is played before the last slide
    TestBed.tick();
    const end = Math.max(0, store.sizerHeight() - 600);
    doc.orgScroll.set({ x: 0, y: end }); // as far as the pages go
    TestBed.tick();
    const first = doc.systems()[doc.playingOrder().entries[doc.slides()[last]!.entryStart]! - 1]!;
    expect(store.layout()[first.pageIndex]!.top + first.box.y * store.scale()).toBeGreaterThan(end);
    leave();
    expect(doc.currentSlideIndex()).toBe(last);
  });

  it('ORG-057 the slide on display stays where it holds the first system in view, also in a repeat', async () => {
    const { doc, scrollToSystem, leave } = await inOrganizationFrom(0);
    addJump(doc, { origin: 6, target: 0, pass: 1 }); // from the end of the sixth system back to the first: all six twice
    const holdsFirst = ({ entryStart, entryEnd }: { entryStart: number; entryEnd: number }) => doc.playingOrder().entries.slice(entryStart, entryEnd + 1).includes(1);
    const again = doc.slides().findIndex((s, i) => i > firstSlideWith(doc, 1) && holdsFirst(s));
    expect(again).toBeGreaterThan(0);
    doc.goToSlide(again);
    scrollToSystem(1);
    leave();
    expect(doc.currentSlideIndex()).toBe(again);
  });

  it('ORG-057 an untouched organization view keeps the slide', async () => {
    const { doc, leave } = await inOrganizationFrom(2);
    leave();
    expect(doc.currentSlideIndex()).toBe(2);
  });

  /** Enters full screen mode and returns to the pages, without turning a slide. */
  function thereAndBack({ ui, store }: Awaited<ReturnType<typeof inOrganizationFrom>>): void {
    ui.setMode('presentation');
    TestBed.tick();
    ui.setMode('organization');
    TestBed.tick();
    store.viewport.set({ width: VIEW_WIDTH, height: 200 });
    TestBed.tick();
  }

  it('ORG-056 without a slide turn the pages come back to exactly the place that was left', async () => {
    const context = await inOrganizationFrom(0);
    context.doc.orgScroll.set({ x: 0, y: 130 }); // between two systems
    TestBed.tick();
    thereAndBack(context);
    expect(context.doc.orgScroll().y).toBeCloseTo(130);
    expect(context.doc.orgZoom()).toBe(1);
  });

  it('ORG-056 a view that changes its height right after goes to the slide again', async () => {
    const { store, doc } = await inOrganizationFrom(3);
    store.viewport.set({ width: VIEW_WIDTH, height: 150 }); // counted from fit-page the pages shrink with it
    TestBed.tick();
    const region = doc.slides()[3]!.regions[0]!;
    expect(doc.orgScroll().y).toBeCloseTo(store.layout()[region.pageIndex]!.top + region.area.y * store.scale());
  });

  it('ORG-057 a view past the pages that already have slides takes the closest system that has one', async () => {
    const { doc, ui } = await setup(200);
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(PAGES);
    const systems = [100, 500].map((y) => ({ x: 50, y, width: 400, height: 100 }));
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems });
    doc.ratioOverride.set({ landscape: 4, portrait: 4 }); // one system to a slide
    TestBed.tick();
    expect(doc.slideCount()).toBe(2);
    doc.orgScroll.set({ x: 0, y: 2 * (PAGE_HEIGHT * (200 / PAGE_HEIGHT) + GAP) }); // the third page, not detected yet
    TestBed.tick();
    ui.setMode('presentation');
    TestBed.tick();
    expect(doc.currentSlideIndex()).toBe(1); // the last system of the detected page, which is the second slide
  });

  it('ORG-057 the position becomes the system in view also within the slide on display, so that a new slide plan keeps it', async () => {
    const { doc, scrollToSystem, leave } = await inOrganizationFrom(0);
    doc.ratioOverride.set({ landscape: 0.5, portrait: 0.5 }); // two systems to a slide
    TestBed.tick();
    expect(doc.slides()[0]!.entryEnd).toBeGreaterThan(0);
    scrollToSystem(2);
    leave();
    expect([doc.currentSlideIndex(), doc.position().system]).toEqual([0, 2]);
  });

  it('ORG-006 page navigation does not change the zoom', async () => {
    const { store, doc } = await setup(200);
    store.zoomIn();
    const zoom = doc.orgZoom();
    store.next();
    store.goToPage(2, false);
    expect(doc.orgZoom()).toBe(zoom);
  });

  it('ORG-006 the controls do nothing outside organization mode', async () => {
    const { store, ui, doc } = await setup(200);
    ui.setMode('presentation');
    store.zoomIn();
    store.next();
    expect(doc.orgZoom()).toBe(1);
    expect(store.scrollRequest()).toBeNull();
    expect(store.canZoomIn()).toBe(false);
  });

  it('NAV-013 zooming around an anchor keeps the content under it in place', async () => {
    const { store, doc } = await setup();
    store.zoomAt(2, { x: 100, y: 50 });
    expect(doc.orgZoom()).toBe(2);
    expect(doc.orgScroll()).toEqual({ x: 100, y: 50 }); // (0 + anchor) * 2 - anchor
  });

  it('NAV-016 a double tap toggles between fit-width and doubleTapZoomFactor x fit-width', async () => {
    const { store, doc } = await setup(); // viewport height 400: fit-page = fit-width, zoom value 1
    store.toggleDoubleTapZoom({ x: 0, y: 0 });
    expect(doc.orgZoom()).toBe(TUNABLES.gestures.doubleTapZoomFactor);
    store.toggleDoubleTapZoom({ x: 0, y: 0 });
    expect(doc.orgZoom()).toBe(1);
  });

  it('NAV-016 with a short viewport the first double tap goes from fit-page to the zoomed width', async () => {
    const shortHeight = 200;
    const { store, doc } = await setup(shortHeight);
    const fitPageOverFitWidth = shortHeight / PAGE_HEIGHT / SCALE; // zoom value 1 is fit-page, i.e. this much of fit-width
    store.toggleDoubleTapZoom({ x: 0, y: 0 });
    expect(doc.orgZoom()).toBeCloseTo(TUNABLES.gestures.doubleTapZoomFactor / fitPageOverFitWidth, 6);
  });
});
