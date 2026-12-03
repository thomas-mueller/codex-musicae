import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';

import { nextStep, roundToRange } from '../../core';
import type { ParamRange } from '../../core';
import { IconButton } from './icon-button';

/**
 * DET-030: a number with full-size − and + buttons; it can also be typed. A button goes to the next multiple of the step and
 * is disabled at its limit. A typed value need not be one: it is only rounded to the precision and moved into the range.
 */
@Component({
  selector: 'app-value-stepper',
  imports: [IconButton, TranslocoPipe],
  template: `
    <button appIconButton icon="minus" labelKey="minus" [attr.data-testid]="testId() + '-minus'" [disabled]="value() <= range().min" (pressed)="step(-1)"></button>
    <input
      #field
      type="number"
      inputmode="numeric"
      [attr.data-testid]="testId()"
      [attr.aria-label]="labelKey() | transloco"
      [min]="range().min"
      [max]="range().max"
      [step]="range().precision"
      [value]="value()"
      (change)="type(field)"
    />
    @if (unit()) {
      <span class="unit">{{ unit() }}</span>
    }
    <button appIconButton icon="plus" labelKey="plus" [attr.data-testid]="testId() + '-plus'" [disabled]="value() >= range().max" (pressed)="step(1)"></button>
  `,
  styleUrl: './value-stepper.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class ValueStepper {
  readonly value = input.required<number>();
  readonly range = input.required<ParamRange>();
  /** Shown after the number; without one nothing stands between the number and the + button. */
  readonly unit = input('');
  /** The full translation key that names the group and the number. */
  readonly labelKey = input.required<string>();
  /** Test id of the number; the buttons append `-minus` and `-plus`. */
  readonly testId = input.required<string>();
  readonly valueChange = output<number>();
  protected readonly label = translateSignal(computed(() => this.labelKey()));

  protected step(direction: 1 | -1): void {
    this.emit(nextStep(this.value(), direction, this.range()));
  }

  /** An empty or unreadable entry is dropped; a value that was moved may leave the bound one as it was, so it is written back. */
  protected type(field: HTMLInputElement): void {
    const typed = field.valueAsNumber;
    const next = Number.isFinite(typed) ? roundToRange(typed, this.range()) : this.value();
    field.value = String(next);
    this.emit(next);
  }

  private emit(next: number): void {
    if (next !== this.value()) {
      this.valueChange.emit(next);
    }
  }
}
