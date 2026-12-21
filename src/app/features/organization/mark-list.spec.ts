import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { markPositions } from '../../core';
import type { PositionInput } from '../../core';
import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { MarkList } from './mark-list';
import { MarkTools } from './mark-tools';
import { markListEntries } from './mark-list-entries';
import { addJump, toggleBreak, toggleStop } from '../../../testing/junction-edits';

const PAGE_WIDTH = 600;
const PAGE_HEIGHT = 800;
const SYSTEMS = [{ x: 0, y: 100, width: PAGE_WIDTH, height: 100 }, { x: 0, y: 500, width: PAGE_WIDTH, height: 100 }];
const palette = TUNABLES.colors.jumpPalette.length;
const MAX = TUNABLES.playingOrder.maxLength;

const EMPTY: PositionInput = { jumps: [], breaks: [], stops: [] };
const marks = (over: Partial<PositionInput>): PositionInput => ({ ...EMPTY, ...over });
const entriesOf = (m: PositionInput, systemCount: number) => markListEntries(m, markPositions(m, systemCount, MAX), palette);
const describeEntries = (m: PositionInput, systemCount: number) =>
  entriesOf(m, systemCount).map((e) => `${e.kind}:${e.kind === 'jump' ? e.id : e.junction}${e.reached ? '' : '!'}`);

describe('markListEntries', () => {
  it('MRK-040 without marks the list is empty', () => {
    expect(entriesOf(EMPTY, 4)).toEqual([]);
  });

  it('MRK-040 items follow the playing order, not the creation order or the junction numbers', () => {
    // 1 2 3 4 | jump 4 -> 0 | 1 2 3 4: the break at 3 is met before the jump fires at 4, the stop ends at its last arrival.
    const m = marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], breaks: [3], stops: [] });
    expect(describeEntries(m, 4)).toEqual(['break:3', 'jump:1']);
    const withBreakFirst = marks({ jumps: [{ origin: 3, target: 1, pass: 1, id: 1 }], breaks: [2, 4], stops: [] });
    // arrivals: 0,1,2(break),3(jump) -> 1, 2,3,4(break)
    expect(describeEntries(withBreakFirst, 4)).toEqual(['break:2', 'jump:1', 'break:4']);
  });

  it('MRK-040 a repeat lists the jump once, where it fires; its second visit adds nothing', () => {
    const m = marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], breaks: [2] });
    expect(describeEntries(m, 4)).toEqual(['break:2', 'jump:1']);
  });

  it('MRK-040 a jump of the second pass fires at the second arrival at its origin', () => {
    const m = marks({
      jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }, { origin: 2, target: 4, pass: 2, id: 2 }],
      breaks: [3],
    });
    // arrivals: 0 1 2 3 4(jump 1) 0 1 2(2nd arrival: jump 2 -> 4) 4 ...
    expect(describeEntries(m, 4)).toEqual(['break:3', 'jump:1', 'jump:2']);
  });

  it('MRK-040 a stop applies at its last arrival, so a repeated junction is passed before the stop is listed', () => {
    const m = marks({
      jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }, { origin: 4, target: 1, pass: 2, id: 2 }],
      breaks: [3],
      stops: [2],
    });
    // 1 2 3 4 | 0 -> 1 2 3 4 | 1 -> 2: junction 2 is arrived at three times, the stop acts at the third.
    expect(describeEntries(m, 4)).toEqual(['break:3', 'jump:1', 'jump:2', 'stop:2']);
  });

  it('MRK-040 a stop that ends the order earlier makes a later stop unreached', () => {
    const m = marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], breaks: [3], stops: [2, 3] });
    // 1 2 3 4 | 0 -> 1 2 [stop 2]; the stop at 3 would act after it.
    expect(describeEntries(m, 4)).toEqual(['break:3', 'jump:1', 'stop:2', 'stop:3!']);
  });

  it('MRK-040 a jump shadowed by an earlier jump with the same origin and pass is unreached', () => {
    const m = marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }, { origin: 4, target: 2, pass: 1, id: 2 }] });
    expect(describeEntries(m, 4)).toEqual(['jump:1', 'jump:2!']);
  });

  it('MRK-040 unreached items come jumps first (creation order), then breaks, then stops', () => {
    const m = marks({
      jumps: [{ origin: 3, target: 0, pass: 9, id: 1 }, { origin: 2, target: 0, pass: 8, id: 2 }],
      breaks: [3],
      stops: [1],
    });
    // The stop at 1 ends the order after the first system; everything after it is unreached.
    expect(describeEntries(m, 4)).toEqual(['stop:1', 'jump:1!', 'jump:2!', 'break:3!']);
  });

  it('MRK-052 jump entries carry the playing-order numbers before and after the jump, pass and color; missing ones are null', () => {
    // 1 2 3 4 | jump 4 -> 0 | 1 ...
    const [entry] = entriesOf(marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }] }), 4);
    expect(entry).toMatchObject({ kind: 'jump', previous: 4, next: 5, pass: 1, colorIndex: 0, junction: 4, reached: true });
    const [atStart] = entriesOf(marks({ jumps: [{ origin: 0, target: 4, pass: 1, id: 2 }] }), 4);
    expect(atStart).toMatchObject({ previous: null, next: null, colorIndex: 1 % palette }); // the second color, cycled
  });

  it('MRK-040 break and stop entries carry the playing-order numbers around their position', () => {
    const entries = entriesOf(marks({ breaks: [2], stops: [3] }), 4);
    expect(entries).toMatchObject([
      { kind: 'break', junction: 2, previous: 2, next: 3 },
      { kind: 'stop', junction: 3, previous: 3, next: null },
    ]);
  });

  it('MRK-040 unreached entries have no numbers', () => {
    const entries = entriesOf(marks({ jumps: [{ origin: 3, target: 0, pass: 9, id: 1 }] }), 4);
    expect(entries[0]).toMatchObject({ reached: false, previous: null, next: null });
  });
});

