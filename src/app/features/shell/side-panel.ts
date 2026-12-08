import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIcon } from '@angular/material/icon';
import { MatToolbar } from '@angular/material/toolbar';
import { TranslocoPipe } from '@jsverse/transloco';

import { APP_ICON } from '../../../config/app-icon';
import { TUNABLES } from '../../../config/tunables';

import { APP_VERSION } from '../../ports/app-version';
import { EditionStore } from '../../state/edition.store';
import { UiStore } from '../../state/ui.store';
import { LabelDirective } from '../../ui/button/label.directive';
import { HelpView } from '../help/help-view';
import { InfoView } from '../help/info-view';
import { SettingsView } from '../settings/settings-view';
import { DocumentView } from './document-view';

/**
 * UIX-068: the content of the sidenav: a title row (app icon and name with edition and version) with the close button, as tall as
 * the top bar, and the areas. Document is open at first. The other areas are loaded when first opened, outside the initial bundle.
 */
@Component({
  selector: 'app-side-panel',
  imports: [DocumentView, HelpView, InfoView, LabelDirective, MatExpansionModule, MatIcon, MatIconButton, MatToolbar, SettingsView, TranslocoPipe],
  template: `
    <mat-toolbar>
      <span class="title" data-testid="sidenav-title">
        <img [src]="icon" alt="" />{{ appName }}<span class="marks"><sup>{{ 'help.info.editionShort.' + editions.edition | transloco }}</sup><sub>{{ version }}</sub></span>
      </span>
      <button matIconButton appLabel="closeSidenav" (click)="ui.closeSidenav()"><mat-icon svgIcon="cancel" /></button>
    </mat-toolbar>
    <mat-accordion multi displayMode="flat">
      <mat-expansion-panel class="cm-area" data-side-area="document" expanded>
        <mat-expansion-panel-header>
          <mat-panel-title><mat-icon svgIcon="document" />{{ 'a11y.document' | transloco }}</mat-panel-title>
        </mat-expansion-panel-header>
        <app-document-view />
      </mat-expansion-panel>
      <mat-expansion-panel class="cm-area" data-side-area="settings">
        <mat-expansion-panel-header>
          <mat-panel-title><mat-icon svgIcon="settings" />{{ 'a11y.settings' | transloco }}</mat-panel-title>
        </mat-expansion-panel-header>
        <ng-template matExpansionPanelContent>
          @defer (on immediate) {
            <app-settings-view />
          }
        </ng-template>
      </mat-expansion-panel>
      <mat-expansion-panel class="cm-area" data-side-area="help">
        <mat-expansion-panel-header>
          <mat-panel-title><mat-icon svgIcon="help" />{{ 'a11y.help' | transloco }}</mat-panel-title>
        </mat-expansion-panel-header>
        <ng-template matExpansionPanelContent>
          @defer (on immediate) {
            <app-help-view />
          }
        </ng-template>
      </mat-expansion-panel>
      <mat-expansion-panel class="cm-area" data-side-area="info">
        <mat-expansion-panel-header>
          <mat-panel-title><mat-icon svgIcon="info" />{{ 'help.info.title' | transloco }}</mat-panel-title>
        </mat-expansion-panel-header>
        <ng-template matExpansionPanelContent>
          @defer (on immediate) {
            <app-info-view />
          }
        </ng-template>
      </mat-expansion-panel>
    </mat-accordion>
  `,
  styles: `
    :host { display: block; padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) 0; overflow-wrap: anywhere; }
    /* the title row stays while the areas scroll */
    mat-toolbar { position: sticky; top: 0; z-index: 2; box-sizing: border-box; height: calc(var(--cm-bar-height) + env(safe-area-inset-top)); justify-content: space-between; gap: var(--cm-gap); padding: env(safe-area-inset-top) var(--cm-gap) 0 calc(var(--cm-gap) * 2); }
    .title { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    /* the edition raised, the version lowered, one above the other behind the name */
    .marks { display: inline-flex; flex-direction: column; margin-inline-start: var(--cm-gap); vertical-align: middle; font-size: var(--mat-sys-label-small-size); line-height: var(--mat-sys-label-small-line-height); }
    img { width: var(--cm-icon-size); height: var(--cm-icon-size); margin-inline-end: calc(var(--cm-gap) * 2); vertical-align: middle; }
    sup, sub { position: static; font-size: inherit; line-height: inherit; }
    mat-panel-title { align-items: center; gap: calc(var(--cm-gap) * 2); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidePanel {
  protected readonly ui = inject(UiStore);
  protected readonly editions = inject(EditionStore);
  protected readonly version = inject(APP_VERSION);
  protected readonly appName = TUNABLES.identity.appName;
  protected readonly icon = APP_ICON;
}
