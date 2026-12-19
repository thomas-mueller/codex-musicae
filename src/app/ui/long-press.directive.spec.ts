import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { LongPressDirective } from './long-press.directive';

@Component({
  imports: [LongPressDirective],
  template: `<button appLongPress [byRightClick]="byRightClick" #press="appLongPress" (longPress)="count = count + 1" (click)="clicks.push(press.consumeClick())"></button>`,
})
class Host {
  count = 0;
  byRightClick = true;
  clicks: boolean[] = [];
}

describe('LongPressDirective', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const fire = (type: string, x = 0, y = 0) =>
      button.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y }));
    return { fixture, host: fixture.componentInstance, button, fire };
  }

  it('UIX-022 fires after longPressMs of holding and swallows the following click once', () => {
    const { host, button, fire } = setup();
    fire('pointerdown');
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs - 1);
    expect(host.count).toBe(0);
    vi.advanceTimersByTime(1);
    expect(host.count).toBe(1);
    fire('pointerup');
    button.click();
    button.click();
    expect(host.clicks).toEqual([true, false]);
  });

  it('UIX-022 a short press does not fire and its click is not swallowed', () => {
    const { host, button, fire } = setup();
    fire('pointerdown');
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs / 2);
    fire('pointerup');
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    button.click();
    expect(host.count).toBe(0);
    expect(host.clicks).toEqual([false]);
  });

  it('UIX-022 moving beyond the tap threshold or a pointer cancel stops the timer', () => {
    const { host, fire } = setup();
    fire('pointerdown');
    fire('pointermove', TUNABLES.gestures.tapMaxMovePx + 1, 0);
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs * 2);
    expect(host.count).toBe(0);
    fire('pointerdown');
    fire('pointermove', 1, 1); // jitter below the threshold keeps it alive
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    expect(host.count).toBe(1);
    fire('pointerdown');
    fire('pointercancel');
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs * 2);
    expect(host.count).toBe(1); // unchanged: the cancelled press did not fire
  });

  it('UIX-022 holding the middle button never fires', () => {
    const { host, button } = setup();
    button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 1 }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs * 2);
    expect(host.count).toBe(0);
  });

  it('UIX-022 the right button is a long press at once, the middle one is not, and a control that repeats while held has none', () => {
    const { fixture, host, button } = setup();
    const press = (buttonNumber: number): void => {
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: buttonNumber }));
    };
    press(1);
    expect(host.count).toBe(0);
    press(2);
    expect(host.count).toBe(1);
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs * 2);
    expect(host.count).toBe(1); // none from a timer
    host.byRightClick = false;
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    press(2);
    expect(host.count).toBe(1);
  });
});
