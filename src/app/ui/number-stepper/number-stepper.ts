import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

import { LabelDirective } from '../button/label.directive';

/**
 * A number between a − and a + button. Where it can be typed it is a text field, else plain text that takes no key. The
 * arithmetic and the way the number is written are the caller's.
 */
@Component({
  selector: 'app-number-stepper',
  imports: [LabelDirective, MatFormField, MatIcon, MatIconButton, MatInput],
  template: `
    <button matIconButton [attr.data-testid]="testIdPrefix() + '-minus'" appLabel="minus" disabledInteractive [disabled]="atMin()" (click)="stepped.emit(-1)"><mat-icon svgIcon="minus" /></button>
    @if (editable()) {
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <input
          #field
          matInput
          type="text"
          [attr.inputmode]="inputMode()"
          [attr.data-testid]="valueTestId()"
          [attr.aria-label]="label()"
          [value]="shown()"
          (change)="typed.emit(field)"
          (keydown.arrowUp)="$event.preventDefault(); stepped.emit(1)"
          (keydown.arrowDown)="$event.preventDefault(); stepped.emit(-1)"
        />
      </mat-form-field>
    } @else {
      <span class="value" [attr.data-testid]="valueTestId()">{{ shown() }}</span>
    }
    @if (unit()) {
      <span class="unit">{{ unit() }}</span>
    }
    <button matIconButton [attr.data-testid]="testIdPrefix() + '-plus'" appLabel="plus" disabledInteractive [disabled]="atMax()" (click)="stepped.emit(1)"><mat-icon svgIcon="plus" /></button>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; }
    mat-form-field { width: 5.5em; }
    input { text-align: center; font-variant-numeric: tabular-nums; }
    .value { min-width: 1.5em; text-align: center; font-variant-numeric: tabular-nums; }
    /* The same width for every unit, so that rows line up. */
    .unit { width: 2.5em; text-align: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NumberStepper {
  /** The number as it is written. */
  readonly shown = input.required<string>();
  readonly editable = input(true);
  readonly atMin = input(false);
  readonly atMax = input(false);
  /** Shown after the number; without one nothing stands between the number and the + button. */
  readonly unit = input('');
  /** The accessible name of the text field. */
  readonly label = input('');
  readonly inputMode = input<'decimal' | 'numeric'>('numeric');
  readonly valueTestId = input.required<string>();
  /** The buttons' test ids are this with `-minus` and `-plus`. */
  readonly testIdPrefix = input.required<string>();
  readonly stepped = output<1 | -1>();
  /** The field after an entry; the caller reads it and writes back what it takes. */
  readonly typed = output<HTMLInputElement>();
}
