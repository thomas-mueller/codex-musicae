import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { MenuSide } from '../../core';
import { AnchoredMenuDirective } from './anchored-menu.directive';

@Component({
  imports: [AnchoredMenuDirective],
  template: `<span class="anchor"><button></button><div class="menu" [appAnchoredMenu]="side()"></div></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly side = signal<MenuSide>('above');
}

describe('AnchoredMenuDirective', () => {
  let anchor = { left: 0, top: 0 };
  const size = { width: 100, height: 60 };
  const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

  beforeEach(() => {
    // the screen is 400 x 600, the control 40 x 40, the menu 100 x 60 wherever it is put
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('cm-safe-area')) {
        return rect(0, 0, 400, 600);
      }
      if (this.classList.contains('menu')) {
        return rect(parseFloat(this.style.left) || 0, parseFloat(this.style.top) || 0, size.width, size.height);
      }
      return rect(anchor.left, anchor.top, 40, 40);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  async function place(at: { left: number; top: number }, side: MenuSide): Promise<[string, string]> {
    anchor = at;
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.side.set(side);
    await fixture.whenStable();
    const menu = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.menu')!;
    return [menu.style.left, menu.style.top];
  }

  it('UIX-040 touches its control on the given side, centred on it', async () => {
    expect(await place({ left: 180, top: 300 }, 'above')).toEqual(['150px', '240px']);
    expect(await place({ left: 180, top: 100 }, 'below')).toEqual(['150px', '140px']);
  });

  it('UIX-040 is pushed sideways only as far as the screen needs', async () => {
    expect(await place({ left: 0, top: 0 }, 'below')).toEqual(['0px', '40px']);
    expect(await place({ left: 360, top: 560 }, 'above')).toEqual(['300px', '500px']);
  });

  it('UIX-040 takes the other side where the given one has no room', async () => {
    expect(await place({ left: 180, top: 10 }, 'above')).toEqual(['150px', '50px']);
  });

  it('UIX-040 is placed again when the window changes', async () => {
    anchor = { left: 180, top: 300 };
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    anchor = { left: 100, top: 300 };
    (fixture.nativeElement as HTMLElement).ownerDocument.defaultView!.dispatchEvent(new Event('resize'));
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.menu')!.style.left).toBe('70px');
  });

  it('UIX-041 limits the height to the room at the control, and opens a panel upward where there is too little below', async () => {
    expect(await place({ left: 0, top: 100 }, 'right')).toEqual(['40px', '100px']);
    expect(await place({ left: 0, top: 560 }, 'right')).toEqual(['40px', '540px']);
    anchor = { left: 180, top: 300 };
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.menu')!.style.maxHeight).toBe('300px');
  });
});
