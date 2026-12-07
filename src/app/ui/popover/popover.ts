import { CdkConnectedOverlay } from '@angular/cdk/overlay';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, booleanAttribute, ChangeDetectionStrategy, Component, contentChild, ElementRef, input, output, TemplateRef, viewChild } from '@angular/core';

type PopoverSide = 'above' | 'below' | 'after' | 'before';

const below: ConnectedPosition[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' },
];
const above: ConnectedPosition[] = [
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
];
/** Right or left of a control of a vertical strip, never the other way; downward, or upward from a control low down. */
const after: ConnectedPosition[] = [
  { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top' },
  { originX: 'end', originY: 'bottom', overlayX: 'start', overlayY: 'bottom' },
];
const before: ConnectedPosition[] = [
  { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top' },
  { originX: 'start', originY: 'bottom', overlayX: 'end', overlayY: 'bottom' },
];

/**
 * A panel of mixed content at a control (CDK connected overlay; Material has no popover). State opens it; a tap outside
 * is reported, and with a backdrop reaches nothing else. Esc is left to the app. The content is the projected template.
 */
@Component({
  selector: 'app-popover',
  imports: [CdkConnectedOverlay, NgTemplateOutlet],
  template: `
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayOrigin]="origin()"
      [cdkConnectedOverlayPositions]="positions[side()]"
      [cdkConnectedOverlayHasBackdrop]="backdrop()"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      [cdkConnectedOverlayPanelClass]="passthrough() ? passiveClasses : paneClasses"
      [cdkConnectedOverlayMatchWidth]="matchWidth()"
      [cdkConnectedOverlayDisableClose]="true"
      cdkConnectedOverlayPush
      cdkConnectedOverlayFlexibleDimensions
      (backdropClick)="dismissed.emit()"
    >
      <div #surface class="cm-popover" data-popup [attr.data-testid]="testId()" [style.--cm-popover-margin.px]="marginPx()"><ng-container [ngTemplateOutlet]="content()" /></div>
    </ng-template>
  `,
  styles: ':host { display: none; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Popover {
  readonly open = input.required<boolean>();
  readonly origin = input.required<HTMLElement>();
  readonly side = input<PopoverSide>('below');
  readonly backdrop = input(true);
  /** As wide as the control it opens at. */
  readonly matchWidth = input(false, { transform: booleanAttribute });
  readonly testId = input<string | null>(null);
  /** Empty space around the panel, in px: between it and its control, and between it and the window border. */
  readonly marginPx = input(0);
  /** Taps go through the panel to what lies under it (a hint bubble); only its buttons take them. */
  readonly passthrough = input(false, { transform: booleanAttribute });
  readonly dismissed = output<void>();
  protected readonly paneClasses = ['cm-popover-pane'];
  protected readonly passiveClasses = ['cm-popover-pane', 'cm-popover-passive'];
  protected readonly positions: Readonly<Record<PopoverSide, ConnectedPosition[]>> = { above, below, after, before };
  protected readonly content = contentChild.required(TemplateRef);
  private readonly surface = viewChild<ElementRef<HTMLElement>>('surface');
  private readonly overlay = viewChild(CdkConnectedOverlay);

  constructor() {
    // The library places the panel when it opens; content that changes its size asks to be placed again.
    afterRenderEffect((onCleanup) => {
      const element = this.surface()?.nativeElement;
      if (element && typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.overlay()?.overlayRef?.updatePosition());
        observer.observe(element);
        onCleanup(() => observer.disconnect());
      }
    });
  }
}
