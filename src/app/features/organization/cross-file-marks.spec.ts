import { TestBed } from '@angular/core/testing';

import { crossFileSetup, settle } from '../../../testing/cross-file-setup';
import { jumpInto, SYSTEMS_PER_PAGE } from '../../../testing/cross-file-files';
import { TUNABLES } from '../../../config/tunables';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { CommandBus } from '../../input/command-bus';
import { NavigationHandler } from '../../input/navigation-handler';
import { APP_VERSION } from '../../ports/app-version';
import { OrgViewStore } from '../../state/org-view.store';
import { MarkList } from './mark-list';
import { OrganizationViewer } from './organization-viewer';

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 2000;

describe('marks across files in organization mode', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW_HEIGHT);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  /** Files with two pages of three systems each, shown in the organization viewer one at a time. */
  async function mount(names: string[], marks: Parameters<typeof crossFileSetup>[0] = {}) {
    const setup = await crossFileSetup({
      ...marks,
      providers: [provideTestTransloco(), { provide: APP_VERSION, useValue: 'v-test' }],
    });
    for (const name of names) {
      await setup.open(name);
    }
    const { session, ui, doc } = setup;
    ui.hasDocument.set(true);
    ui.setMode('organization');
    session.setActive(setup.idOf(names[0]!));
    const fixture = TestBed.createComponent(OrganizationViewer);
    fixture.componentRef.setInput('document', session.activeDocument()!);
    const stable = async () => {
      await fixture.whenStable();
      await settle();
      await fixture.whenStable();
    };
    await stable();
    const root: HTMLElement = fixture.nativeElement;
    const show = async (name: string) => {
      session.setActive(setup.idOf(name));
      fixture.componentRef.setInput('document', doc(name));
      await stable();
    };
    const find = (selector: string) => root.querySelector<HTMLElement>(selector);
    const zone = (system: number, end: 'left' | 'right') => find(`[data-testid="mark-zone"][data-print="${system}"][data-end="${end}"]`);
    const zones = () => root.querySelectorAll('[data-testid="mark-zone"]');
    const tap = async (element: HTMLElement) => {
      element.click();
      await stable();
    };
    const labels = () => Array.from(root.querySelectorAll('[data-testid="jump-marker-label"]'), (l) => l.textContent);
    const jumpTool = async () => {
      ui.setOrgTool('jump');
      await stable();
    };
    return { ...setup, fixture, root, stable, show, find, zone, zones, tap, labels, jumpTool };
  }

  const at = (system: number) => ({ pageIndex: 0, system });

  it('MRK-037 MRK-038 start first: the pending jump and the tool survive the switch; the stepper opens where the target is', async () => {
    const { doc, ui, show, find, zone, zones, tap, jumpTool, idOf } = await mount(['A.pdf', 'B.pdf']);
    await jumpTool();
    await tap(zone(2, 'right')!);
    await show('B.pdf');
    expect(ui.orgTool()).toBe('jump');
    expect(ui.pendingJump()).toEqual({ from: at(2) });
    expect(ui.pendingTab()).toBe(idOf('A.pdf'));
    expect(find('[data-testid="org-hint-file"]')!.textContent).toBe('A.pdf');
    expect(find('[data-testid="mark-chosen"]')).toBeNull();
    expect(zones()).toHaveLength(2 * SYSTEMS_PER_PAGE); // the left end of every system, none excluded
    await tap(zone(3, 'left')!);
    expect(doc('A.pdf').systemMarks().jumps).toEqual([{ id: 100, from: at(2), to: { ...at(3), file: 'B.pdf' }, pass: 1 }]);
    expect(doc('B.pdf').systemMarks().jumps).toEqual([]);
    expect(ui.pendingJump()).toBeNull();
    await tap(find('[data-testid="stepper-plus"]')!);
    expect(doc('A.pdf').systemMarks().jumps[0]?.pass).toBe(2);
  });

  it('MRK-037 MRK-022 target first: the jump is stored in the file where its start is tapped', async () => {
    const { doc, ui, show, zone, tap, jumpTool } = await mount(['A.pdf', 'B.pdf']);
    await jumpTool();
    await tap(zone(1, 'left')!);
    await show('B.pdf');
    await tap(zone(3, 'right')!);
    expect(doc('B.pdf').systemMarks().jumps).toEqual([{ id: 100, from: at(3), to: { ...at(1), file: 'A.pdf' }, pass: 1 }]);
    expect(ui.selection()).toEqual({ kind: 'jump', id: 100 });
  });

  it('MRK-039 closing the source or the other file cancels', async () => {
    for (const closed of ['A.pdf', 'B.pdf']) {
      const { session, ui, show, zone, tap, jumpTool, idOf } = await mount(['A.pdf', 'B.pdf']);
      await jumpTool();
      await tap(zone(2, 'right')!);
      await show('B.pdf');
      await session.closeTab(idOf(closed));
      await settle();
      expect(ui.pendingJump(), closed).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('MRK-026 Escape cancels in the other file too', async () => {
    const { ui, show, zone, tap, jumpTool, stable } = await mount(['A.pdf', 'B.pdf']);
    await jumpTool();
    await tap(zone(2, 'right')!);
    await show('B.pdf');
    TestBed.inject(NavigationHandler);
    TestBed.inject(CommandBus).dispatch({ type: 'Back' });
    await stable();
    expect(ui.pendingJump()).toBeNull();
  });

  it('MRK-037 MRK-050 both files show a chip; a long press on either goes to the other end', async () => {
    const { session, show, find, labels, stable, current } = await mount(['A.pdf', 'B.pdf'], { marks: { 'A.pdf': { jumps: [jumpInto('B.pdf', 2)] } } });
    const page = `${translate('mark.page')} 1`; // the systems are on the first page of both files
    expect(labels()).toEqual([`${page} ${TUNABLES.layout.listArrow} B.pdf ${page} ${TUNABLES.layout.passPrefix}1`]);
    const reveal = vi.spyOn(TestBed.inject(OrgViewStore), 'scrollToJunction');
    const longPress = async () => {
      vi.useFakeTimers();
      find('[data-testid="jump-marker"]')!.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
      vi.advanceTimersByTime(1000);
      vi.useRealTimers();
      await stable();
    };
    await longPress();
    expect(current()).toBe('B.pdf');
    await show('B.pdf');
    expect(reveal).toHaveBeenLastCalledWith(session.activeDocument()!.bars(), 1); // the bar before system 2
    expect(labels()).toEqual([`A.pdf ${page} ${TUNABLES.layout.listArrow} ${page} ${TUNABLES.layout.passPrefix}1`]);
    expect(find('[data-testid="jump-marker"]')!.dataset['incoming']).toBe('');
    await longPress();
    expect(current()).toBe('A.pdf');
    await show('A.pdf');
    expect(reveal).toHaveBeenLastCalledWith(session.activeDocument()!.bars(), 2); // the bar behind system 2
  });

  it('PLY-017 a jump into another file ends the order of its file there, so the page turns at the jump', async () => {
    const { doc } = await mount(['A.pdf', 'B.pdf'], { marks: { 'A.pdf': { jumps: [jumpInto('B.pdf', 2)] } } });
    expect(doc('A.pdf').playingOrder().entries).toEqual([1, 2]);
    expect(doc('A.pdf').slides().at(-1)!.regions.at(-1)!.lastSystem).toBe(2);
  });

  it('MRK-040 MRK-041 MRK-042 MRK-043 the list names incoming jumps last, without delete; its button needs marks', async () => {
    const { show, stable } = await mount(['A.pdf', 'B.pdf'], {
      marks: { 'A.pdf': { jumps: [jumpInto('B.pdf', 2)] }, 'B.pdf': { stops: [{ at: at(1) }] } },
    });
    const view = TestBed.inject(OrgViewStore);
    expect(view.hasMarks()).toBe(true);
    await show('B.pdf');
    const list = TestBed.createComponent(MarkList);
    await list.whenStable();
    const entries = Array.from((list.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="mark-list-entry"]'));
    expect(entries.map((e) => [e.dataset['kind'], e.querySelector('[data-testid="mark-list-label"]')!.textContent!.trim()])).toEqual([
      ['stop', `${translate('mark.page')} 1`],
      ['incoming', `A.pdf ${translate('mark.page')} 1 ${TUNABLES.layout.listArrow} ${translate('mark.page')} 1 ${TUNABLES.layout.passPrefix}1`],
    ]);
    expect(entries[1]!.querySelector('[data-testid="mark-list-delete"]')).toBeNull();
    await stable();
  });

  it('MRK-041 a file is enabled by an incoming jump alone and not without any mark', async () => {
    const { show } = await mount(['A.pdf', 'B.pdf', 'C.pdf'], { marks: { 'A.pdf': { jumps: [jumpInto('B.pdf', 2)] } } });
    const view = TestBed.inject(OrgViewStore);
    await show('B.pdf');
    expect(view.hasMarks()).toBe(true);
    await show('C.pdf');
    expect(view.hasMarks()).toBe(false);
  });
});
