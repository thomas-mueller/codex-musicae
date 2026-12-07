import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { TUNABLES } from '../../config/tunables';
import type { DocumentStore } from '../state/document.store';
import { OrgViewStore } from '../state/org-view.store';
import { SlideDeadTimeStore } from '../state/slide-dead-time.store';
import { SessionStore } from '../state/session.store';
import { SlideTurnStore } from '../state/slide-turn.store';
import { UiStore } from '../state/ui.store';
import { CommandBus } from './command-bus';
import type { Command } from './command-bus';
import { NavigationHandler } from './navigation-handler';

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

async function setup(): Promise<{ doc: DocumentStore; ui: UiStore; send: (type: Command['type']) => void; dispatch: (command: Command) => void }> {
  TestBed.configureTestingModule({ providers: provideTestPorts() });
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
  // the slides turn in full screen mode; the dead time between two turns has tests of its own
  vi.spyOn(TestBed.inject(SlideDeadTimeStore), 'run').mockImplementation((turn) => turn());
  ui.setMode('presentation');
  TestBed.inject(NavigationHandler);
  const bus = TestBed.inject(CommandBus);
  return { doc, ui, send: (type) => bus.dispatch({ type } as Command), dispatch: (command) => bus.dispatch(command) };
}

describe('NavigationHandler', () => {
  it('NAV-003 Next and Previous move by slide and clamp at both ends', async () => {
    const { doc, send } = await setup();
    send('Previous');
    expect(doc.currentSlideIndex()).toBe(0);
    send('Next');
    expect(doc.currentSlideIndex()).toBe(1);
    send('Last');
    expect(doc.currentSlideIndex()).toBe(doc.slideCount() - 1);
    send('Next');
    expect(doc.currentSlideIndex()).toBe(doc.slideCount() - 1);
    send('First');
    expect(doc.currentSlideIndex()).toBe(0);
  });

  it('NAV-035 in full screen mode Next and Last animate forward, Previous and First back', async () => {
    const { doc, send } = await setup();
    const turns = TestBed.inject(SlideTurnStore);
    for (const [command, direction] of [['Next', 1], ['Last', 1], ['Previous', -1], ['First', -1]] as const) {
      send(command);
      expect(turns.take(doc, doc.currentSlideIndex())?.direction).toBe(direction);
    }
  });

  it('NAV-035 a step on the pages and a dropped trigger are not animated', async () => {
    const { doc, ui, send } = await setup();
    const turns = TestBed.inject(SlideTurnStore);
    const run = vi.spyOn(turns, 'run');
    ui.setMode('organization');
    vi.spyOn(TestBed.inject(OrgViewStore), 'next').mockImplementation(() => undefined);
    send('Next');
    ui.setMode('presentation');
    vi.spyOn(TestBed.inject(SlideDeadTimeStore), 'run').mockImplementation(() => undefined); // too soon after a change
    send('Next');
    expect(run).not.toHaveBeenCalled();
    expect(doc.currentSlideIndex()).toBe(0);
  });

  it('NAV-019 navigation moves the pages with a tool active', async () => {
    const { ui, send } = await setup();
    const next = vi.spyOn(TestBed.inject(OrgViewStore), 'next').mockImplementation(() => undefined);
    ui.setMode('organization');
    ui.setTool('pen');
    send('Next');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ANN-013 navigation commands during a stroke wait and are applied in order after it ends', async () => {
    const { doc, ui, send } = await setup();
    const slides = doc.slideCount();
    expect(slides).toBeGreaterThan(2);
    ui.strokeInProgress.set(true);
    send('Next');
    send('Next');
    send('Previous');
    expect(doc.currentSlideIndex()).toBe(0);
    ui.strokeInProgress.set(false);
    TestBed.tick();
    expect(doc.currentSlideIndex()).toBe(1); // +1 +1 -1
  });

  it('ANN-013 First and Last wait too, and the last request wins', async () => {
    const { doc, ui, send } = await setup();
    ui.strokeInProgress.set(true);
    send('Last');
    send('First');
    expect(doc.currentSlideIndex()).toBe(0);
    send('Last');
    ui.strokeInProgress.set(false);
    TestBed.tick();
    expect(doc.currentSlideIndex()).toBe(doc.slideCount() - 1);
  });

  it('NAV-032 NAV-015 organization mode moves by page and zoom persists', async () => {
    const { ui, send } = await setup();
    const org = TestBed.inject(OrgViewStore);
    const next = vi.spyOn(org, 'next').mockImplementation(() => undefined);
    const previous = vi.spyOn(org, 'previous').mockImplementation(() => undefined);
    const goToPage = vi.spyOn(org, 'goToPage').mockImplementation(() => undefined);
    ui.setMode('organization');
    send('Next');
    send('Previous');
    send('First');
    send('Last');
    expect(next).toHaveBeenCalledTimes(1);
    expect(previous).toHaveBeenCalledTimes(1);
    expect(goToPage).toHaveBeenNthCalledWith(1, 0, true);
    expect(goToPage).toHaveBeenNthCalledWith(2, org.pageCount() - 1, true);
  });

  it('NAV-036 Back closes things in priority order', async () => {
    const { ui, send } = await setup();
    ui.setMode('presentation');
    ui.openPopup('info');
    ui.select({ kind: 'jump', id: 1 });
    ui.startPicking({ from: { pageIndex: 0, system: 1 } });
    send('Back');
    expect(ui.popup()).toBeNull();
    expect(ui.pendingJump()).not.toBeNull();
    send('Back');
    expect(ui.pendingJump()).toBeNull();
    expect(ui.selection()).not.toBeNull();
    send('Back');
    expect(ui.selection()).toBeNull();
    expect(ui.mode()).toBe('presentation');
    send('Back');
    expect(ui.mode()).toBe('organization');
    send('Back');
    expect(ui.mode()).toBe('organization');
  });

  it('UIX-067 ExitPresentation returns to the pages', async () => {
    const { ui, send } = await setup();
    send('ExitPresentation');
    expect(ui.mode()).toBe('organization');
  });

  it('UIX-067 the full screen key leaves full screen mode and enters it again', async () => {
    const { ui, send } = await setup();
    ui.setMode('presentation');
    send('ToggleFullScreen');
    expect(ui.mode()).toBe('organization');
    send('ToggleFullScreen');
    expect(ui.mode()).toBe('presentation');
  });

  it('UIX-018 entering presentation clears the tool', async () => {
    const { ui } = await setup();
    ui.setViewport(1280, 800);
    ui.setMode('organization');
    ui.setTool('pen');
    ui.setMode('presentation');
    TestBed.tick();
    expect(ui.tool()).toBeNull();
  });

  const ANCHOR = { x: 150, y: 200 };

  it('NAV-028 in organization mode a pinch scrolls by the movement and zooms around the midpoint', async () => {
    const { ui, dispatch } = await setup();
    const org = TestBed.inject(OrgViewStore);
    const panBy = vi.spyOn(org, 'panBy').mockImplementation(() => undefined);
    const zoomAt = vi.spyOn(org, 'zoomAt').mockImplementation(() => undefined);
    ui.setMode('organization');
    dispatch({ type: 'Pinch', dx: 5, dy: 6, factor: 1.5, anchor: ANCHOR });
    expect(panBy).toHaveBeenCalledWith(5, 6);
    expect(zoomAt).toHaveBeenCalledWith(1.5, ANCHOR);
  });

  it('NAV-017 presentation mode ignores zoom and double-tap commands', async () => {
    const { dispatch } = await setup();
    const org = TestBed.inject(OrgViewStore);
    const zoomAt = vi.spyOn(org, 'zoomAt');
    const toggle = vi.spyOn(org, 'toggleDoubleTapZoom');
    dispatch({ type: 'ZoomBy', factor: 2, anchor: ANCHOR });
    dispatch({ type: 'Pinch', dx: 20, dy: 20, factor: 2, anchor: ANCHOR });
    dispatch({ type: 'DoubleTapZoom', anchor: ANCHOR });
    expect(zoomAt).not.toHaveBeenCalled();
    expect(toggle).not.toHaveBeenCalled();
  });

  it('NAV-013 NAV-016 organization mode zooms around the anchor and toggles on a double tap', async () => {
    const { ui, dispatch } = await setup();
    const org = TestBed.inject(OrgViewStore);
    const zoomAt = vi.spyOn(org, 'zoomAt').mockImplementation(() => undefined);
    const toggle = vi.spyOn(org, 'toggleDoubleTapZoom').mockImplementation(() => undefined);
    ui.setMode('organization');
    dispatch({ type: 'ZoomBy', factor: 1.5, anchor: ANCHOR });
    dispatch({ type: 'DoubleTapZoom', anchor: ANCHOR });
    expect(zoomAt).toHaveBeenCalledWith(1.5, ANCHOR);
    expect(toggle).toHaveBeenCalledWith(ANCHOR);
  });
});

describe('NavigationHandler and the sidenav', () => {
  const tall = TUNABLES.layout.compactMaxHeightPx + 100;

  it('NAV-036 Back closes a popup first, then the sidenav that covers the score', async () => {
    const { ui, send } = await setup();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, tall);
    ui.toggleSidenav();
    ui.openPopup('info');
    send('Back');
    expect(ui.popup()).toBeNull();
    expect(ui.sidenavOpen()).toBe(true);
    send('Back');
    expect(ui.sidenavOpen()).toBe(false);
  });

  it('NAV-036 a sidenav beside the score stays', async () => {
    const { ui, send } = await setup();
    ui.setViewport(TUNABLES.layout.sidenavWideMinWidthPx, tall);
    send('Back');
    expect(ui.sidenavOpen()).toBe(true);
  });
});

describe('NavigationHandler with the reset dialog', () => {
  it('NAV-036 UIX-023 Back closes the reset dialog first', async () => {
    const { ui, send } = await setup();
    ui.requestReset();
    send('Back');
    expect(ui.pendingReset()).toBe(false);
    expect(ui.mode()).toBe('presentation');
  });
});
