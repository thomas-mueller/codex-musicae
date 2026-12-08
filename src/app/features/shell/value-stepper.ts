import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService, translateSignal } from '@jsverse/transloco';

import { nextStep, roundToRange } from '../../core';
import type { ParamRange } from '../../core';
import { NumberStepper } from '../../ui/number-stepper/number-stepper';

/**
 * DET-030, SLD-032: a number with full-size − and + buttons (or two others of the caller's); it can also be typed. A button goes to the next multiple of the step and
 * is disabled at its limit. A typed value need not be one: it is only rounded to the precision and moved into the range.
 *
 * I18-008: the number is written as in the app language, so the field is a text field (a number field would follow the
 * language of the browser); a typed comma or point is the decimal separator. It has the decimals of its precision.
 */
@Component({
  selector: 'app-value-stepper',
  imports: [NumberStepper, TranslocoPipe],
  template: `
    <app-number-stepper
      [shown]="shown()"
      [label]="labelKey() | transloco"
      [inputMode]="range().precision < 1 ? 'decimal' : 'numeric'"
      [unit]="unit()"
      [atMin]="value() !== null && value()! <= range().min"
      [atMax]="value() !== null && value()! >= range().max"
      [disabled]="value() === null || disabled()"
      [down]="down()"
      [up]="up()"
      [valueTestId]="testId()"
      [testIdPrefix]="testId()"
      (stepped)="step($event)"
      (typed)="type($event)"
    />
  `,
  styles: `:host { display: inline-flex; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class ValueStepper {
  /** Null: there is no number; the field is empty and everything is off. */
  readonly value = input.required<number | null>();
  readonly disabled = input(false);
  readonly down = input('minus');
  readonly up = input('plus');
  readonly range = input.required<ParamRange>();
  /** Shown after the number; without one nothing stands between the number and the + button. */
  readonly unit = input('');
  /** The full translation key that names the group and the number. */
  readonly labelKey = input.required<string>();
  /** Test id of the number; the buttons append `-minus` and `-plus`. */
  readonly testId = input.required<string>();
  readonly valueChange = output<number>();
  protected readonly label = translateSignal(computed(() => this.labelKey()));
  private readonly language = toSignal(inject(TranslocoService).langChanges$, { requireSync: true });
  /** As many decimals as the precision has, also for a whole number: 1.0 where tenths can be set. */
  private readonly format = computed(() => {
    const decimals = String(this.range().precision).split('.')[1]?.length ?? 0;
    return new Intl.NumberFormat(this.language(), { useGrouping: false, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  });
  protected readonly shown = computed(() => this.written(this.value()));

  protected step(direction: 1 | -1): void {
    const value = this.value();
    if (value !== null) {
      this.emit(nextStep(value, direction, this.range()));
    }
  }

  /** An empty or unreadable entry is dropped; a value that was moved may leave the bound one as it was, so it is written back. */
  protected type(field: HTMLInputElement): void {
    const text = field.value.trim().replace(',', '.');
    const typed = text === '' ? Number.NaN : Number(text);
    const next = Number.isFinite(typed) ? roundToRange(typed, this.range()) : this.value();
    field.value = this.written(next);
    this.emit(next);
  }

  private written(value: number | null): string {
    return value === null ? '' : this.format().format(value);
  }

  private emit(next: number | null): void {
    if (next !== null && next !== this.value()) {
      this.valueChange.emit(next);
    }
  }
}
