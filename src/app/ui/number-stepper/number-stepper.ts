import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

import { LabelDirective } from '../button/label.directive';

/**
 * A number between two buttons that lower and raise it, − and + unless the caller names others. Where it can be typed it is a text field, else plain text that takes no key. The
 * arithmetic and the way the number is written are the caller's.
 */
@Component({
  selector: 'app-number-stepper',
  imports: [LabelDirective, MatFormField, MatIcon, MatIconButton, MatInput],
  template: `
    <button matIconButton [attr.data-testid]="testIdPrefix() + '-minus'" [appLabel]="down()" disabledInteractive [disabled]="disabled() || atMin()" (click)="stepped.emit(-1)"><mat-icon [svgIcon]="down()" /></button>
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
          [disabled]="disabled()"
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
    <button matIconButton [attr.data-testid]="testIdPrefix() + '-plus'" [appLabel]="up()" disabledInteractive [disabled]="disabled() || atMax()" (click)="stepped.emit(1)"><mat-icon [svgIcon]="up()" /></button>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; }
    /* room for four characters, as in 4.00 or 300, between the field's own paddings */
    mat-form-field { width: 4.5em; }
    input { text-align: center; font-variant-numeric: tabular-nums; }
    .value { min-width: 1.5em; text-align: center; font-variant-numeric: tabular-nums; }
    /* Close to its number and no wider than it is, so the + button stands as close as the − button. A list of rows with
       different units sets --cm-unit-width to its widest, so that the rows line up. */
    .unit { box-sizing: border-box; min-width: var(--cm-unit-width, 0); padding-inline-start: calc(var(--cm-gap) / 2); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NumberStepper {
  /** The number as it is written. */
  readonly shown = input.required<string>();
  readonly editable = input(true);
  readonly atMin = input(false);
  readonly atMax = input(false);
  /** Turns off the buttons and the field. */
  readonly disabled = input(false);
  /** Name and icon of the button that lowers the number, and of the one that raises it. */
  readonly down = input('minus');
  readonly up = input('plus');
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
