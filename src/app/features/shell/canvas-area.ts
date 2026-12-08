import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatFabButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { PointerStage } from '../../input/pointer-input';
import { OrganizationViewer } from '../organization/organization-viewer';
import { PresentationView } from '../presentation/presentation-view';
import { SessionStore } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { LabelDirective } from '../../ui/button/label.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';

/** Middle row: canvas grey with the organization viewer or the slides of full screen mode. GEN-008, UIX-070 */
@Component({
  selector: 'app-canvas-area',
  imports: [HintAnchorDirective, LabelDirective, MatFabButton, MatIcon, OrganizationViewer, PointerStage, PresentationView],
  template: `
    <div class="content" appPointerStage>
      @if (organizationDocument(); as doc) {
        <app-organization-viewer [document]="doc" />
      }
      @if (presentationDocument(); as doc) {
        <app-presentation-view [document]="doc" />
      }
    </div>
    @if (ui.mode() === 'organization') {
      <!-- UIX-070: floats over the pages, outside their pointer input; PLT-004: the mode is set inside the tap -->
      <button
        matFab
        class="full-screen"
        appLabel="fullScreen"
        appHintAnchor="slideMode"
        disabledInteractive
        [disabled]="!organizationDocument()"
        (click)="ui.setMode('presentation')"
      >
        <mat-icon svgIcon="fullScreen" />
      </button>
    }
  `,
  styles: `
    :host { display: block; position: relative; min-height: 0; min-width: 0; background: var(--cm-canvas-grey); isolation: isolate; }
    .content { width: 100%; height: 100%; }
    /* above the layers of the pages (z-index up to 3) */
    .full-screen { position: absolute; z-index: 4; right: var(--cm-fab-inset); bottom: var(--cm-fab-inset); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CanvasArea {
  private readonly session = inject(SessionStore);
  protected readonly ui = inject(UiStore);

  /** ORG-001: the viewer is shown in organization mode while the active tab is ready. */
  protected readonly organizationDocument = computed(() => {
    const doc = this.session.activeDocument();
    return this.ui.mode() === 'organization' && doc?.status() === 'ready' ? doc : null;
  });

  /** UIX-009: presentation mode shows the slide stage only. */
  protected readonly presentationDocument = computed(() => {
    const doc = this.session.activeDocument();
    return this.ui.mode() === 'presentation' && doc?.status() === 'ready' ? doc : null;
  });
}
