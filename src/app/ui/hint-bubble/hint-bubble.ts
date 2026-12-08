import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { Popover } from '../popover/popover';

/**
 * A tip bubble at a control, in the popover (Material's menu surface in a CDK connected overlay, no backdrop), so the library
 * places it inside the screen and beside the control. Taps go through it; only the close-all button takes one.
 * HNT-006, HNT-007, HNT-009
 */
@Component({
  selector: 'app-hint-bubble',
  imports: [MatIcon, MatIconButton, Popover],
  template: `
    <app-popover [open]="open()" [origin]="origin()" [side]="side()" [marginPx]="marginPx()" [backdrop]="false" passthrough testId="hint-bubble">
      <ng-template>
        <div class="content" role="status">
          <span class="count" [textContent]="position() + '/' + total()"></span>
          <span class="text" [textContent]="text()"></span>
          <!-- its press stays here: whoever closes the bubble on a press anywhere would take the button away before the click -->
          <button matIconButton type="button" [attr.aria-label]="closeAllLabel()" (pointerdown)="$event.stopPropagation()" (click)="closedAll.emit()">
            <mat-icon [svgIcon]="closeIcon()" />
          </button>
        </div>
      </ng-template>
    </app-popover>
  `,
  styles: `
    :host { display: contents; }
    .content { display: flex; align-items: center; gap: 4px; max-width: 20rem; }
    .count { margin-inline-end: 12px; }
    .count { align-self: center; font-weight: 600; opacity: 0.8; white-space: nowrap; }
    .text { flex: 1; min-width: 0; align-self: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HintBubble {
  readonly open = input.required<boolean>();
  readonly origin = input.required<HTMLElement>();
  readonly side = input<'above' | 'below' | 'after' | 'before'>('below');
  readonly text = input.required<string>();
  /** Empty space around the bubble: between it and the control it explains, and between it and the window border, in px. */
  readonly marginPx = input(0);
  /** The place of the hint among all of them: x of n. */
  readonly position = input.required<number>();
  readonly total = input.required<number>();
  readonly closeIcon = input.required<string>();
  readonly closeAllLabel = input.required<string>();
  /** The close-all button. */
  readonly closedAll = output<void>();
}
