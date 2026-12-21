import { TestBed } from '@angular/core/testing';

import { addJump } from '../../testing/junction-edits';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { PDF_RENDERER } from '../ports/pdf-renderer';
import { DetectionService } from './detection.service';
import { OrgViewStore } from './org-view.store';
import { SessionStore } from './session.store';
import { fakeRenderer } from './testing/fake-renderer';
import { UiStore } from './ui.store';

const PAGES = 3;
const PAGE = { width: 600, height: 800 };
const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 200;
const SYSTEMS = [100, 500].map((y) => ({ x: 50, y, width: 400, height: 100 }));

/** Three pages of two systems; the view is measured. Marks and the slide format are set by the caller. */
async function setup() {
  TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: PDF_RENDERER, useValue: fakeRenderer('invalid', PAGES) }] });
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setMode('organization');
  const session = TestBed.inject(SessionStore);
  await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
  const store = TestBed.inject(OrgViewStore);
  store.viewport.set({ width: VIEW_WIDTH, height: VIEW_HEIGHT });
  const doc = session.activeDocument()!;
  TestBed.inject(DetectionService).stop(doc);
  doc.detection.reset(PAGES);
  for (let page = 0; page < PAGES; page++) {
    doc.detection.finish(page, 'done', { pageIndex: page, width: PAGE.width, height: PAGE.height, systems: SYSTEMS });
  }
  TestBed.tick();
  const leave = () => {
    ui.setMode('presentation');
    TestBed.tick();
  };
  const enter = () => {
    ui.setMode('organization');
    TestBed.tick();
    store.viewport.set({ width: VIEW_WIDTH, height: VIEW_HEIGHT });
    TestBed.tick();
  };
  /** The top of the view that has system `n` (1-based) at its top. */
  const topOf = (n: number) => {
    const system = doc.systems()[n - 1]!;
    return store.layout()[system.pageIndex]!.top + store.offsetY() + system.box.y * store.scale();
  };
  const scrollTo = (y: number) => {
    doc.orgScroll.set({ x: 0, y });
    TestBed.tick();
  };
  return { ui, store, doc, leave, enter, topOf, scrollTo };
}

type Context = Awaited<ReturnType<typeof setup>>;

/** Two ways of cutting the same systems into slides, and a repeat. */
const FORMATS: ReadonlyArray<{ name: string; prepare: (context: Context) => void }> = [
  { name: 'one system to a slide', prepare: ({ doc }) => doc.ratioOverride.set({ landscape: 4, portrait: 4 }) },
  { name: 'two systems to a slide', prepare: ({ doc }) => doc.ratioOverride.set({ landscape: 0.5, portrait: 0.5 }) },
  {
    name: 'a repeat of the whole file',
    prepare: ({ doc }) => {
      doc.ratioOverride.set({ landscape: 4, portrait: 4 });
      addJump(doc, { origin: 6, target: 0, pass: 1 });
    },
  },
];

describe('the switch between the pages and the slides', () => {
  for (const format of FORMATS) {
    it(`ORG-056 ORG-057 ${format.name}: every slide comes back as the same slide, to the place it was left`, async () => {
      const context = await setup();
      format.prepare(context);
      TestBed.tick();
      const { doc, leave, enter } = context;
      expect(doc.slideCount()).toBeGreaterThan(1);
      for (let slide = 0; slide < doc.slideCount(); slide++) {
        leave();
        doc.goToSlide(slide);
        enter();
        const place = doc.orgScroll().y;
        leave();
        expect(doc.currentSlideIndex()).toBe(slide);
        enter();
        expect(doc.orgScroll().y).toBeCloseTo(place);
      }
    });

    it(`ORG-056 ORG-057 ${format.name}: wherever the pages are scrolled, the slide shows a system in view and the pages come back to the place`, async () => {
      const context = await setup();
      format.prepare(context);
      TestBed.tick();
      const { store, doc, leave, enter, scrollTo } = context;
      const end = store.sizerHeight() - VIEW_HEIGHT;
      for (let y = 0; y <= end; y += 17) {
        scrollTo(y);
        leave();
        const slide = doc.slides()[doc.currentSlideIndex()];
        expect(slide).toBeDefined();
        enter();
        expect(doc.orgScroll().y).toBeCloseTo(Math.min(y, end));
        leave();
        expect(doc.slides()[doc.currentSlideIndex()]).toBe(slide);
        enter();
      }
    });
  }

  it('ORG-057 a view that shows only systems that are not played takes the closest one that is', async () => {
    const { doc, leave, enter, scrollTo, topOf } = await setup();
    doc.addMark({ kind: 'start', at: { pageIndex: 1, system: 1 } }); // the first page is not played
    doc.ratioOverride.set({ landscape: 4, portrait: 4 });
    TestBed.tick();
    expect(doc.playingOrder().entries[0]).toBe(3);
    doc.goToSlide(doc.slideCount() - 1);
    scrollTo(topOf(1));
    leave();
    expect(doc.position().system).toBe(3);
    enter();
    expect(doc.currentSlideIndex()).toBe(0);
  });

  it('ORG-057 a view past the pages that have slides, with the first of them not played, takes the closest played system', async () => {
    const { doc, store, leave, scrollTo } = await setup();
    doc.addMark({ kind: 'stop', at: { pageIndex: 0, system: 2 } }); // only the first page is played
    doc.ratioOverride.set({ landscape: 4, portrait: 4 });
    TestBed.tick();
    scrollTo(store.sizerHeight());
    leave();
    expect(doc.position().system).toBe(2);
  });

  it('ORG-056 ORG-057 the same holds with the pages still being detected', async () => {
    const { doc, store, leave, enter, scrollTo } = await setup();
    doc.detection.reset(PAGES);
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE.width, height: PAGE.height, systems: SYSTEMS });
    doc.ratioOverride.set({ landscape: 4, portrait: 4 });
    TestBed.tick();
    for (const y of [0, store.sizerHeight() / 2, store.sizerHeight()]) {
      scrollTo(y);
      leave();
      expect(doc.currentSlideIndex()).toBeLessThan(doc.slideCount());
      enter();
    }
  });
});
