import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';
import { MatCard } from '@angular/material/card';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatIconButton } from '@angular/material/button';
import { LabelDirective } from '../../ui/button/label.directive';
import { MatIcon } from '@angular/material/icon';


/** Popup id of the text field; it closes like any popup (outside tap, Back). */
export const POPUP_MARK_TEXT = 'markText';

/** MRK-032: the user text of the selected mark. Enter or the confirm icon saves it, Escape leaves it as it was. */
@Component({
  selector: 'app-mark-text',
  imports: [LabelDirective, MatCard, MatFormField, MatIcon, MatIconButton, MatInput, TranslocoPipe],
  template: `
    <mat-card>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <input
          #field
          matInput
          type="text"
          data-testid="mark-text-input"
          [attr.aria-label]="'a11y.markText' | transloco"
          [value]="text()"
          (change)="textChange.emit(field.value.trim())"
          (keydown.enter)="confirm()"
          (keydown.escape)="closed.emit()"
        />
      </mat-form-field>
      <button matIconButton data-testid="mark-text-confirm" appLabel="confirm" (click)="confirm()"><mat-icon svgIcon="confirm" /></button>
    </mat-card>
  `,
  styles: `
    :host { display: inline-flex; }
    mat-card { flex-direction: row; align-items: center; gap: var(--cm-stepper-gap); padding: var(--cm-chip-padding); }
    mat-form-field { width: var(--cm-mark-text-width); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-popup': '', 'data-testid': 'mark-text' },
})
export class MarkText {
  readonly text = input('');
  /** The trimmed text; empty removes it. */
  readonly textChange = output<string>();
  readonly closed = output<void>();

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  constructor() {
    // preventScroll: opening the field must not move the page under it (MRK-029)
    afterNextRender(() => this.field().nativeElement.focus({ preventScroll: true }));
  }

  protected confirm(): void {
    this.textChange.emit(this.field().nativeElement.value.trim());
    this.closed.emit();
  }
}
