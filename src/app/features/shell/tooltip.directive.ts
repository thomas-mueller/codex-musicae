import { booleanAttribute, DestroyRef, Directive, ElementRef, inject, input, Renderer2 } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { placeTooltip } from '../../core';
import type { Edges } from '../../core';

const TOOLTIP_CLASS = 'cm-tooltip';
const SAFE_AREA_CLASS = 'cm-safe-area';
/** On the control while its tooltip is shown: a dimmed control must then dim its icon only (see icon-button.css). */
const OPEN_CLASS = 'cm-tooltip-open';
const BOTTOM_AREA_SELECTOR = '[data-area="bottom"]';

/**
 * Tooltip text `tooltip.<key>` after hover delay (mouse) or long press (touch), below the control (above it in the bottom
 * bar), always inside the screen. After a touch it stays for a while, so that it can be read, or until the next touch.
 * A control that repeats while held shows it on hover only (UIX-039). The element is a child of the control but fixed to the window, so a container that
 * clips its content does not cut it off. UIX-027, UIX-028, UIX-039
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    '(pointerenter)': 'onEnter($event)',
    '(pointerleave)': 'onLeave($event)',
    '(pointerdown)': 'onDown($event)',
    '(pointerup)': 'onUp($event)',
    '(pointercancel)': 'hide()',
  },
})
export class TooltipDirective {
  readonly appTooltip = input.required<string>();
  readonly appTooltipHoverOnly = input(false, { transform: booleanAttribute });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private readonly transloco = inject(TranslocoService);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private element: HTMLElement | undefined;
  private stopOutsideListener: (() => void) | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected onEnter(event: Event): void {
    if ((event as PointerEvent).pointerType !== 'touch') {
      this.schedule(TUNABLES.layout.tooltipHoverDelayMs);
    }
  }

  protected onDown(event: Event): void {
    if ((event as PointerEvent).pointerType === 'touch' && !this.appTooltipHoverOnly()) {
      this.schedule(TUNABLES.layout.longPressMs);
    }
  }

  /** A lifted finger also "leaves" the control: that must not end the time to read. */
  protected onLeave(event: Event): void {
    if ((event as PointerEvent).pointerType !== 'touch') {
      this.hide();
    }
  }

  protected onUp(event: Event): void {
    if ((event as PointerEvent).pointerType === 'touch' && this.element) {
      this.linger();
    } else {
      this.hide();
    }
  }

  protected hide(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.stopOutsideListener?.();
    this.stopOutsideListener = undefined;
    if (this.element) {
      this.renderer.removeChild(this.host, this.element);
      this.renderer.removeClass(this.host, OPEN_CLASS);
      this.element = undefined;
    }
  }

  private schedule(delayMs: number): void {
    this.hide();
    this.timer = setTimeout(() => this.show(), delayMs);
  }

  /** Captured on the document, so that a touch that something else stops also ends the tooltip. */
  private linger(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), TUNABLES.layout.tooltipTouchLingerMs);
    const document = this.host.ownerDocument;
    const onNextDown = (): void => this.hide();
    this.stopOutsideListener?.();
    document.addEventListener('pointerdown', onNextDown, true);
    this.stopOutsideListener = () => document.removeEventListener('pointerdown', onNextDown, true);
  }

  private show(): void {
    const element = this.renderer.createElement('span') as HTMLElement;
    this.renderer.addClass(element, TOOLTIP_CLASS);
    this.renderer.setAttribute(element, 'role', 'tooltip');
    element.textContent = this.transloco.translate(`tooltip.${this.appTooltip()}`);
    this.renderer.addClass(this.host, OPEN_CLASS);
    this.renderer.appendChild(this.host, element);
    this.element = element;
    this.place(element);
  }

  private place(element: HTMLElement): void {
    const move = (left: number, top: number): void => {
      this.renderer.setStyle(element, 'left', `${left}px`);
      this.renderer.setStyle(element, 'top', `${top}px`);
    };
    move(0, 0); // measured where nothing narrows it
    const side = this.host.closest(BOTTOM_AREA_SELECTOR) ? 'above' : 'below';
    const position = placeTooltip(this.host.getBoundingClientRect(), element.getBoundingClientRect(), this.screen(), side, TUNABLES.layout.tooltipEdgeGapPx);
    move(position.left, position.top);
    // An ancestor with a transform becomes the reference of a fixed element: correct by what it shifted.
    const placed = element.getBoundingClientRect();
    move(2 * position.left - placed.left, 2 * position.top - placed.top);
  }

  /**
   * The window without its safe-area insets (notch, home indicator), measured with a probe that CSS lays out.
   * UNVERIFIED(ios): the insets are zero in every browser the tests run in.
   */
  private screen(): Edges {
    const body = this.host.ownerDocument.body;
    const probe = this.renderer.createElement('div') as HTMLElement;
    this.renderer.addClass(probe, SAFE_AREA_CLASS);
    this.renderer.appendChild(body, probe);
    const { left, top, right, bottom } = probe.getBoundingClientRect();
    this.renderer.removeChild(body, probe);
    return { left, top, right, bottom };
  }
}
