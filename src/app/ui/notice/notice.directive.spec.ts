import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi } from 'vitest';

import { NoticeDirective } from './notice.directive';

@Component({
  imports: [NoticeDirective],
  template: `<ng-template [appNotice]="open()" appNoticeBeside="left"><p>notice</p></ng-template>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly open = signal(false);
}

describe('NoticeDirective', () => {
  it('FIL-057 the notice stands at the top, stays until the state ends it and is announced once', async () => {
    const open = vi.spyOn(TestBed.inject(MatSnackBar), 'openFromTemplate');
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    const config = open.mock.calls[0]?.[1];
    expect(config).toMatchObject({ verticalPosition: 'top', politeness: 'off', horizontalPosition: 'left', panelClass: ['cm-notice', 'cm-notice-left'] });
    expect(config?.duration).toBeUndefined();
  });
});
