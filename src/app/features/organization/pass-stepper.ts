import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';
import { MatCard } from '@angular/material/card';

import { NumberStepper } from '../../ui/number-stepper/number-stepper';

/** Popup id of the stepper; it closes like any popup (outside tap, Escape). */
export const POPUP_PASS_STEPPER = 'passStepper';

/** ORG-016: the pass is an integer >= 1. */
export function stepPass(pass: number, delta: number): number {
  return Math.max(1, Math.round(pass) + delta);
}

/** ORG-016: `−`, the number, `+`; every change is emitted at once. `−` is disabled at 1. */
@Component({
  selector: 'app-pass-stepper',
  imports: [MatCard, NumberStepper],
  template: `
    <mat-card>
      <app-number-stepper
        [shown]="'' + pass()"
        [editable]="false"
        [atMin]="pass() <= 1"
        valueTestId="stepper-value"
        testIdPrefix="stepper"
        (stepped)="passChange.emit(step($event))"
      />
    </mat-card>
  `,
  styles: `
    :host { display: inline-flex; }
    mat-card { padding: var(--cm-chip-padding); color: var(--cm-icon); }
    app-number-stepper { gap: var(--cm-stepper-gap); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()', 'data-popup': '', 'data-testid': 'pass-stepper' },
})
export class PassStepper {
  readonly pass = input.required<number>();
  readonly passChange = output<number>();
  protected readonly label = translateSignal('a11y.passStepper');

  protected step(delta: number): number {
    return stepPass(this.pass(), delta);
  }
}
