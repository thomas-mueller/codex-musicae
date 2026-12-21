import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { APP_VERSION } from '../../ports/app-version';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { nextPageView } from '../../core';
import type { PageViewBox } from '../../core';
import { DetectionService } from '../../state/detection.service';
import type { DocumentStore } from '../../state/document.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { OrganizationViewer } from './organization-viewer';
import { addJump } from '../../../testing/junction-edits';

const PAGE = { width: 600, height: 800 };
const SYSTEMS = [0, 1].map((i) => ({ x: 50, y: 100 + i * 300, width: 500, height: 100 }));

describe('OrganizationViewer page view', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(900);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] });
  });
  afterEach(() => vi.restoreAllMocks());

  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    await new Promise((resolve) => setTimeout(resolve, 10)); // a started detection settles before its results are faked
    const doc = session.activeDocument()!;
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(2);
    doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: SYSTEMS });
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: [] }); // no detection is running
    const fixture = TestBed.createComponent(OrganizationViewer);
    fixture.componentRef.setInput('document', doc);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const all = (testId: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));
    return { fixture, root, doc, all };
  }

  const box = async (fixture: { whenStable(): Promise<unknown> }, doc: DocumentStore, name: PageViewBox, checked: boolean) => {
    doc.pageView.update((view) => nextPageView(view, name, checked));
    await fixture.whenStable();
  };

  it('ORG-060 ORG-028 by default nothing is numbered or filled', async () => {
    const { all } = await mount();
    expect(all('system-label')).toHaveLength(0);
    expect(all('system-fill')).toHaveLength(0);
  });

  it('ORG-069 an unchanged view shows the system numbers while a tool of the strip is picked, and drops them with it', async () => {
    const { fixture, doc, all } = await mount();
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.toggleOrgTool('stop');
    await fixture.whenStable();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1', '2']);
    ui.toggleOrgTool('stop');
    await fixture.whenStable();
    expect(all('system-label')).toHaveLength(0);
    expect(doc.pageView().numbers).toBe('none');
  });

  it('ORG-069 an unchanged view shows the system numbers while a detection runs', async () => {
    const { fixture, doc, all } = await mount();
    doc.detection.reset(2);
    doc.detection.finish(0, 'done', { pageIndex: 0, ...PAGE, systems: SYSTEMS }); // page 1 is still waiting
    await fixture.whenStable();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1', '2']);
    expect(doc.pageView().numbers).toBe('none');
  });

  it('ORG-061 highlighted systems are filled and their numbers take their colors', async () => {
    const { fixture, doc, all } = await mount();
    const colors = () => all('system-label').map((label) => label.style.color);
    await box(fixture, doc, 'numberSystems', true);
    expect(colors()).toEqual(['', '']);
    await box(fixture, doc, 'highlightSystems', true);
    expect(all('system-fill')).toHaveLength(2);
    const [first, second] = colors();
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it('ORG-049 the size preview lies on the current page only while the parameters are open, and follows a change', async () => {
    const { fixture, doc, all } = await mount();
    const ui = TestBed.inject(UiStore);
    const preview = () => all('params-preview');
    expect(preview()).toHaveLength(0);
    ui.openPopup(POPUP_DETECTION_PARAMS);
    await fixture.whenStable();
    expect(preview()).toHaveLength(1);
    const before = preview()[0]!.getAttribute('data-shape');
    doc.paramsEdit.set({ pageIndex: 0, params: { ...TUNABLES.detection.defaultParams, maxSystemHeight: 0.4 } });
    await fixture.whenStable();
    expect(preview()[0]!.getAttribute('data-shape')).not.toBe(before);
    ui.closePopup();
    await fixture.whenStable();
    expect(preview()).toHaveLength(0);
  });

  it('ORG-060 ORG-061 the highlighted slides take the place of the system fill, and numbered they replace the system numbers', async () => {
    const { fixture, doc, all } = await mount();
    await box(fixture, doc, 'numberSystems', true);
    await box(fixture, doc, 'highlightSystems', true);
    expect([all('slide-area').length, all('system-fill').length]).toEqual([0, 2]);
    await box(fixture, doc, 'highlightSlides', true);
    expect(all('slide-area').length).toBeGreaterThan(0);
    expect(all('system-fill')).toHaveLength(0);
    expect(all('slide-number')).toHaveLength(0);
    await box(fixture, doc, 'numberSlides', true);
    expect(all('slide-number').map((number) => number.textContent)).toEqual(all('slide-area').map((area) => area.getAttribute('data-slides')));
    expect(all('system-label')).toHaveLength(0);
    // ORG-061: every slide number has the one size and weight of the tunables
    for (const number of all('slide-number')) {
      expect([number.style.fontSize, number.style.fontWeight]).toEqual([`${TUNABLES.layout.slideNumberRem}rem`, String(TUNABLES.layout.slideNumberWeight)]);
    }
    await box(fixture, doc, 'highlightSystems', true);
    expect([all('slide-area').length, all('system-fill').length, all('system-label').length]).toEqual([0, 2, 0]);
    await box(fixture, doc, 'numberSystems', true);
    expect(all('system-label')).toHaveLength(2);
  });

  it('ORG-066 a mark tool takes the highlight away while it is picked, and the box stays checked', async () => {
    const { fixture, doc, all } = await mount();
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    const pick = async () => {
      ui.toggleOrgTool('stop');
      await fixture.whenStable();
    };
    await box(fixture, doc, 'numberSystems', true);
    await box(fixture, doc, 'highlightSystems', true);
    await pick();
    expect(all('system-fill')).toHaveLength(0);
    expect(all('system-label').map((label) => label.style.color)).toEqual(['', '']);
    await pick();
    expect(all('system-fill')).toHaveLength(2);
    await box(fixture, doc, 'highlightSlides', true);
    await box(fixture, doc, 'numberSlides', true);
    await pick();
    expect([all('slide-area').length, all('slide-number').length > 0]).toEqual([0, true]);
    await pick();
    expect(all('slide-area').length).toBeGreaterThan(0);
    expect(doc.pageView().highlight).toBe('slides');
  });

  it('ORG-067 ANN-062 a drawing tool shows the clean page, takes the one-finger scrolling and leaves the boxes', async () => {
    const { fixture, root, doc, all } = await mount();
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    await box(fixture, doc, 'numberSystems', true);
    await box(fixture, doc, 'highlightSystems', true);
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    const view = doc.pageView();
    const shown = () => [all('system-fill').length, all('system-label').length, all('jump-marker').length];
    const before = shown();
    const scroller = root.querySelector('[data-testid="org-viewer"]')!;
    expect(before.every((count) => count > 0)).toBe(true);
    expect(scroller.classList).not.toContain('drawing');
    ui.toggleTool('pen');
    await fixture.whenStable();
    expect(shown()).toEqual([0, 0, 0]);
    expect(scroller.classList).toContain('drawing');
    ui.toggleTool('pen');
    await fixture.whenStable();
    expect(shown()).toEqual(before);
    expect(doc.pageView()).toBe(view);
  });

  it('ORG-063 a change of the slides per page previews the highlighted slides and leaves the boxes', async () => {
    const { fixture, doc, all } = await mount();
    const format = TestBed.inject(AspectRatioService);
    const before = doc.pageView();
    format.setPageBreak(1);
    await fixture.whenStable();
    expect([all('slide-area').length > 0, all('slide-number').length > 0, all('system-label').length]).toEqual([true, true, 0]);
    expect(doc.pageView()).toBe(before);
    format.endSlidePreview(); // as the end of its time does
    await fixture.whenStable();
    expect([all('slide-area').length, all('system-label').length]).toEqual([0, 0]);
  });

  it('ORG-065 SLD-034 without "Show marks" the pages show no mark of the user, except while a mark tool is picked; added breaks stay', async () => {
    const { fixture, doc, all } = await mount();
    doc.addMark({ kind: 'break', at: { pageIndex: 0, system: 1 } });
    await fixture.whenStable();
    const shown = () => [all('break-marker').length, all('org-bar-break-line').length];
    expect(shown()).toEqual([1, 1]);
    await box(fixture, doc, 'showMarks', false);
    expect(shown()).toEqual([0, 0]);
    TestBed.inject(UiStore).hasDocument.set(true);
    TestBed.inject(UiStore).toggleOrgTool('stop');
    await fixture.whenStable();
    expect(shown()).toEqual([1, 1]);
    TestBed.inject(UiStore).clearOrgTool();
    doc.pageBreak.set(1);
    doc.removeMark({ kind: 'break', at: { pageIndex: 0, system: 1 } });
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: SYSTEMS });
    await fixture.whenStable();
    expect(shown()).toEqual([0, 1]); // the end of page 1: a line, no chip
  });

  it('ORG-028 PLY-010 the numbers follow the playing order of the marks', async () => {
    const { fixture, doc, all } = await mount();
    await box(fixture, doc, 'numberSystems', true);
    addJump(doc, { origin: 2, target: 0, pass: 1 }); // from the end back to the start, once
    await fixture.whenStable();
    expect(all('system-label').map((label) => label.textContent)).toEqual(['1, 3', '2, 4']);
  });

  it('ORG-026 ORG-028 DET-021 a page outside the finished prefix gets neither fill nor numbers', async () => {
    const { fixture, doc, all } = await mount();
    await box(fixture, doc, 'highlightSystems', true);
    doc.detection.reset(2);
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: SYSTEMS }); // page 0 is still waiting
    await fixture.whenStable();
    expect(all('system-fill')).toHaveLength(0);
    expect(all('system-label')).toHaveLength(0);
  });
});
