import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';

import { MenuOpenDirective } from './menu-open.directive';

@Component({
  imports: [MatMenu, MatMenuItem, MatMenuTrigger, MenuOpenDirective],
  template: `
    <span [matMenuTriggerFor]="menu" [appMenuOpen]="open()" (appMenuDismissed)="dismissals = dismissals + 1"></span>
    <mat-menu #menu="matMenu"><button mat-menu-item type="button">entry</button></mat-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
  readonly trigger = viewChild.required(MatMenuTrigger);
  dismissals = 0;
}

describe('MenuOpenDirective', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    await fixture.whenStable();
    const set = async (open: boolean): Promise<void> => {
      host.open.set(open);
      await fixture.whenStable();
    };
    return { host, set };
  }

  it('UIX-056 state opens the menu, and no focus goes back to the anchor', async () => {
    const { host, set } = await setup();
    await set(true);
    expect(host.trigger().menuOpen).toBe(true);
    expect(host.trigger().restoreFocus).toBe(false);
  });

  it('UIX-056 a menu that closes itself is reported; one that state closes is not', async () => {
    const { host, set } = await setup();
    await set(true);
    await set(false);
    expect(host.dismissals).toBe(0);
    await set(true);
    host.trigger().closeMenu();
    expect(host.dismissals).toBe(1);
  });
});
