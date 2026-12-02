import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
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
    expect(bar(1).querySelector('[data-testid="org-bar-stop-icon"]')).not.toBeNull();
    await choose('break');
    await tap(fixture, zone(1, 'right')!);
    expect(doc.systemMarks().breaks).toEqual([{ at: at(1) }]);
    expect(bar(1).querySelector('[data-testid="org-bar-break-line"]')).not.toBeNull();
    await tap(fixture, zone(1, 'right')!); // MRK-004: a second tap removes it
    expect(doc.systemMarks().breaks).toEqual([]);
  });

  it('MRK-005 a stop on the last system is rejected', async () => {
    const { doc, fixture, zone, choose } = await mount();
    await choose('stop');
    await tap(fixture, zone(2, 'right')!);
    expect(doc.systemMarks().stops).toEqual([]);
    expect(doc.lastRejected()).not.toBeNull();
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
    expect(doc.marks().jumps).toEqual([{ origin: 2, target: 0, pass: 1, id: 1 }]);
    expect(ui.pendingJump()).toBeNull();
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('1');

    root.querySelector<HTMLElement>('[data-testid="stepper-plus"]')!.click();
    await fixture.whenStable();
    expect(doc.marks().jumps[0]?.pass).toBe(2);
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

  it('MRK-021 a rejected target leaves the jump half-defined', async () => {
    const { doc, ui, fixture, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(1, 'right')!);
    await tap(fixture, zone(2, 'left')!); // directly after the start
    expect(doc.systemMarks().jumps).toEqual([]);
    expect(ui.pendingJump()).toEqual({ from: at(1) });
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

  it('ORG-015 Escape and the cancel icon leave a half-defined jump without a change', async () => {
    const { doc, ui, fixture, root, zone, choose } = await mount();
    await choose('jump');
    await tap(fixture, zone(2, 'right')!);
    await back(fixture);
    expect(ui.pendingJump()).toBeNull();
    await tap(fixture, zone(2, 'right')!);
    root.querySelector<HTMLElement>('[data-testid="org-hint-cancel"]')!.click();
    await fixture.whenStable();
    expect(ui.pendingJump()).toBeNull();
    expect(doc.marks().jumps).toEqual([]);
    expect(root.querySelector('[data-testid="org-hint-bar"]')).toBeNull();
  });

  it('ORG-020 tapping empty space, Escape and a mode change deselect the jump', async () => {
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
    ui.setMode('annotation');
    expect(ui.selection()).toBeNull();
  });

  it('ORG-020 selecting a marker offers pass, change target and delete; change target retargets', async () => {
    const { doc, fixture, root, zone } = await mount();
    const ui = TestBed.inject(UiStore);
    addJump(doc, { origin: 2, target: 0, pass: 1 });
    await fixture.whenStable();
    ui.closePopup();
    await tap(fixture, root.querySelector<HTMLElement>('[data-testid="jump-marker"][data-role="origin"]')!);
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    for (const id of ['pass', 'change-target', 'delete']) {
      expect(root.querySelector(`[data-testid="chip-${id}"]`), id).not.toBeNull();
    }
    root.querySelector<HTMLElement>('[data-testid="chip-change-target"]')!.click();
    await fixture.whenStable();
    expect(ui.pendingJump()).toEqual({ from: at(2), editJumpId: 1 });
    expect(zone(2, 'right')).toBeNull(); // only the missing end takes a tap
    await tap(fixture, zone(2, 'left')!);
    expect(doc.marks().jumps[0]).toMatchObject({ origin: 2, target: 1, pass: 1, id: 1 });
    expect(ui.pendingJump()).toBeNull();
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
  });

  it('ORG-020 the pass button opens the stepper; delete removes the jump and its markers', async () => {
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
    expect(doc.marks().jumps).toEqual([]);
    expect(ui.selection()).toBeNull();
    expect(root.querySelectorAll('[data-testid="jump-marker"]')).toHaveLength(0);
  });

  it('ORG-019 long press on a marker scrolls to the other end of the jump', async () => {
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

  it('ORG-021 deleting the selected jump closes the pass stepper but leaves other popups open', async () => {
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
    expect(doc.marks().jumps.map((j) => [j.origin, j.target, j.pass])).toEqual([[2, 0, 1], [2, 1, 2]]);
    expect(root.querySelector('[data-testid="stepper-value"]')!.textContent).toBe('2');
  });
});