describe('markListEntries with start mark and bookmarks', () => {
  const left = (start: number | null, ...junctions: number[]) => ({
    start,
    bookmarks: junctions.map((junction, i) => ({ id: i + 1, junction, colorIndex: i })),
  });
  const listed = (m: PositionInput, extra: ReturnType<typeof left>) =>
    markListEntries(m, markPositions(m, 4, MAX, 0, extra.bookmarks.map((b) => b.junction)), palette, extra).map(
      (e) => `${e.kind}:${e.kind === 'jump' || e.kind === 'bookmark' ? e.id : e.junction}${e.reached ? '' : '!'}`,
    );

  it('MRK-046 MRK-048 the start mark comes first; a bookmark stands where its system is first played', () => {
    // 1 2 3 4 | jump 4 -> 0 | 1 2 3 4: bookmarks on systems 4 (junction 3) and 2 (junction 1), a break after system 2
    const m = marks({ jumps: [{ origin: 4, target: 0, pass: 1, id: 1 }], breaks: [2] });
    expect(listed(m, left(0, 3, 1))).toEqual(['start:0', 'bookmark:2', 'break:2', 'bookmark:1', 'jump:1']);
  });

  it('MRK-049 bookmarks that are never reached join the dimmed end after the jumps and before breaks and stops', () => {
    // a stop after system 1: nothing behind it is played
    const m = marks({ jumps: [{ origin: 3, target: 0, pass: 5, id: 1 }], breaks: [2], stops: [1] });
    expect(listed(m, left(null, 2))).toEqual(['stop:1', 'jump:1!', 'bookmark:1!', 'break:2!']);
  });
});

