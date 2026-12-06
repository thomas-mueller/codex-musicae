import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, contentChild, input, output, TemplateRef } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatList, MatListItem, MatListSubheaderCssMatStyler } from '@angular/material/list';
import { MatOption, MatSelect, MatSelectTrigger } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';

interface RowBase {
  readonly id: string;
  /** Translation key of the name. */
  readonly labelKey: string;
}

interface ChoiceRowOption {
  readonly value: string;
  readonly labelKey: string;
  readonly disabled: boolean;
}

/** One setting. A number row is drawn by the template the page's user projects, which gets the row's id. */
export type SettingsRow =
  | (RowBase & { readonly kind: 'switch'; readonly checked: boolean; readonly disabled: boolean })
  | (RowBase & { readonly kind: 'choice'; readonly value: string; readonly options: readonly ChoiceRowOption[]; readonly disabled: boolean })
  | (RowBase & { readonly kind: 'number' });

export interface SettingsSection {
  readonly id: string;
  readonly titleKey: string;
  readonly rows: readonly SettingsRow[];
}

/** A page of settings: a title with a button next to it, and headed sections of named controls, names left and controls right. */
@Component({
  selector: 'app-settings-page',
  imports: [MatButton, MatFormField, MatIcon, MatList, MatListItem, MatListSubheaderCssMatStyler, MatOption, MatSelect, MatSelectTrigger, MatSlideToggle, NgTemplateOutlet, TranslocoPipe],
  template: `
    <div class="content">
      <header>
        <h1>{{ titleKey() | transloco }}</h1>
        <button matButton class="action" (click)="acted.emit()">
          <span>{{ action().labelKey | transloco }}</span>
          <mat-icon iconPositionEnd [svgIcon]="action().icon" />
        </button>
      </header>
      @for (section of sections(); track section.id) {
        <section [attr.data-group]="section.id" [attr.aria-labelledby]="'settings-group-' + section.id">
          <h2 matSubheader [id]="'settings-group-' + section.id">{{ section.titleKey | transloco }}</h2>
          <mat-list class="cm-wrapping-list">
            @for (row of section.rows; track row.id) {
              <mat-list-item>
                <div class="row" [attr.data-setting]="row.id">
                  @switch (row.kind) {
                    @case ('switch') {
                      <label [id]="'setting-name-' + row.id" [attr.for]="toggle.buttonId">{{ row.labelKey | transloco }}</label>
                      <mat-slide-toggle #toggle [aria-labelledby]="'setting-name-' + row.id" [checked]="row.checked" [disabled]="row.disabled" (change)="switched.emit({ id: row.id, checked: $event.checked })" />
                    }
                    @case ('choice') {
                      <span [id]="'setting-name-' + row.id">{{ row.labelKey | transloco }}</span>
                      <mat-form-field class="cm-sized-field" appearance="outline" subscriptSizing="dynamic">
                        <mat-select
                          [attr.aria-labelledby]="'setting-name-' + row.id"
                          [attr.data-value]="row.value"
                          [value]="row.value"
                          [disabled]="row.disabled"
                          (selectionChange)="chosen.emit({ id: row.id, value: $event.value })"
                        >
                          <!-- the chosen entry may wrap, so a long text is never cut off -->
                          <mat-select-trigger>
                            @for (option of row.options; track option.value) {
                              @if (option.value === row.value) {
                                {{ option.labelKey | transloco }}
                              }
                            }
                          </mat-select-trigger>
                          @for (option of row.options; track option.value) {
                            <mat-option [value]="option.value" [attr.data-value]="option.value" [disabled]="option.disabled">{{ option.labelKey | transloco }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    }
                    @case ('number') {
                      <!-- no label element, which would press the first button on a tap on the name -->
                      <span>{{ row.labelKey | transloco }}</span>
                      <!-- the control is drawn by the projected template, so it is wrapped to be a cell of this grid -->
                      <span><ng-container *ngTemplateOutlet="numberControl(); context: { $implicit: row.id }" /></span>
                    }
                  }
                </div>
              </mat-list-item>
            }
          </mat-list>
        </section>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--cm-settings-gap); }
    .action { display: inline-flex; align-items: center; }
    .action mat-icon { margin-block: 0; align-self: center; }
    h1 { margin: 0; font-size: var(--mat-sys-headline-small-size); font-weight: bold; }
    section { margin-bottom: var(--cm-settings-gap); }
    /* a section's title is smaller than the page's and in the accent color */
    h2 { margin: var(--cm-settings-gap) 0 0; font-size: var(--mat-sys-title-small-size); font-weight: bold; color: var(--mat-sys-primary); }
    /* Two equal columns: the names left-aligned (a long one wraps), the controls right-aligned. A dropdown takes 80% of its column. */
    .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; column-gap: var(--cm-settings-gap); width: 100%; min-height: var(--cm-touch-target); white-space: normal; }
    .row > :first-child { overflow-wrap: anywhere; }
    .row > :nth-child(2) { justify-self: end; min-width: 0; max-width: 100%; }
    /* a bit of air between the settings, so that one with a wrapped name stays apart from the next */
    mat-list-item { padding-block: var(--cm-settings-gap); }
    mat-form-field { width: 80%; }
    .version { margin: var(--cm-settings-gap) 0 0; text-align: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  /** Translation key of the title, and the button next to it. */
  readonly titleKey = input.required<string>();
  readonly action = input.required<{ readonly icon: string; readonly labelKey: string }>();
  readonly sections = input.required<readonly SettingsSection[]>();
  readonly switched = output<{ id: string; checked: boolean }>();
  readonly chosen = output<{ id: string; value: string }>();
  /** The button next to the title was pressed. */
  readonly acted = output<void>();
  protected readonly numberControl = contentChild.required<TemplateRef<{ $implicit: string }>>(TemplateRef);
}
