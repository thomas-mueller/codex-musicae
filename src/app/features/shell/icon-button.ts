import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { StampGlyph } from '../annotation/stamp-glyph';
import { LongPressDirective } from '../organization/long-press.directive';
import { MatIcon } from '@angular/material/icon';
import { IconKey } from '../../ui/icons/icon-key';
import { TooltipDirective } from './tooltip.directive';

/** Icon-only control (an icon or a stamp): monochrome, toggled/disabled looks, aria-label from a11y.<labelKey>. UIX-007, 011, 012, GEN-010 */
@Component({
  selector: 'button[appIconButton]',
  imports: [MatIcon, StampGlyph],
  hostDirectives: [{ directive: TooltipDirective, inputs: ['appTooltip: labelKey', 'appTooltipHoverOnly: hoverTooltipOnly'] }],
  template: `
    @if (symbol(); as stamp) {
      <app-stamp-glyph [symbol]="stamp" [span]="symbolSpan" [emPx]="symbolEmPx" />
    } @else if (icon(); as name) {
      <mat-icon [svgIcon]="name" />
    }
  `,
  styleUrl: './icon-button.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    '[attr.aria-label]': 'label()',
    '[attr.aria-pressed]': 'toggled() ? true : null',
    '[attr.aria-disabled]': 'disabled() ? true : null',
    '[attr.tabindex]': 'disabled() ? -1 : null',
    '[class.toggled]': 'toggled()',
    '[class.disabled]': 'disabled()',
    '(click)': 'onClick()',
  },
})
export class IconButton {
  readonly icon = input<IconKey | null>(null);
  /** ANN-036: a stamp shown in place of an icon. */
  readonly symbol = input<string | null>(null);
  /** The stamp fills the button, so that small signs can be told apart. */
  protected readonly symbolSpan = TUNABLES.stamps.menuSpanEm;
  protected readonly symbolEmPx = TUNABLES.layout.minTouchTargetPx / TUNABLES.stamps.menuSpanEm;
  readonly labelKey = input.required<string>();
  readonly toggled = input(false);
  readonly disabled = input(false);
  readonly pressed = output<void>();
  /** Present when the host button also has `appLongPress`: the click that ends a long press is not a tap. */
  private readonly longPress = inject(LongPressDirective, { optional: true, self: true });
  protected readonly label = translateSignal(computed(() => `a11y.${this.labelKey()}`));

  protected onClick(): void {
    if (this.longPress?.consumeClick()) {
      return;
    }
    if (!this.disabled()) {
      this.pressed.emit();
    }
  }
}