describe('MarkList', () => {
  const tap = (entry: HTMLElement): void => entry.querySelector<HTMLElement>('button.go')!.click();
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));

  async function openDocument() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles([{ ref: { id: 'a', name: 'a.pdf' }, bytes: new Uint8Array([1]), writable: true }]);
    const doc = session.activeDocument()!;
    const ui = TestBed.inject(UiStore);
    ui.setMode('organization');
    await new Promise((resolve) => setTimeout(resolve, 10)); // organization mode starts detection; wait before faking results
    doc.detection.reset(2);
    doc.detection.finish(0, 'done', { pageIndex: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: SYSTEMS });
    doc.detection.finish(1, 'done', { pageIndex: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, systems: SYSTEMS });
    const view = TestBed.inject(OrgViewStore);
    view.viewport.set({ width: 300, height: 400 });
    return { doc, ui, view };
  }

  async function setup() {
    const { doc, ui, view } = await openDocument();
    const fixture = TestBed.createComponent(MarkList);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const entries = () => Array.from(root.querySelectorAll<HTMLElement>('[data-testid="mark-list-entry"]'));
    return { doc, ui, view, fixture, root, entries };
  }

  it('MRK-064 given a kind the list shows the marks of that kind only, as the whole list shows them', async () => {
    const { doc, fixture, entries } = await setup();
    addJump(doc, { origin: 4, target: 0, pass: 1 });
    toggleStop(doc, 3);
    toggleBreak(doc, 1);
    await fixture.whenStable();
    const all = entries().map((e) => `${e.dataset['kind']}:${e.dataset['junction']}`);
    expect(all).toHaveLength(3);
    for (const kind of ['break', 'stop', 'jump']) {
      fixture.componentRef.setInput('kind', kind);
      await fixture.whenStable();
      expect(entries().map((e) => `${e.dataset['kind']}:${e.dataset['junction']}`)).toEqual(all.filter((entry) => entry.startsWith(kind)));
    }
    fixture.componentRef.setInput('kind', 'bookmark');
    await fixture.whenStable();
    expect(entries()).toHaveLength(0);
  });

  describe('a long press on a mark tool', () => {
    afterEach(() => vi.useRealTimers());

    async function mountTools() {
      const { doc, ui } = await openDocument();
      const fixture = TestBed.createComponent(MarkTools);
      await fixture.whenStable();
      const hold = (tool: string): void => {
        vi.useFakeTimers();
        fixture.nativeElement.querySelector(`[data-testid="tool-${tool}"]`).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
      };
      return { doc, ui, fixture, hold };
    }

    it('MRK-064 opens the marks list for its kind, switches no tool, and does nothing without a mark of that kind', async () => {
      const { doc, ui, fixture, hold } = await mountTools();
      toggleStop(doc, 3);
      await fixture.whenStable();
      hold('jump');
      expect(ui.popup()).toBeNull();
      hold('stop');
      expect(ui.popup()).toEqual({ id: 'markList', markKind: 'stop' });
      expect(ui.orgTool()).toBeNull();
    });
  });

  it('MRK-040 jumps, breaks and stops are listed in playing order with their icons and numbers', async () => {
    const { doc, fixture, entries } = await setup();
    addJump(doc, { origin: 4, target: 0, pass: 3 });
    toggleStop(doc, 3);
    toggleBreak(doc, 1);
    await fixture.whenStable();
    // 4 systems: arrivals 0, 1(break), 2, 3(stop reached on its last arrival: only one) -> the jump at 4 is never reached.
    expect(entries().map((e) => `${e.dataset['kind']}:${e.dataset['junction']}`)).toEqual(['break:1', 'stop:3', 'jump:4']);
    const [breakEntry, stopEntry, jumpEntry] = entries();
    const label = (el: HTMLElement) => el.querySelector('[data-testid="mark-list-label"]')!.textContent;
    const page = (n: number) => `${translate('mark.page')} ${n}`; // two systems on each of the two pages
    expect(label(breakEntry!)).toBe(`${page(1)} ${TUNABLES.layout.breakSeparator} ${page(1)}`);
    expect(breakEntry!.querySelector('[data-testid="mark-list-icon"]')).not.toBeNull();
    expect(label(stopEntry!)).toBe(page(2));
    expect(stopEntry!.querySelector('[data-testid="mark-list-icon"]')).not.toBeNull();
    expect(jumpEntry!.classList.contains('unreached')).toBe(true);
    const unknown = TUNABLES.layout.unknownNumber;
    expect(label(jumpEntry!)).toBe(`${unknown} ${TUNABLES.layout.listArrow} ${unknown} ${TUNABLES.layout.passPrefix}3`);
    expect((jumpEntry!.querySelector('[data-testid="mark-list-dot"]') as HTMLElement).style.background).not.toBe('');
  });

  it('MRK-040 an empty list shows no entries', async () => {
    const { entries } = await setup();
    expect(entries()).toHaveLength(0);
  });

  it('MRK-059 tapping a jump scrolls to its origin and selects the jump; a break is selected too', async () => {
    const { doc, ui, view, fixture, entries } = await setup();
    addJump(doc, { origin: 4, target: 0, pass: 1 });
    toggleBreak(doc, 2);
    await fixture.whenStable();
    const scroll = vi.spyOn(view, 'scrollToJunction');
    tap(entries().find((e) => e.dataset['kind'] === 'jump')!);
    expect(scroll).toHaveBeenLastCalledWith(doc.bars(), 4);
    expect(ui.selection()).toEqual({ kind: 'jump', id: 1 });
    tap(entries().find((e) => e.dataset['kind'] === 'break')!);
    expect(scroll).toHaveBeenLastCalledWith(doc.bars(), 2);
    expect(ui.selection()).toEqual({ kind: 'break', at: { pageIndex: 0, system: 2 } });
  });

  it('MRK-059 the sheet closes after a tap when compact, the panel stays open when expanded', async () => {
    const { doc, ui, fixture, entries } = await setup();
    addJump(doc, { origin: 4, target: 0, pass: 1 });
    await fixture.whenStable();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx - 1);
    ui.openPopup('markList');
    tap(entries()[0]!);
    expect(ui.popup()).toBeNull();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx + 1, TUNABLES.layout.compactMaxHeightPx + 1);
    ui.openPopup('markList');
    tap(entries()[0]!);
    expect(ui.popup()?.id).toBe('markList');
  });

  it('MRK-059 the trash icon deletes a jump, a break and a stop without scrolling', async () => {
    const { doc, view, fixture, entries } = await setup();
    addJump(doc, { origin: 4, target: 0, pass: 1 });
    toggleBreak(doc, 1);
    toggleStop(doc, 2);
    await fixture.whenStable();
    const scroll = vi.spyOn(view, 'scrollToJunction');
    for (const kind of ['jump', 'break', 'stop']) {
      entries().find((e) => e.dataset['kind'] === kind)!.querySelector<HTMLElement>('[data-testid="mark-list-delete"]')!.click();
      await fixture.whenStable();
    }
    expect(doc.positionInput()).toMatchObject({ jumps: [], breaks: [], stops: [] });
    expect(scroll).not.toHaveBeenCalled();
    expect(entries()).toHaveLength(0);
  });

  it('MRK-031 MRK-059 MRK-047 start mark and bookmark are listed with the labels of their chips, selected and deleted', async () => {
    const { doc, ui, fixture, entries } = await setup();
    const at = { pageIndex: 0, system: 2 };
    doc.addMark({ kind: 'start', at: { pageIndex: 0, system: 1 }, text: 'Intro' });
    doc.addMark({ kind: 'bookmark', at, text: 'Trio' });
    await fixture.whenStable();
    expect(entries().map((e) => [e.dataset['kind'], e.querySelector('[data-testid="mark-list-label"]')!.textContent!.trim()])).toEqual([
      ['start', `${translate('mark.page')} 1 Intro`],
      ['bookmark', `${translate('mark.page')} 1 Trio`],
    ]);
    tap(entries()[1]!);
    expect(ui.selection()).toEqual({ kind: 'bookmark', id: 1 });
    for (const entry of [...entries()].reverse()) {
      entry.querySelector<HTMLElement>('[data-testid="mark-list-delete"]')!.click();
      await fixture.whenStable();
    }
    expect(doc.systemMarks().start).toBeNull();
    expect(doc.systemMarks().bookmarks).toEqual([]);
  });
});
