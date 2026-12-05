import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { NavigationHandler } from '../../input/navigation-handler';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { POPUP_FILES } from './file-item';
import { FileList } from './file-list';

describe('FileList', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  });

  async function open() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles(['a', 'b', 'c'].map((name) => ({ ref: { id: name, name }, bytes: new Uint8Array([1]), writable: true })));
    const ui = TestBed.inject(UiStore);
    ui.openPopup(POPUP_FILES);
    const fixture = TestBed.createComponent(FileList);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const rows = () => fixture.debugElement.queryAll(By.directive(CdkDrag));
    // The drag itself is the library's: these are the events it sends.
    const list = () => fixture.debugElement.query(By.directive(CdkDropList));
    const take = (row: number) => rows()[row]!.triggerEventHandler('cdkDragStarted', {});
    const release = (from: number, to: number) => {
      const id = rows()[from]!.injector.get(CdkDrag).data as string;
      rows()[from]!.triggerEventHandler('cdkDragReleased', {});
      list().triggerEventHandler('cdkDropListDropped', { previousIndex: from, currentIndex: to, item: { data: id } });
    };
    const names = () => session.tabs().map((tab) => tab.name);
    return { session, ui, fixture, el, rows, take, release, names, handleBack: () => TestBed.inject(NavigationHandler).handleBack() };
  }

  it('FIL-053 a row is dragged after the long press, along the list only', async () => {
    const { rows } = await open();
    const drag = rows()[0]!.injector.get(CdkDrag);
    expect([drag.dragStartDelay, drag.lockAxis, drag.boundaryElement]).toEqual([TUNABLES.layout.longPressMs, 'y', '.list']);
  });

  it('FIL-053 a drop moves the file; the current file stays and the list stays open', async () => {
    const { session, ui, take, release, names } = await open();
    const current = session.activeTabId();
    take(0);
    release(0, 2);
    expect(names()).toEqual(['b', 'c', 'a']);
    expect(session.activeTabId()).toBe(current);
    expect(ui.popup()?.id).toBe(POPUP_FILES);
    expect(ui.cancelFileMove).toBeNull();
  });

  it('FIL-053 Escape and Back cancel the move: the release keeps the old order, and the next one closes the list', async () => {
    const { ui, take, release, names, handleBack } = await open();
    take(0);
    expect(handleBack()).toBe(true);
    expect(ui.popup()?.id).toBe(POPUP_FILES);
    release(0, 2);
    expect(names()).toEqual(['a', 'b', 'c']);
    expect(handleBack()).toBe(true);
    expect(ui.popup()).toBeNull();
    ui.openPopup(POPUP_FILES);
    take(0);
    release(0, 1);
    expect(names()).toEqual(['b', 'a', 'c']); // a cancel holds for its own move only
  });

  it('FIL-053 a touch the system takes away keeps the old order', async () => {
    const { rows, take, release, names } = await open();
    take(0);
    rows()[0]!.triggerEventHandler('touchcancel', {});
    release(0, 2);
    expect(names()).toEqual(['a', 'b', 'c']);
  });

  it('FIL-053 a press on a control of a row takes no row in hand; a press on the name may', async () => {
    const { el, fixture, session } = await open();
    session.activeDocument()!.unsaved.set(true);
    session.activeDocument()!.readOnly.set(true);
    await fixture.whenStable();
    const reached: string[] = [];
    el.querySelectorAll('mat-list-item').forEach((row) => row.addEventListener('mousedown', (e) => reached.push((e.target as Element).className)));
    const row = el.querySelector<HTMLElement>('mat-list-item:last-of-type')!; // the current file, with the lock
    for (const selector of [`button[aria-label="${translate('a11y.closeTab')}"]`, `button[aria-label="${translate('a11y.sendTo')}"]`, 'button.marker', '.name']) {
      row.querySelector(selector)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    }
    expect(reached).toHaveLength(1);
  });

  it('FIL-053 FIL-023 a tap on a name makes the file current and closes the list', async () => {
    const { session, ui, el } = await open();
    el.querySelector<HTMLButtonElement>('mat-list-item .name')!.click();
    expect(session.activeTab()?.name).toBe('a');
    expect(ui.popup()).toBeNull();
  });

  it('FIL-055 only the current file has a tonal button', async () => {
    const { el } = await open();
    const tonal = Array.from(el.querySelectorAll('.name'), (name) => name.classList.contains('mat-tonal-button'));
    expect(tonal).toEqual([false, false, true]);
  });
});
