import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco, translate } from '../../../testing/transloco';
import { NavigationHandler } from '../../input/navigation-handler';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { POPUP_FILES } from './file-item';
import { FileList } from './file-list';

const ROW = 48;
const HOLD = TUNABLES.layout.longPressMs;

describe('file list order', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function open() {
    const session = TestBed.inject(SessionStore);
    await session.openFiles(['a', 'b', 'c'].map((name) => ({ ref: { id: name, name }, bytes: new Uint8Array([1]), writable: true })));
    const ui = TestBed.inject(UiStore);
    ui.openPopup(POPUP_FILES);
    const fixture = TestBed.createComponent(FileList);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 10 * ROW, height: ROW } as DOMRect);
    const rows = () => Array.from(el.querySelectorAll<HTMLElement>('app-file-item'));
    const name = (row: number) => rows()[row]!.querySelector<HTMLElement>('.name')!;
    /** A pointer event of the first finger at the height of a row. */
    const send = (target: Element, type: string, row: number, button = 0) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: row * ROW + ROW / 2, button });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      target.dispatchEvent(event);
      return event;
    };
    const names = () => session.tabs().map((tab) => tab.name);
    /** Holds a row and drags it to the height of another one, without releasing. */
    const drag = (from: number, to: number) => {
      send(name(from), 'pointerdown', from);
      vi.advanceTimersByTime(HOLD);
      send(name(from), 'pointermove', to);
    };
    return { session, ui, fixture, el, rows, name, send, names, drag };
  }

  it('FIL-053 a long press takes a row, the others make room, and the release drops it there', async () => {
    const { session, ui, rows, name, send, names, drag } = await open();
    const current = session.activeTabId();
    drag(0, 2);
    expect(rows()[0]!.classList).toContain('moving');
    expect(rows().map((row) => row.style.transform)).toEqual([`translateY(${2 * ROW}px)`, `translateY(-${ROW}px)`, `translateY(-${ROW}px)`]);
    const row = name(0);
    send(row, 'pointerup', 2);
    row.click(); // the click that ends the move chooses nothing
    expect(names()).toEqual(['b', 'c', 'a']);
    expect(session.activeTabId()).toBe(current);
    expect(ui.popup()?.id).toBe(POPUP_FILES);
    expect(rows().map((r) => r.style.transform)).toEqual(['', '', '']);
    expect(ui.cancelFileMove).toBeNull();
  });

  it('FIL-053 a row never leaves the list', async () => {
    const { name, send, names, drag } = await open();
    drag(2, -4);
    send(name(2), 'pointerup', -4);
    expect(names()).toEqual(['c', 'a', 'b']);
  });

  it('FIL-053 a short tap still makes the file current and closes the list', async () => {
    const { session, ui, name, send } = await open();
    send(name(0), 'pointerdown', 0);
    vi.advanceTimersByTime(HOLD - 1);
    send(name(0), 'pointerup', 0);
    name(0).click();
    expect(session.activeTab()?.name).toBe('a');
    expect(ui.popup()).toBeNull();
  });

  it('FIL-053 a movement before the long press starts no move, so that a swipe can scroll', async () => {
    const { rows, name, send, names } = await open();
    send(name(0), 'pointerdown', 0);
    send(name(0), 'pointermove', 1);
    vi.advanceTimersByTime(HOLD);
    send(name(0), 'pointerup', 2);
    expect(rows()[0]!.classList).not.toContain('moving');
    expect(names()).toEqual(['a', 'b', 'c']);
  });

  it('FIL-053 the close icon, a status marker and the right button start no move', async () => {
    const { el, rows, name, send, fixture, session } = await open();
    vi.useRealTimers(); // else the change detection that the change schedules waits on a fake timer for good
    session.activeDocument()!.unsaved.set(true);
    await fixture.whenStable();
    vi.useFakeTimers();
    const close = el.querySelector(`app-file-item button[aria-label="${translate('a11y.closeTab')}"]`)!;
    for (const [target, button] of [[close, 0], [el.querySelector('app-file-item .marker')!, 0], [name(0), 2]] as const) {
      send(target, 'pointerdown', 0, button);
      vi.advanceTimersByTime(HOLD);
      expect(rows().some((row) => row.classList.contains('moving'))).toBe(false);
      send(target, 'pointerup', 0);
    }
  });

  it('FIL-053 a cancelled pointer restores the old order', async () => {
    const { rows, name, send, names, drag } = await open();
    drag(0, 2);
    send(name(0), 'pointercancel', 2);
    expect(names()).toEqual(['a', 'b', 'c']);
    expect(rows().map((row) => row.style.transform)).toEqual(['', '', '']);
  });

  it('FIL-053 Escape and Back restore the old order and leave the list open; the release chooses nothing', async () => {
    const { session, ui, name, send, names, drag } = await open();
    const current = session.activeTabId();
    drag(0, 2);
    expect(TestBed.inject(NavigationHandler).handleBack()).toBe(true);
    expect(ui.popup()?.id).toBe(POPUP_FILES);
    const row = name(0);
    send(row, 'pointerup', 2);
    row.click();
    expect(names()).toEqual(['a', 'b', 'c']);
    expect(session.activeTabId()).toBe(current);
    expect(TestBed.inject(NavigationHandler).handleBack()).toBe(true); // now it closes the list
    expect(ui.popup()).toBeNull();
  });

  it('FIL-053 after a move the next tap works as before', async () => {
    const { session, rows, name, send, drag } = await open();
    drag(0, 1);
    send(name(0), 'pointerup', 1);
    vi.advanceTimersByTime(0);
    // by its name: the rows may or may not have been drawn again in their new order
    const row = rows().findIndex((r) => r.querySelector('.text')?.textContent?.trim() === 'b');
    send(name(row), 'pointerdown', row);
    send(name(row), 'pointerup', row);
    name(row).click();
    expect(session.activeTab()?.name).toBe('b');
  });
});
