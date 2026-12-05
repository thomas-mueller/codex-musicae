import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { DetectionRun } from '../../state/detection-run';
import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { PopupHost } from '../shell/popup-host';
import { ToolArea } from '../shell/tool-area';
import { DetectionParamsPopup } from './detection-params-popup';
import { POPUP_DETECTION_PARAMS } from './detection-popups';
import { DetectionTool } from './detection-tool';

const WIDE = { width: TUNABLES.layout.compactMaxWidthPx + 100, height: TUNABLES.layout.compactMaxHeightPx + 100 };
const NARROW = { width: TUNABLES.layout.compactMaxWidthPx - 1, height: TUNABLES.layout.compactMaxHeightPx - 1 };
const PAGE = { width: 600, height: 800 };
const DEFAULTS = TUNABLES.detection.defaultParams;
const OWN = { ...DEFAULTS, dpi: 200, maxSystemHeight: 0.5 };
const KEYS = ['minSystemWidth', 'maxSystemWidth', 'minSystemHeight', 'maxSystemHeight', 'dpi'] as const;
/** A parameter set as the popup shows it: the sizes in percent of the page. */
const shown = (params: typeof DEFAULTS | Record<(typeof KEYS)[number], number>) =>
  Object.fromEntries(KEYS.map((key) => [key, key === 'dpi' ? params[key] : Math.round(params[key] * 100)]));

