import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, contentChild, input, output, TemplateRef } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatList, MatListItem, MatListSubheaderCssMatStyler } from '@angular/material/list';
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
  readonly selected: boolean;
  readonly disabled: boolean;
}

/** One setting. A number row is drawn by the template the page's user projects, which gets the row's id. */
export type SettingsRow =
  | (RowBase & { readonly kind: 'switch'; readonly checked: boolean; readonly disabled: boolean })
  | (RowBase & { readonly kind: 'choice'; readonly options: readonly ChoiceRowOption[]; readonly disabled: boolean })
  | (RowBase & { readonly kind: 'number' });

export interface SettingsSection {
  readonly id: string;
  readonly titleKey: string;
  readonly rows: readonly SettingsRow[];
  /** A button that ends the section. */
  readonly action: { readonly icon: string; readonly labelKey: string } | null;
}

/** A page of settings: headed sections of named controls, and a footnote that closes it. */
@Component({
  selector: 'app-settings-page',
  imports: [MatButton, MatFormField, MatIcon, MatInput, MatList, MatListItem, MatListSubheaderCssMatStyler, MatSlideToggle, NgTemplateOutlet, TranslocoPipe],
  template: `
    <div class="content">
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
                      <label [attr.for]="'setting-' + row.id">{{ row.labelKey | transloco }}</label>
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <select matNativeControl #select [id]="'setting-' + row.id" [disabled]="row.disabled" (change)="chosen.emit({ id: row.id, value: select.value })">
                          @for (option of row.options; track option.value) {
                            <option [value]="option.value" [disabled]="option.disabled" [selected]="option.selected">{{ option.labelKey | transloco }}</option>
                          }
                        </select>
                      </mat-form-field>
                    }
                    @case ('number') {
                      <!-- no label element, which would press the first button on a tap on the name -->
                      <span>{{ row.labelKey | transloco }}</span>
                      <ng-container *ngTemplateOutlet="numberControl(); context: { $implicit: row.id }" />
                    }
                  }
                </div>
              </mat-list-item>
            }
          </mat-list>
          @if (section.action; as action) {
            <button matButton="outlined" class="action" (click)="acted.emit(section.id)">
              <mat-icon [svgIcon]="action.icon" />
              <span>{{ action.labelKey | transloco }}</span>
            </button>
          }
        </section>
      }
      <p class="version" role="note" [attr.aria-label]="footnoteLabelKey() | transloco" [textContent]="footnote()"></p>
    </div>
  `,
  styles: `
    :host { display: block; }
    .content { max-width: var(--cm-settings-max-width); margin: 0 auto; padding: var(--cm-settings-gap); }
    section { margin-bottom: var(--cm-settings-gap); }
    h2 { margin: var(--cm-settings-gap) 0; font-weight: bold; }
    /* A long name or a long choice takes a line of its own. */
    .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--cm-settings-gap); min-height: var(--cm-touch-target); white-space: normal; }
    mat-form-field { width: var(--cm-settings-select-width); max-width: 100%; }
    .action { margin: var(--cm-settings-gap) var(--cm-settings-gap) 0; }
    .version { margin: var(--cm-settings-gap) 0 0; text-align: center; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  readonly sections = input.required<readonly SettingsSection[]>();
  readonly footnote = input.required<string>();
  /** Translation key of the footnote's accessible name. */
  readonly footnoteLabelKey = input.required<string>();
  readonly switched = output<{ id: string; checked: boolean }>();
  readonly chosen = output<{ id: string; value: string }>();
  /** The id of the section whose button was pressed. */
  readonly acted = output<string>();
  protected readonly numberControl = contentChild.required<TemplateRef<{ $implicit: string }>>(TemplateRef);
}
