import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { vi } from 'vitest';

import { SheetDirective } from './sheet.directive';

@Component({
  imports: [SheetDirective],
  template: `<ng-template [appSheet]="open()" [appSheetBackdrop]="backdrop()"><button type="button">entry</button></ng-template>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
  readonly backdrop = signal(true);
}

describe('SheetDirective', () => {
  async function openedWith(backdrop: boolean) {
    const open = vi.spyOn(TestBed.inject(MatBottomSheet), 'open');
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.backdrop.set(backdrop);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    return open.mock.calls[0]?.[1];
  }

  it('UIX-056 the sheet focuses no control, gives no focus back and leaves Escape and Back to the app', async () => {
    expect(await openedWith(true)).toMatchObject({ autoFocus: 'dialog', restoreFocus: false, disableClose: true, hasBackdrop: true });
  });

  it('UIX-056 a sheet can be without a backdrop', async () => {
    expect(await openedWith(false)).toMatchObject({ hasBackdrop: false });
  });
});
