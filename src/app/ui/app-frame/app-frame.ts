import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatToolbar } from '@angular/material/toolbar';

/**
 * Top bar, content and bottom bar of an app: two toolbars of one fixed height with the safe areas around them. The bar
 * contents are the elements marked `appFrameTop` and `appFrameBottom`; everything else lies between the bars.
 */
@Component({
  selector: 'app-frame',
  imports: [MatToolbar],
  template: `
    <header class="bar" data-area="top" [hidden]="!top()">
      <mat-toolbar><ng-content select="[appFrameTop]" /></mat-toolbar>
    </header>
    <div class="middle"><ng-content /></div>
    <footer class="bar" data-area="bottom" [hidden]="!bottom()">
      <mat-toolbar><ng-content select="[appFrameBottom]" /></mat-toolbar>
    </footer>
  `,
  styles: `
    /* The bars and the content are rows of the parent's column. */
    :host { display: contents; }
    .middle { position: relative; display: flex; flex: 1; min-height: 0; }
    .bar {
      flex: none;
      box-sizing: border-box;
      background: var(--cm-bar-bg);
      padding-left: env(safe-area-inset-left);
      padding-right: env(safe-area-inset-right);
    }
    .bar[hidden] { display: none; }
    .bar[data-area='top'] { padding-top: env(safe-area-inset-top); }
    .bar[data-area='bottom'] { padding-bottom: env(safe-area-inset-bottom); }
    /* The whole width belongs to the controls, and their text is the app's, not a title. */
    mat-toolbar { padding: 0; font: inherit; letter-spacing: normal; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppFrame {
  readonly top = input(true);
  readonly bottom = input(true);
}
