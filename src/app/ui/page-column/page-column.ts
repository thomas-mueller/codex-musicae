import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The look of a page in place of the work area (settings, help, info): on wide windows a white column of a maximum width,
 * centred, on a grey area; on narrow ones the column fills the width. It scrolls. UIX-058, UIX-059
 */
@Component({
  selector: 'app-page-column',
  template: '<div class="column"><ng-content /></div>',
  styles: `
    :host { display: block; flex: 1; min-width: 0; min-height: 0; overflow-x: hidden; overflow-y: auto; background: var(--mat-sys-surface-container-high); color: var(--mat-sys-on-surface); }
    .column { box-sizing: border-box; min-width: 0; max-width: var(--cm-page-max-width); min-height: 100%; margin: 0 auto; padding: var(--cm-settings-gap); background: var(--mat-sys-surface); overflow-wrap: anywhere; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageColumn {}