describe('detection tool', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }] }),
  );

  /** An open file in organization mode with two finished pages. */
  async function openDocument() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    ui.setViewport(WIDE.width, WIDE.height);
    await new Promise((resolve) => setTimeout(resolve, 10)); // a started detection settles before its results are faked
    TestBed.inject(DetectionService).stop(doc);
    doc.detection.reset(2);
    for (const pageIndex of [0, 1]) {
      doc.detection.finish(pageIndex, 'done', { pageIndex, ...PAGE, systems: [] });
    }
    const rerun = vi.spyOn(TestBed.inject(DetectionService), 'rerun').mockImplementation(() => undefined);
    return { doc, ui, rerun, view: TestBed.inject(OrgViewStore) };
  }

  async function render<T>(component: Type<T>) {
    const fixture = TestBed.createComponent(component);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    return { fixture, root, find: (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`) };
  }

  async function paramsPopup() {
    const popup = await render(DetectionParamsPopup);
    const input = (key: string) => popup.find(`param-${key}`) as HTMLInputElement;
    const values = () => Object.fromEntries(KEYS.map((key) => [key, Number(input(key).value)]));
    const button = (key: string, which: 'minus' | 'plus') => popup.find(`param-${key}-${which}`) as HTMLButtonElement;
    const press = async (key: string, which: 'minus' | 'plus') => {
      button(key, which).click();
      await popup.fixture.whenStable();
    };
    const type = async (key: string, value: string) => {
      input(key).value = value;
      input(key).dispatchEvent(new Event('change'));
      await popup.fixture.whenStable();
    };
    return { ...popup, input, values, type, button, press };
  }

  /** The two tools with a page under the viewer; `button` is the native one of a scope. */
  async function tools() {
    const rendered = await render(DetectionTool);
    TestBed.inject(OrgViewStore).viewport.set({ width: 300, height: 400 });
    await rendered.fixture.whenStable();
    const button = (scope: 'page' | 'all') => rendered.find(`detect-${scope}`)!.querySelector('button')!;
    const disabled = () => ({ page: button('page').getAttribute('aria-disabled') === 'true', all: button('all').getAttribute('aria-disabled') === 'true' });
    const crossed = () => [...rendered.root.querySelectorAll('.crossed')].map((face) => face.closest<HTMLElement>('[data-testid]')!.dataset['testid']);
    return { ...rendered, button, disabled, crossed };
  }

  it('DET-039 two tools, the current page then all pages, icons only', async () => {
    await openDocument();
    const { root, button } = await tools();
    expect(root.textContent!.trim()).toBe('');
    expect([...root.querySelectorAll<HTMLElement>('[data-testid]')].map((tool) => tool.dataset['testid'])).toEqual(['detect-page', 'detect-all']);
    expect([button('page').getAttribute('aria-label'), button('all').getAttribute('aria-label')]).toEqual([translate('a11y.detectPage'), translate('a11y.detectAll')]);
  });

  it('DET-039 a short click detects its scope at once and closes an open popup', async () => {
    const { doc, ui, rerun } = await openDocument();
    const { button } = await tools();
    for (const scope of ['page', 'all'] as const) {
      rerun.mockClear();
      ui.openPopup(POPUP_DETECTION_PARAMS);
      button(scope).click();
      expect(rerun.mock.calls).toEqual([[doc, scope, 0]]);
      expect(ui.popup()).toBeNull();
    }
  });

  it('ORG-044 ORG-045 pressing detection deactivates the active tool and drops a half-defined jump', async () => {
    const { ui } = await openDocument();
    const { button } = await tools();
    ui.setOrgTool('jump');
    ui.startPicking({ from: { pageIndex: 0, system: 1 } });
    button('page').click();
    expect(ui.orgTool()).toBeNull();
    expect(ui.pendingJump()).toBeNull();
  });

  it('DET-038 DET-039 during a first detection only the tool for all pages is active and crossed out, until the run ends', async () => {
    const { doc, rerun } = await openDocument();
    doc.detection.setState(1, 'running');
    const cancel = vi.spyOn(TestBed.inject(DetectionService), 'cancel').mockImplementation(() => undefined);
    const { fixture, button, disabled, crossed } = await tools();
    expect(disabled()).toEqual({ page: true, all: false });
    expect(crossed()).toEqual(['detect-all']);
    expect(button('all').getAttribute('aria-label')).toBe(translate('a11y.detectCancel'));
    button('page').click();
    button('all').click();
    expect(cancel.mock.calls).toEqual([[doc]]);
    expect(rerun).not.toHaveBeenCalled();
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: [] });
    await fixture.whenStable();
    expect(disabled()).toEqual({ page: false, all: false });
    expect(crossed()).toEqual([]);
  });

  it('DET-038 DET-039 during a rerun of one page its tool is the one that cancels', async () => {
    const { doc } = await openDocument();
    const candidate = new DetectionRun();
    candidate.seedForPage(doc.detection, 0);
    doc.candidate.set(candidate);
    const { disabled, crossed } = await tools();
    expect(disabled()).toEqual({ page: false, all: true });
    expect(crossed()).toEqual(['detect-page']);
  });

  it('DET-030 DET-039 a long press on either tool opens the parameters, also during a run, and drops a change not yet run', async () => {
    const { doc, ui, rerun } = await openDocument();
    const { fixture, find } = await tools();
    vi.useFakeTimers();
    try {
      doc.detection.setState(1, 'running');
      for (const scope of ['page', 'all']) {
        ui.closePopup();
        doc.paramsEdit.set({ pageIndex: 0, params: OWN });
        fixture.detectChanges();
        const button = find(`detect-${scope}`)!.querySelector('button')!;
        button.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
        vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
        button.click(); // the click that ends the long press is no tap
        expect(ui.popup()?.id).toBe(POPUP_DETECTION_PARAMS);
        expect(doc.paramsEdit()).toBeNull();
      }
      expect(rerun).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('DET-030 DET-033 the popup holds exactly the five parameters', async () => {
    await openDocument();
    const { root, values } = await paramsPopup();
    expect([...root.querySelectorAll('input')].map((i) => i.dataset['testid'])).toEqual(KEYS.map((key) => `param-${key}`));
    expect(values()).toEqual(shown(DEFAULTS));
  });

  it('DET-030 each parameter has a short text, its unit and its own − and + button', async () => {
    await openDocument();
    const { root, button } = await paramsPopup();
    expect([...root.querySelectorAll('.name')].map((name) => name.textContent!.trim())).toEqual([
      'Min. system width', 'Max. system width', 'Min. system height', 'Max. system height', 'Resolution',
    ]);
    expect([...root.querySelectorAll('.unit')].map((unit) => unit.textContent)).toEqual(['%', '%', '%', '%', 'DPI']);
    for (const key of KEYS) {
      expect(button(key, 'minus')).not.toBeNull();
      expect(button(key, 'plus')).not.toBeNull();
    }
  });

  it('DET-030 − and + change a size by 5 % and the resolution by 10 dpi, and are disabled at the limits', async () => {
    const { doc } = await openDocument();
    const { press, values, button } = await paramsPopup();
    const disabled = (key: (typeof KEYS)[number], which: 'minus' | 'plus') => button(key, which).getAttribute('aria-disabled') === 'true';
    expect(disabled('maxSystemWidth', 'plus')).toBe(true);
    expect(disabled('minSystemHeight', 'minus')).toBe(true);
    await press('maxSystemWidth', 'plus');
    expect(doc.paramsEdit()).toBeNull();
    await press('minSystemWidth', 'plus');
    await press('maxSystemHeight', 'minus');
    await press('dpi', 'plus');
    expect(values()).toMatchObject({ minSystemWidth: 55, maxSystemHeight: 95, dpi: DEFAULTS.dpi + 10 });
    expect(doc.paramsEdit()!.params).toEqual({ ...DEFAULTS, minSystemWidth: 0.55, maxSystemHeight: 0.95, dpi: DEFAULTS.dpi + 10 });
    expect(disabled('maxSystemWidth', 'plus')).toBe(true);
  });

  it('DET-030 SAV-019 it opens with the values that produced the current page', async () => {
    const { doc } = await openDocument();
    doc.detection.setOwnParams(0, OWN);
    const { values } = await paramsPopup();
    expect(values()).toEqual(shown(OWN));
  });

  it('DET-030 a change is kept for the next rerun, moved into its range and followed by its partner', async () => {
    const { doc } = await openDocument();
    const { type, input, values } = await paramsPopup();
    await type('dpi', '1000');
    expect(input('dpi').value).toBe('300');
    await type('maxSystemWidth', '32'); // between two steps of the buttons
    expect(values()).toMatchObject({ minSystemWidth: 32, maxSystemWidth: 32 });
    expect(doc.paramsEdit()).toEqual({ pageIndex: 0, params: { ...DEFAULTS, dpi: 300, minSystemWidth: 0.32, maxSystemWidth: 0.32 } });
  });

  it('DET-030 any whole number can be typed, and − and + go on from it to the next step', async () => {
    const { doc } = await openDocument();
    const { type, press, values } = await paramsPopup();
    await type('dpi', '173');
    await type('minSystemWidth', '52');
    expect(values()).toMatchObject({ dpi: 173, minSystemWidth: 52 });
    expect(doc.paramsEdit()!.params).toEqual({ ...DEFAULTS, dpi: 173, minSystemWidth: 0.52 });
    await press('dpi', 'plus');
    await press('minSystemWidth', 'minus');
    expect(values()).toMatchObject({ dpi: 180, minSystemWidth: 50 });
  });

  it('DET-030 an empty field or an unchanged value is no change', async () => {
    const { doc } = await openDocument();
    const { type, input } = await paramsPopup();
    await type('dpi', '');
    await type('maxSystemWidth', '100');
    expect(doc.paramsEdit()).toBeNull();
    expect(input('dpi').value).toBe(String(DEFAULTS.dpi));
  });

  it('DET-030 moving to another page drops a change not yet run', async () => {
    const { doc, view } = await openDocument();
    view.viewport.set({ width: 300, height: 400 });
    TestBed.tick();
    doc.paramsEdit.set({ pageIndex: view.currentPage(), params: OWN });
    TestBed.tick();
    expect(doc.paramsEdit()).not.toBeNull();
    doc.orgScroll.set({ x: 0, y: view.layout()[1]!.top + view.layout()[1]!.height / 2 });
    TestBed.tick();
    expect(view.currentPage()).toBe(1);
    expect(doc.paramsEdit()).toBeNull();
  });

  it('DET-030 a resized viewer, as with an on-screen keyboard, drops nothing', async () => {
    const { doc, view } = await openDocument();
    view.viewport.set({ width: 300, height: 400 });
    TestBed.tick();
    doc.paramsEdit.set({ pageIndex: view.currentPage(), params: OWN });
    view.viewport.set({ width: 300, height: 120 });
    TestBed.tick();
    expect(doc.paramsEdit()).not.toBeNull();
  });

  it('DET-030 UIX-050 Escape in a field and the Back command close the popup', async () => {
    const { ui } = await openDocument();
    const { input } = await paramsPopup();
    ui.openPopup(POPUP_DETECTION_PARAMS);
    input('dpi').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ui.popup()).toBeNull();
    ui.openPopup(POPUP_DETECTION_PARAMS);
    TestBed.inject(NavigationHandler);
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    expect(ui.popup()).toBeNull();
  });

  const inPage = (selector: string) => overlayRoot().querySelector(selector);

  it('DET-030 DET-039 expanded: the two tools in the strip, and the parameters beside them', async () => {
    const { ui } = await openDocument();
    const { fixture, root } = await render(ToolArea);
    expect(root.querySelectorAll('app-detection-tool mat-button-toggle')).toHaveLength(2);
    ui.openPopup(POPUP_DETECTION_PARAMS);
    await fixture.whenStable();
    expect(inPage('[data-testid="detection-panel"]')).toBeNull(); // no tool was pressed, so there is none to open at
    ui.closePopup();
    vi.useFakeTimers();
    try {
      root.querySelector('[data-testid="detect-all"] button')!.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    } finally {
      vi.useRealTimers();
    }
    await fixture.whenStable();
    expect(inPage('[data-testid="detection-panel"] [data-testid="detection-params"]')).not.toBeNull();
  });

  it('DET-030 DET-039 compact: the organization sheet holds the tools and the parameters are a sheet', async () => {
    const { ui } = await openDocument();
    ui.setViewport(NARROW.width, NARROW.height);
    const { fixture } = await render(PopupHost);
    ui.openPopup('org');
    await fixture.whenStable();
    expect(inPage('.cm-sheet app-detection-tool')).not.toBeNull();
    ui.openPopup(POPUP_DETECTION_PARAMS);
    await fixture.whenStable();
    expect(inPage('.cm-sheet app-detection-params-popup')).not.toBeNull();
  });
});
