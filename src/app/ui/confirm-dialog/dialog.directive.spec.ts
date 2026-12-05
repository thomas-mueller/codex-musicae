import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { vi } from 'vitest';

import { DialogDirective } from './dialog.directive';

@Component({
  imports: [DialogDirective],
  template: `<ng-template [appDialog]="open()" appDialogLabel="question"><button type="button">answer</button></ng-template>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
}

describe('DialogDirective', () => {
  it('UIX-050 the dialog focuses no control, gives no focus back and leaves Escape and Back to the app', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open');
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    expect(open.mock.calls[0]?.[1]).toMatchObject({ role: 'alertdialog', ariaLabel: 'question', autoFocus: 'dialog', restoreFocus: false, disableClose: true });
  });
});
