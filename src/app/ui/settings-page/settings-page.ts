import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, contentChild, input, output, TemplateRef } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatList, MatListItem, MatListSubheaderCssMatStyler } from '@angular/material/list';
import { MatOption, MatSelect, MatSelectTrigger } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { TranslocoPipe } from '@jsverse/transloco';

interface RowBase {
  readonly id: string;
  /** Translation key of the name. */
  readonly labelKey: string;
  /** Translation key of an explanation under the name. */
  readonly hintKey?: string;
  /** A title that rows following each other share; it is shown above the first, and the rows are indented under it. */
  readonly heading?: { readonly labelKey: string; readonly hintKey: string };
}

interface ChoiceRowOption {
  readonly value: string;
  readonly labelKey: string;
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

/**
 * Settings: a button on top, and headed sections of named controls. A switch or number stands at the right of its name, which
 * takes the rest of the width; a choice is a field over the full width with the name as its label.
 */
@Component({
  selector: 'app-settings-page',
  imports: [MatButton, MatFormField, MatIcon, MatLabel, MatList, MatListItem, MatListSubheaderCssMatStyler, MatOption, MatSelect, MatSelectTrigger, MatSlideToggle, NgTemplateOutlet, TranslocoPipe],
  template: `
    <div class="content">
      <header>
        <button matButton class="action" (click)="acted.emit()">
          <span>{{ action().labelKey | transloco }}</span>
          <mat-icon iconPositionEnd [svgIcon]="action().icon" />
        </button>
      </header>
      @for (section of sections(); track section.id) {
        <section [attr.data-group]="section.id" [attr.aria-labelledby]="'settings-group-' + section.id">
          <h2 matSubheader class="cm-page-section" [id]="'settings-group-' + section.id">{{ section.titleKey | transloco }}</h2>
          <mat-list class="cm-wrapping-list">
            @for (row of section.rows; track row.id; let index = $index) {
              @if (row.heading && row.heading.labelKey !== section.rows[index - 1]?.heading?.labelKey) {
                <mat-list-item>
                  <div class="heading">
                    {{ row.heading.labelKey | transloco }}
                    <span class="hint">{{ row.heading.hintKey | transloco }}</span>
                  </div>
                </mat-list-item>
              }
              <mat-list-item>
                <div class="row" [class.choice]="row.kind === 'choice'" [class.number]="row.kind === 'number'" [class.indented]="row.heading" [attr.data-setting]="row.id">
                  @switch (row.kind) {
                    @case ('switch') {
                      <div>
                        <label [id]="'setting-name-' + row.id" [attr.for]="toggle.buttonId">{{ row.labelKey | transloco }}</label>
                        @if (row.hintKey) {
                          <span class="hint" [id]="'setting-hint-' + row.id">{{ row.hintKey | transloco }}</span>
                        }
                      </div>
                      <mat-slide-toggle
                        #toggle
                        [aria-labelledby]="'setting-name-' + row.id"
                        [aria-describedby]="row.hintKey ? 'setting-hint-' + row.id : ''"
                        [checked]="row.checked"
                        [disabled]="row.disabled"
                        (change)="switched.emit({ id: row.id, checked: $event.checked })"
                      />
                    }
                    @case ('choice') {
                      <mat-form-field class="cm-sized-field" appearance="outline" subscriptSizing="dynamic">
                        <mat-label>{{ row.labelKey | transloco }}</mat-label>
                        <mat-select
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
                            <mat-option [value]="option.value" [attr.data-value]="option.value">{{ option.labelKey | transloco }}</mat-option>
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
    header { display: flex; justify-content: flex-end; }
    .action { display: inline-flex; align-items: center; }
    .action mat-icon { margin-block: 0; align-self: center; }
    section { margin-bottom: var(--cm-settings-gap); }
    /* the name takes what the control does not need */
    .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: var(--cm-settings-gap); box-sizing: border-box; width: 100%; min-height: var(--cm-touch-target); white-space: normal; overflow-wrap: anywhere; }
    .row.choice { grid-template-columns: minmax(0, 1fr); }
    /* a number control is wide: where the name would get less than its longest word, the control goes below, still at the right */
    .row.number { display: flex; flex-wrap: wrap; justify-content: flex-end; overflow-wrap: break-word; }
    .row.number > :first-child { flex: 1 1 min-content; }
    .row.indented { padding-inline-start: calc(var(--cm-gap) * 2); }
    .heading { white-space: normal; overflow-wrap: anywhere; }
    label { display: block; }
    .hint { display: block; font-size: var(--mat-sys-body-small-size); line-height: var(--mat-sys-body-small-line-height); color: var(--mat-sys-on-surface-variant); }
    /* air between the settings; the label of a field stands on its upper edge */
    mat-list-item { padding-block: var(--cm-settings-gap); }
    mat-form-field { width: 100%; padding-block-start: var(--cm-gap); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  /** The button on top. */
  readonly action = input.required<{ readonly icon: string; readonly labelKey: string }>();
  readonly sections = input.required<readonly SettingsSection[]>();
  readonly switched = output<{ id: string; checked: boolean }>();
  readonly chosen = output<{ id: string; value: string }>();
  /** The button on top was pressed. */
  readonly acted = output<void>();
  protected readonly numberControl = contentChild.required<TemplateRef<{ $implicit: string }>>(TemplateRef);
}
