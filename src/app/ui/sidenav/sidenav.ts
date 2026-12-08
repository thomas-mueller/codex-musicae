import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatSidenav, MatSidenavContainer, MatSidenavContent } from '@angular/material/sidenav';

/**
 * The app with a panel over its end and over the full height (Material sidenav with a backdrop). The panel is
 * the element marked `appSidenavPanel`; everything else is the app, which stays when the panel is not there at all. Opening,
 * closing, Escape and the backdrop are the library's; a close is reported.
 */
@Component({
  selector: 'app-sidenav',
  imports: [MatSidenav, MatSidenavContainer, MatSidenavContent],
  template: `
    <mat-sidenav-container>
      <mat-sidenav-content><ng-content /></mat-sidenav-content>
      @if (present()) {
        <mat-sidenav position="end" mode="over" data-sidenav [class.cm-sidenav-wide-window]="wideWindow()" [opened]="opened()" (closedStart)="dismissed.emit()">
          <ng-content select="[appSidenavPanel]" />
        </mat-sidenav>
      }
    </mat-sidenav-container>
  `,
  styles: `
    :host { display: flex; flex: 1; min-width: 0; min-height: 0; }
    mat-sidenav-container { flex: 1; min-width: 0; }
    mat-sidenav-content { display: flex; flex-direction: column; overflow: hidden; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidenav {
  readonly present = input(true);
  /** A window with room: the panel takes its narrower width there, else nearly the whole window. */
  readonly wideWindow = input(false);
  readonly opened = input(false);
  /** The panel closes, whoever closed it. */
  readonly dismissed = output<void>();
}
