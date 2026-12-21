import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { EMPTY_SYSTEM_MARKS } from '../../core';
import { SessionStore } from '../../state/session.store';
import { OrgViewStore } from '../../state/org-view.store';
import { UiStore } from '../../state/ui.store';
import type { OrgTool } from '../../state/ui.store';
import { OrganizationViewer } from './organization-viewer';
import { addJump, removeJump } from '../../../testing/junction-edits';

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 2000;
const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const SYSTEMS = [
  { x: 0, y: 100, width: PAGE_WIDTH, height: 100 },
  { x: 0, y: 300, width: PAGE_WIDTH, height: 100 },
];
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('OrganizationViewer marks and selection', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    TestBed.configureTestingModule({
      providers: [provideTestTransloco(), provideTestPorts(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  /** Page 0 has two systems (bars for junctions 0, 1, 2); page 1 stays pending. */
  async function mount() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'id-a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    doc.detection.reset(2);
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    ui.setMode('organization');
    const fixture = TestBed.createComponent(OrganizationViewer);
    fixture.componentRef.setInput('document', doc);
    await fixture.whenStable();
    await settle();
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: SYSTEMS });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const bar = (junction: number) => root.querySelectorAll<HTMLElement>('[data-testid="org-bar"]')[junction]!;
    const zones = () => Array.from(root.querySelectorAll<HTMLElement>('[data-testid="mark-zone"]'));
    const zone = (system: number, end: 'left' | 'right') =>
      root.querySelector<HTMLElement>(`[data-testid="mark-zone"][data-system="${system}"][data-end="${end}"]`);
    const chip = () => root.querySelector<HTMLElement>('[data-testid="selection-chip"]');
    const choose = async (tool: OrgTool | null) => {
      ui.setOrgTool(tool);
      await fixture.whenStable();
    };
    return { doc, ui, fixture, root, bar, zones, zone, chip, choose };
  }

  const at = (system: number) => ({ pageIndex: 0, system });
  const tap = async (fixture: { whenStable(): Promise<unknown> }, element: HTMLElement) => {
    element.click();
    await fixture.whenStable();
  };
  const back = async (fixture: { whenStable(): Promise<unknown> }) => {
    TestBed.inject(NavigationHandler);
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    await fixture.whenStable();
  };

  it('ORG-025 ORG-043 without a tool there are no ends to tap and a bar does nothing', async () => {
    const { doc, ui, fixture, bar, zones, chip } = await mount();
    expect(ui.orgTool()).toBeNull();
    expect(zones()).toHaveLength(0);
    await tap(fixture, bar(1));
    expect(ui.selection()).toBeNull();
    expect(chip()).toBeNull();
    expect(doc.systemMarks()).toBe(EMPTY_SYSTEM_MARKS);
  });

  it('MRK-018 MRK-019 MRK-020 the stop and slide break tools take the right ends of the systems', async () => {
    const { doc, fixture, bar, zones, zone, choose } = await mount();
    await choose('stop');
    expect(zones().map((z) => z.dataset['end'])).toEqual(['right', 'right']);
    const first = zone(1, 'right')!;
    const scale = TestBed.inject(OrgViewStore).scale();
    expect(parseFloat(first.style.width)).toBeCloseTo(PAGE_WIDTH * TUNABLES.marks.endZoneRatio * scale, 5);
    expect(parseFloat(first.style.left)).toBeCloseTo(PAGE_WIDTH * (1 - TUNABLES.marks.endZoneRatio) * scale, 5);
    await tap(fixture, first);
    expect(doc.systemMarks().stops).toEqual([{ at: at(1) }]);
    expect(bar(1).querySelector('[data-testid="org-bar-stop-line"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="stop-marker"]')).not.toBeNull();
    await choose('break');
    await tap(fixture, zone(1, 'right')!);
    expect(doc.systemMarks().breaks).toEqual([{ at: at(1) }]);
    expect(bar(1).querySelector('[data-testid="org-bar-break-line"]')).not.toBeNull();
    await tap(fixture, zone(1, 'right')!); // MRK-004: a second tap removes it
    expect(doc.systemMarks().breaks).toEqual([]);
  });

  it('MRK-005 a stop on the last system is set, a slide break there is rejected', async () => {
    const { doc, fixture, zone, choose } = await mount();
    await choose('break');
    await tap(fixture, zone(2, 'right')!);
    expect(doc.systemMarks().breaks).toEqual([]);
    expect(doc.lastRejected()).not.toBeNull();
    await choose('stop');
    await tap(fixture, zone(2, 'right')!);
    expect(doc.systemMarks().stops).toEqual([{ at: at(2) }]);
  });

  it('MRK-018 MRK-020 the bookmark and start tools take the left ends of the systems', async () => {
    const { doc, fixture, zones, zone, choose } = await mount();
    await choose('bookmark');
    expect(zones().map((z) => z.dataset['end'])).toEqual(['left', 'left']);
    await tap(fixture, zone(2, 'left')!);
    expect(doc.systemMarks().bookmarks).toEqual([{ id: 1, at: at(2) }]);
    await choose('start');
    expect(zones().map((z) => z.dataset['end'])).toEqual(['left', 'left']);
    await tap(fixture, zone(2, 'left')!);
    expect(doc.systemMarks().start).toEqual({ at: at(2) });
  });

  it('MRK-021 ORG-016 ORG-018 a jump from its start to its target: stepper and markers', async () => {
    const { doc, ui, fixture, root, zones, zone, choose } = await mount();
    await choose('jump');
    expect(zones().map((z) => z.dataset['end']).sort()).toEqual(['left', 'left', 'right', 'right']);
    await tap(fixture, zone(2, 'right')!);
    expect(ui.pendingJump()).toEqual({ from: at(2) });
    expect(root.querySelector('[data-testid="org-hint-bar"]')).not.toBeNull();
    expect(zones().map((z) => z.dataset['end'])).toEqual(['left', 'left']);

    await tap(fixture, zone(1, 'left')!);
    expect(doc.positionInput().jumps).toEqual([{ origin: 2, target: 0, pass: 1, id: 1 }]);
    expect(ui.pendingJump()).toBeNull();
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('1');

    root.querySelector<HTMLElement>('[data-testid="stepper-plus"]')!.click();
    await fixture.whenStable();
    expect(doc.positionInput().jumps[0]?.pass).toBe(2);
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('2'); // the stepper stays open and selected
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    // Jump from junction 2 to junction 0 with pass 2: pass 2 is never reached (junction 2 is arrived at once), so both ends
    // show the placeholder.
    const start = root.querySelector('[data-testid="jump-marker"][data-role="origin"]')!;
    const unknown = TUNABLES.layout.unknownNumber;
    const expected = `${unknown} ${TUNABLES.layout.listArrow} ${unknown} ${TUNABLES.layout.passPrefix}2`;
    expect(start.querySelector('[data-testid="jump-marker-label"]')!.textContent).toBe(expected);
    const end = root.querySelector('[data-testid="jump-marker"][data-role="target"]')!;
    expect(end.querySelector('[data-testid="jump-marker-label"]')!.textContent).toBe(expected);
  });

  it('MRK-021 a jump from its target to its start', async () => {
    const { doc, ui, fixture, zones, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(1, 'left')!);
    expect(ui.pendingJump()).toEqual({ to: at(1) });
    expect(zones().map((z) => z.dataset['end'])).toEqual(['right', 'right']);
    await tap(fixture, zone(2, 'right')!);
    expect(doc.systemMarks().jumps).toEqual([{ id: 1, from: at(2), to: at(1), pass: 1 }]);
  });

  const chosen = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-testid="mark-chosen"]');
  const hint = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-testid="org-hint-bar"]');

  it('MRK-021 MRK-024 the target directly after the start is no candidate, and a tap where it would be cancels', async () => {
    const { doc, ui, fixture, root, zones, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(1, 'right')!);
    expect(zones().map((z) => z.dataset['system'])).toEqual(['1']); // system 1 itself stays a candidate
    expect(zone(2, 'left')).toBeNull();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="org-page-0"]')!);
    expect(ui.pendingJump()).toBeNull();
    expect(doc.systemMarks().jumps).toEqual([]);
  });

  it('MRK-022 MRK-024 the chosen end is highlighted, the other end is asked for and offered on the candidates', async () => {
    const { ui, fixture, root, zones, zone, choose } = await mount();
    await choose('jump');
    expect(chosen(root)).toBeNull();
    await tap(fixture, zone(2, 'right')!);
    const scale = TestBed.inject(OrgViewStore).scale();
    const width = PAGE_WIDTH * TUNABLES.marks.endZoneRatio * scale;
    expect(parseFloat(chosen(root)!.style.left)).toBeCloseTo(PAGE_WIDTH * scale - width, 5);
    expect(parseFloat(chosen(root)!.style.width)).toBeCloseTo(width, 5);
    expect(parseFloat(chosen(root)!.style.top)).toBeCloseTo(SYSTEMS[1]!.y * scale, 5);
    expect(zones().map((z) => parseFloat(z.style.width))).toEqual([width, width].map((w) => expect.closeTo(w, 5)));
    expect(zones().every((z) => z.style.opacity !== '')).toBe(true); // each with the strength of a candidate
    expect(hint(root)!.dataset['missing']).toBe('target');
    expect(hint(root)!.getAttribute('aria-label')).toBe(translate('a11y.chooseTarget'));

    ui.cancelPicking();
    await fixture.whenStable();
    expect(chosen(root)).toBeNull();
    expect(zones().some((z) => z.style.opacity !== '')).toBe(false);
    await tap(fixture, zone(1, 'left')!);
    expect(parseFloat(chosen(root)!.style.left)).toBeCloseTo(0, 5);
    expect(zones().map((z) => z.dataset['end'])).toEqual(['right', 'right']);
    expect(hint(root)!.dataset['missing']).toBe('start');
    expect(hint(root)!.getAttribute('aria-label')).toBe(translate('a11y.chooseStart'));
  });

  it('MRK-024 MRK-002 a jump from the end of a system to its own start stays possible', async () => {
    const { doc, fixture, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    await tap(fixture, zone(2, 'left')!);
    expect(doc.systemMarks().jumps).toEqual([{ id: 1, from: at(2), to: at(2), pass: 1 }]);
  });

  it('MRK-026 a tap elsewhere or on the chosen end cancels, and the tool stays active', async () => {
    const { doc, ui, fixture, root, bar, zone, choose } = await mount();
    await choose('jump');
    const elsewhere = [() => root.querySelector<HTMLElement>('[data-testid="org-page-0"]')!, () => bar(1), () => chosen(root)!];
    for (const target of elsewhere) {
      await tap(fixture, zone(2, 'right')!);
      expect(ui.pendingJump()).not.toBeNull();
      await tap(fixture, target());
      expect(ui.pendingJump()).toBeNull();
      expect(ui.orgTool()).toBe('jump');
      expect(hint(root)).toBeNull();
    }
    expect(doc.systemMarks()).toBe(EMPTY_SYSTEM_MARKS);
  });

  it('MRK-026 a new target for a jump is highlighted and cancelled the same way, without a change', async () => {
    const { doc, ui, fixture, root, chip } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    const marks = doc.systemMarks();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    await tap(fixture, chip()!.querySelector<HTMLElement>('[data-testid="chip-change-target"]')!);
    expect(ui.pendingJump()).toEqual({ from: at(2), editJumpId: 1 }); // the tap on the chip itself cancels nothing
    expect(chosen(root)).not.toBeNull();
    await tap(fixture, chosen(root)!);
    expect(ui.pendingJump()).toBeNull();
    expect(doc.systemMarks()).toBe(marks);
  });

  it('ORG-044 ORG-045 choosing another tool or the active one again cancels a half-defined jump', async () => {
    const { ui, fixture, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    ui.toggleOrgTool('stop');
    expect(ui.pendingJump()).toBeNull();
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    ui.toggleOrgTool('jump');
    expect(ui.orgTool()).toBeNull();
    expect(ui.pendingJump()).toBeNull();
  });

  it('MRK-026 Escape, Android back and the cancel icon leave a half-defined jump without a change', async () => {
    const { doc, ui, fixture, root, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    await back(fixture);
    expect(ui.pendingJump()).toBeNull();
    await tap(fixture, zone(2, 'right')!);
    root.querySelector<HTMLElement>('[data-testid="org-hint-cancel"]')!.click();
    await fixture.whenStable();
    expect(ui.pendingJump()).toBeNull();
    expect(doc.positionInput().jumps).toEqual([]);
    expect(root.querySelector('[data-testid="org-hint-bar"]')).toBeNull();
  });

  it('MRK-044 tapping empty space, Escape and a mode change deselect the jump', async () => {
    const { doc, ui, fixture, root, chip } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    const select = () => tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    await select();
    expect(chip()).not.toBeNull();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="org-page-0"]')!);
    expect(ui.selection()).toBeNull();
    await select();
    await back(fixture);
    expect(ui.selection()).toBeNull();
    expect(chip()).toBeNull();
    await select();
    ui.setMode('presentation');
    expect(ui.selection()).toBeNull();
  });

  it('ORG-020 MRK-045 selecting a marker offers pass, change target and delete; change target retargets', async () => {
    const { doc, fixture, root, zone } = await mount();
    const ui = TestBed.inject(UiStore);
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    ui.closePopup();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    for (const id of ['pass', 'change-target', 'text', 'delete']) {
      expect(root.querySelector(`[data-testid="chip-${id}"]`), id).not.toBeNull();
    }
    root.querySelector<HTMLElement>('[data-testid="chip-change-target"]')!.click();
    await fixture.whenStable();
    expect(ui.pendingJump()).toEqual({ from: at(2), editJumpId: 1 });
    expect(zone(2, 'right')).toBeNull(); // only the missing end takes a tap
    await tap(fixture, zone(2, 'left')!);
    expect(doc.positionInput().jumps[0]).toMatchObject({ origin: 2, target: 1, pass: 1, id: 1 });
    expect(ui.pendingJump()).toBeNull();
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
  });

  it('MRK-045 the pass button opens the stepper; delete removes the jump and its markers', async () => {
    const { doc, fixture, root } = await mount();
    const ui = TestBed.inject(UiStore);
    addJump(doc, { origin: 2, target: 0, pass: 3 });
    await fixture.whenStable();
    ui.closePopup();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    root.querySelector<HTMLElement>('[data-testid="chip-pass"]')!.click();
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('3');
    ui.closePopup();
    await fixture.whenStable();
    root.querySelector<HTMLElement>('[data-testid="chip-delete"]')!.click();
    await fixture.whenStable();
    expect(doc.positionInput().jumps).toEqual([]);
    expect(ui.selection()).toBeNull();
    expect(root.querySelectorAll('[data-testid="jump-marker"]')).toHaveLength(0);
  });

  it('MRK-050 long press on a marker scrolls to the other end of the jump', async () => {
    const { doc, fixture, root } = await mount();
    const view = TestBed.inject(OrgViewStore);
    const scroll = vi.spyOn(view, 'scrollToJunction');
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    const marker = root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!;
    vi.useFakeTimers();
    marker.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    expect(scroll).toHaveBeenCalledWith(doc.bars(), 0);
  });

  it('MRK-045 deleting the selected jump closes the pass stepper but leaves other popups open', async () => {
    const { doc, fixture } = await mount();
    const ui = TestBed.inject(UiStore);
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    ui.select({ kind: 'jump', id: 1 });
    ui.openPopup('passStepper');
    await fixture.whenStable();
    removeJump(doc, 1);
    await fixture.whenStable();
    expect(ui.popup()).toBeNull();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    ui.select({ kind: 'jump', id: 2 });
    ui.openPopup('markList');
    await fixture.whenStable();
    removeJump(doc, 2);
    await fixture.whenStable();
    expect(ui.selection()).toBeNull();
    expect(ui.popup()?.id).toBe('markList');
  });

  it('MRK-008 a second jump from the same system starts at pass 2 and the stepper shows it', async () => {
    const { doc, ui, fixture, root, zone, choose } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await choose('jump');
    ui.closePopup();
    await tap(fixture, zone(2, 'right')!);
    await tap(fixture, zone(2, 'left')!);
    expect(doc.positionInput().jumps.map((j) => [j.origin, j.target, j.pass])).toEqual([[2, 0, 1], [2, 1, 2]]);
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('2');
  });

  it('MRK-032 MRK-011 the text of the selected jump is edited in a field, shown on the markers, and undone in one step', async () => {
    const { doc, ui, fixture, root, chip } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    const labels = () => Array.from(root.querySelectorAll('[data-testid="jump-marker-label"]'), (l) => l.textContent);
    const plain = labels();
    const open = async () => {
      await tap(fixture, chip()!.querySelector<HTMLElement>('[data-testid="chip-text"]')!);
      return root.querySelector<HTMLInputElement>('[data-testid="mark-text-input"]')!;
    };
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    const steps = doc.edits.history().undo.length;
    const field = await open();
    field.value = '  D.S. al coda  ';
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="mark-text-confirm"]')!);
    expect(doc.systemMarks().jumps[0]?.text).toBe('D.S. al coda');
    expect(labels()).toEqual(plain.map((label) => `${label} D.S. al coda`));
    expect(ui.popup()).toBeNull();
    expect(doc.edits.history().undo).toHaveLength(steps + 1);
    expect((await open()).value).toBe('D.S. al coda');
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="mark-text-confirm"]')!);
    expect(doc.edits.history().undo).toHaveLength(steps + 1); // unchanged: no step
    doc.edits.undo();
    await fixture.whenStable();
    expect(labels()).toEqual(plain);
  });

  it('MRK-029 the hint floats outside the scroller and creating marks never scrolls', async () => {
    const { fixture, root, zone, choose } = await mount();
    const viewer = root.querySelector<HTMLElement>('[data-testid="org-viewer"]')!;
    viewer.scrollTop = 120;
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    expect(viewer.contains(root.querySelector('[data-testid="org-hint-bar"]'))).toBe(false);
    await tap(fixture, zone(1, 'left')!);
    for (const tool of ['bookmark', 'start', 'stop', 'break'] as const) {
      await choose(tool);
      await tap(fixture, zone(1, tool === 'stop' || tool === 'break' ? 'right' : 'left')!);
    }
    expect(viewer.scrollTop).toBe(120);
  });

  it('MRK-054 the start and stop tools switch off after setting their mark, and stay on after a rejected tap', async () => {
    const { doc, ui, fixture, zone, choose } = await mount();
    await choose('break');
    await tap(fixture, zone(2, 'right')!); // the last system takes no slide break
    expect(ui.orgTool()).toBe('break');
    await choose('stop');
    await tap(fixture, zone(1, 'right')!);
    expect(ui.orgTool()).toBeNull();
    await choose('start');
    await tap(fixture, zone(2, 'left')!);
    expect(ui.orgTool()).toBeNull();
    await choose('start');
    await tap(fixture, zone(1, 'left')!);
    expect(doc.systemMarks().start).toEqual({ at: at(1) });
    for (const tool of ['bookmark', 'break'] as const) {
      await choose(tool);
      await tap(fixture, zone(1, tool === 'break' ? 'right' : 'left')!);
      expect(ui.orgTool()).toBe(tool);
    }
  });

  it('MRK-044 MRK-047 MRK-032 every chip is selected by a tap; it takes a text and is deleted', async () => {
    const { doc, ui, fixture, root, chip } = await mount();
    doc.addMark({ kind: 'start', at: at(1) });
    doc.addMark({ kind: 'bookmark', at: at(2) });
    doc.addMark({ kind: 'stop', at: at(1) });
    doc.addMark({ kind: 'break', at: at(1) });
    await fixture.whenStable();
    const marker = (kind: string) => root.querySelector<HTMLElement>(`[data-testid="${kind}-marker"]`)!;
    for (const kind of ['start', 'bookmark', 'stop', 'break']) {
      await tap(fixture, marker(kind));
      expect(ui.selection()?.kind).toBe(kind);
      expect(chip()!.querySelector('[data-testid="chip-pass"]')).toBeNull();
      await tap(fixture, chip()!.querySelector<HTMLElement>('[data-testid="chip-text"]')!);
      root.querySelector<HTMLInputElement>('[data-testid="mark-text-input"]')!.value = `my ${kind}`;
      await tap(fixture, root.querySelector<HTMLElement>('[data-testid="mark-text-confirm"]')!);
      expect(marker(kind).textContent).toContain(`my ${kind}`);
      await tap(fixture, chip()!.querySelector<HTMLElement>('[data-testid="chip-delete"]')!);
      expect(marker(kind)).toBeNull();
      expect(ui.selection()).toBeNull();
    }
  });

  it('MRK-044 a chip is selected by a tap while a mark tool is active, and the tool stays; with a half-defined jump it takes no tap', async () => {
    const { doc, ui, fixture, root } = await mount();
    doc.addMark({ kind: 'bookmark', at: at(2) });
    await fixture.whenStable();
    ui.toggleOrgTool('bookmark');
    await fixture.whenStable();
    const markers = root.querySelector('app-mark-markers')!;
    expect(markers.hasAttribute('inert')).toBe(false);
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="bookmark-marker"]')!);
    expect(ui.selection()?.kind).toBe('bookmark');
    expect(ui.orgTool()).toBe('bookmark');
    ui.startPicking({ from: at(1) });
    await fixture.whenStable();
    expect(markers.hasAttribute('inert')).toBe(true);
  });

  it('MRK-056 the controls of a mark open beside the chip that was tapped, on its side of the page', async () => {
    const { doc, fixture, root, chip } = await mount();
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    await settle();
    const left = () => parseFloat(chip()!.style.left);
    const select = async (role: 'origin' | 'target') => {
      await tap(fixture, root.querySelector<HTMLElement>(`[data-testid="jump-marker"][data-role="${role}"]`)!);
      await settle();
      await fixture.whenStable();
    };
    await select('target'); // on the left of system 1
    const atTarget = { x: left(), y: parseFloat(chip()!.style.top) };
    await select('origin'); // on the right of system 2
    expect(left()).toBeGreaterThan(atTarget.x);
    expect(parseFloat(chip()!.style.top)).toBeGreaterThan(atTarget.y);
  });
});
