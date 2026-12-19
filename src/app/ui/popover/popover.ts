import { CdkConnectedOverlay } from '@angular/cdk/overlay';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, booleanAttribute, ChangeDetectionStrategy, Component, computed, contentChild, ElementRef, input, output, TemplateRef, viewChild } from '@angular/core';

type PopoverSide = 'above' | 'below' | 'after' | 'before';

/** A position and the classes the library gives the pane while it uses it: the side the panel opens to, the edge it lines up with. */
function at(side: PopoverSide, edge: 'start' | 'end' | 'top' | 'bottom', position: ConnectedPosition): ConnectedPosition {
  return { ...position, panelClass: [`cm-popover-to-${side}`, `cm-popover-at-${edge}`] };
}

const below: ConnectedPosition[] = [
  at('below', 'start', { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' }),
  at('below', 'end', { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' }),
];
const above: ConnectedPosition[] = [
  at('above', 'start', { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' }),
  at('above', 'end', { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' }),
];
/** Right or left of a control of a vertical strip, never the other way; downward, or upward from a control low down. */
const after: ConnectedPosition[] = [
  at('after', 'top', { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top' }),
  at('after', 'bottom', { originX: 'end', originY: 'bottom', overlayX: 'start', overlayY: 'bottom' }),
];
const before: ConnectedPosition[] = [
  at('before', 'top', { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top' }),
  at('before', 'bottom', { originX: 'start', originY: 'bottom', overlayX: 'end', overlayY: 'bottom' }),
];

/** The same, with the lower edge first: a panel that grows later grows upward, its first content stays where it was. */
const afterGrowingUp: ConnectedPosition[] = [after[1]!, after[0]!];
const beforeGrowingUp: ConnectedPosition[] = [before[1]!, before[0]!];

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
      [cdkConnectedOverlayPositions]="positions()"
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
  /** Beside a control of a strip: with `bottom` its lower edge lines up with the control first, so a panel that gets taller grows upward. */
  readonly anchor = input<'top' | 'bottom'>('top');
  readonly dismissed = output<void>();
  protected readonly paneClasses = ['cm-popover-pane'];
  protected readonly passiveClasses = ['cm-popover-pane', 'cm-popover-passive'];
  protected readonly positions = computed<ConnectedPosition[]>(() => {
    const side = this.side();
    const up = this.anchor() === 'bottom';
    return side === 'after' && up ? afterGrowingUp : side === 'before' && up ? beforeGrowingUp : { above, below, after, before }[side];
  });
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
