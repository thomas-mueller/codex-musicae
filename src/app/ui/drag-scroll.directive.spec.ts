import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { DragScrollDirective } from './drag-scroll.directive';

const FAR = TUNABLES.gestures.tapMaxMovePx + 20;

@Component({
  imports: [DragScrollDirective],
  template: '<div appDragScroll><button type="button" (click)="clicks = clicks + 1"></button></div>',
})
class Host {
  clicks = 0;
}

describe('DragScrollDirective', () => {
  async function mount(height = 400) {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const strip = root.querySelector('div')!;
    const button = root.querySelector('button')!;
    Object.defineProperties(strip, { scrollHeight: { value: height }, clientHeight: { value: 100 } });
    root.ownerDocument.body.appendChild(root);
    const fire = (type: string, clientY: number) => button.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientY, detail: 1 }));
    /** A press moved up by `by` and released, with the click the browser sends then. */
    const drag = (by: number) => {
      fire('mousedown', 200);
      fire('mousemove', 200 - by);
      fire('mouseup', 200 - by);
      fire('click', 200 - by);
    };
    return { strip, drag, button, host: fixture.componentInstance };
  }

  it('UIX-071 a mouse drag slides the strip and presses no button', async () => {
    const { strip, drag, host } = await mount();
    drag(FAR);
    expect(strip.scrollTop).toBe(FAR);
    expect(host.clicks).toBe(0);
  });

  it('UIX-071 a press that hardly moves is a click, as is the next one after a drag', async () => {
    const { strip, drag, button, host } = await mount();
    drag(TUNABLES.gestures.tapMaxMovePx);
    expect([strip.scrollTop, host.clicks]).toEqual([0, 1]);
    drag(FAR);
    button.click(); // the keyboard
    expect(host.clicks).toBe(2);
  });

  it('UIX-071 a strip that fits is not dragged', async () => {
    const { strip, drag, host } = await mount(100);
    drag(FAR);
    expect([strip.scrollTop, host.clicks]).toEqual([0, 1]);
  });
});
