import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { DetectionService } from '../../state/detection.service';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { PopupHost } from '../shell/popup-host';
import { ToolArea } from '../shell/tool-area';
import { DetectionChoice } from './detection-choice';
import { DetectionParamsPopup } from './detection-params-popup';
import { POPUP_DETECTION_CHOICE, POPUP_DETECTION_PARAMS } from './detection-popups';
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

  it('DET-025 a short click opens the choice and a second one closes it', async () => {
    const { ui } = await openDocument();
    const { fixture, root } = await render(DetectionTool);
    const button = root.querySelector('button')!;
    button.click();
    await fixture.whenStable();
    expect(ui.popup()?.id).toBe(POPUP_DETECTION_CHOICE);
    button.click();
    expect(ui.popup()).toBeNull();
  });

  it('ORG-044 ORG-045 pressing detection deactivates the active tool and drops a half-defined jump', async () => {
    const { ui } = await openDocument();
    const { fixture, root } = await render(DetectionTool);
    ui.setOrgTool('jump');
    ui.startPicking({ from: { pageIndex: 0, system: 1 } });
    root.querySelector('button')!.click();
    await fixture.whenStable();
    expect(ui.orgTool()).toBeNull();
    expect(ui.pendingJump()).toBeNull();
    expect(ui.popup()?.id).toBe(POPUP_DETECTION_CHOICE);
  });

  const disabledIn = (root: HTMLElement) =>
    Object.fromEntries([...root.querySelectorAll('button')].map((b) => [b.dataset['testid'], b.getAttribute('aria-disabled') === 'true']));

  it('DET-025 DET-038 during a run the choice opens with only cancel active, and follows the end of the run', async () => {
    const { doc, ui } = await openDocument();
    doc.detection.setState(1, 'running');
    const tool = await render(DetectionTool);
    tool.root.querySelector('button')!.click();
    expect(ui.popup()?.id).toBe(POPUP_DETECTION_CHOICE);
    const { root, fixture } = await render(DetectionChoice);
    TestBed.inject(OrgViewStore).viewport.set({ width: 300, height: 400 });
    await fixture.whenStable();
    expect(disabledIn(root)).toEqual({ 'detect-page': true, 'detect-all': true, 'detect-cancel': false });
    doc.detection.finish(1, 'done', { pageIndex: 1, ...PAGE, systems: [] });
    await fixture.whenStable();
    expect(disabledIn(root)).toEqual({ 'detect-page': false, 'detect-all': false, 'detect-cancel': true });
  });

  it('DET-038 cancel cancels the running detection at once and closes the choice', async () => {
    const { doc, ui } = await openDocument();
    doc.detection.setState(1, 'running');
    const cancel = vi.spyOn(TestBed.inject(DetectionService), 'cancel').mockImplementation(() => undefined);
    ui.openPopup(POPUP_DETECTION_CHOICE);
    const { find } = await render(DetectionChoice);
    find('detect-cancel')!.click();
    expect(cancel.mock.calls).toEqual([[doc]]);
    expect(ui.popup()).toBeNull();
  });

  it('DET-030 a long press opens the parameters, also during a run, and drops a change not yet run', async () => {
    const { doc, ui } = await openDocument();
    vi.useFakeTimers();
    try {
      doc.detection.setState(1, 'running');
      doc.paramsEdit.set({ pageIndex: 0, params: OWN });
      const fixture = TestBed.createComponent(DetectionTool);
      fixture.detectChanges();
      const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
      button.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
      button.click(); // the click that ends the long press is no tap
      expect(ui.popup()?.id).toBe(POPUP_DETECTION_PARAMS);
      expect(doc.paramsEdit()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('DET-025 the choice offers the current page, then all pages, then cancel, icons only', async () => {
    const { doc, ui, rerun } = await openDocument();
    for (const [testId, calls] of [['detect-all', [[doc, 'all', 0]]], ['detect-page', [[doc, 'page', 0]]]] as const) {
      rerun.mockClear();
      ui.openPopup(POPUP_DETECTION_CHOICE);
      const { find, root, fixture } = await render(DetectionChoice);
      TestBed.inject(OrgViewStore).viewport.set({ width: 300, height: 400 });
      await fixture.whenStable();
      expect(root.textContent!.trim()).toBe('');
      expect([...root.querySelectorAll('button')].map((b) => b.dataset['testid'])).toEqual(['detect-page', 'detect-all', 'detect-cancel']);
      expect(find('detect-cancel')!.getAttribute('aria-disabled')).toBe('true');
      find(testId)!.click();
      expect(rerun.mock.calls).toEqual(calls);
      expect(ui.popup()).toBeNull();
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

  it('DET-030 UIX-013 Escape in a field and the Back command close the popup', async () => {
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

  it('DET-025 DET-030 expanded: one tool in the strip, no level buttons, and the popups beside it', async () => {
    const { ui } = await openDocument();
    const { fixture, root, find } = await render(ToolArea);
    expect(root.querySelectorAll('app-detection-tool')).toHaveLength(1);
    expect(root.querySelector('button[aria-pressed="true"]')).toBeNull();
    for (const [id, content] of [[POPUP_DETECTION_CHOICE, 'detection-choice'], [POPUP_DETECTION_PARAMS, 'detection-params']] as const) {
      ui.openPopup(id);
      await fixture.whenStable();
      expect(find('detection-panel')!.querySelector(`[data-testid="${content}"]`)).not.toBeNull();
      expect(find('detection-panel')!.hasAttribute('data-popup')).toBe(true);
    }
  });

  it('DET-025 DET-030 compact: the organization sheet holds the tool and the popups are sheets', async () => {
    const { ui } = await openDocument();
    ui.setViewport(NARROW.width, NARROW.height);
    const { fixture, root } = await render(PopupHost);
    ui.openPopup('org');
    await fixture.whenStable();
    expect(root.querySelector('.popup.sheet app-detection-tool')).not.toBeNull();
    for (const [id, selector] of [[POPUP_DETECTION_CHOICE, 'app-detection-choice'], [POPUP_DETECTION_PARAMS, 'app-detection-params-popup']] as const) {
      ui.openPopup(id);
      await fixture.whenStable();
      expect(root.querySelector(`.popup.sheet ${selector}`)).not.toBeNull();
    }
    ui.setViewport(WIDE.width, WIDE.height);
    await fixture.whenStable();
    expect(root.querySelector('.popup')).toBeNull();
  });
});
