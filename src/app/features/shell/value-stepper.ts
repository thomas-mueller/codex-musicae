import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService, translateSignal } from '@jsverse/transloco';

import { nextStep, roundToRange } from '../../core';
import type { ParamRange } from '../../core';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';

/**
 * DET-030: a number with full-size − and + buttons; it can also be typed. A button goes to the next multiple of the step and
 * is disabled at its limit. A typed value need not be one: it is only rounded to the precision and moved into the range.
 *
 * I18-008: the number is written as in the app language, so the field is a text field (a number field would follow the
 * language of the browser); a typed comma or point is the decimal separator. It has the decimals of its precision.
 */
@Component({
  selector: 'app-value-stepper',
  imports: [LabelDirective, MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <button matIconButton [attr.data-testid]="testId() + '-minus'" appLabel="minus" disabledInteractive [disabled]="value() <= range().min" (click)="step(-1)"><mat-icon svgIcon="minus" /></button>
    <input
      #field
      type="text"
      [attr.inputmode]="range().precision < 1 ? 'decimal' : 'numeric'"
      [attr.data-testid]="testId()"
      [attr.aria-label]="labelKey() | transloco"
      [value]="shown()"
      (change)="type(field)"
      (keydown.arrowUp)="$event.preventDefault(); step(1)"
      (keydown.arrowDown)="$event.preventDefault(); step(-1)"
    />
    @if (unit()) {
      <span class="unit">{{ unit() }}</span>
    }
    <button matIconButton [attr.data-testid]="testId() + '-plus'" appLabel="plus" disabledInteractive [disabled]="value() >= range().max" (click)="step(1)"><mat-icon svgIcon="plus" /></button>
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
  private readonly language = toSignal(inject(TranslocoService).langChanges$, { requireSync: true });
  /** As many decimals as the precision has, also for a whole number: 1.0 where tenths can be set. */
  private readonly format = computed(() => {
    const decimals = String(this.range().precision).split('.')[1]?.length ?? 0;
    return new Intl.NumberFormat(this.language(), { useGrouping: false, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  });
  protected readonly shown = computed(() => this.format().format(this.value()));

  protected step(direction: 1 | -1): void {
    this.emit(nextStep(this.value(), direction, this.range()));
  }

  /** An empty or unreadable entry is dropped; a value that was moved may leave the bound one as it was, so it is written back. */
  protected type(field: HTMLInputElement): void {
    const text = field.value.trim().replace(',', '.');
    const typed = text === '' ? Number.NaN : Number(text);
    const next = Number.isFinite(typed) ? roundToRange(typed, this.range()) : this.value();
    field.value = this.format().format(next);
    this.emit(next);
  }

  private emit(next: number): void {
    if (next !== this.value()) {
      this.valueChange.emit(next);
    }
  }
}
