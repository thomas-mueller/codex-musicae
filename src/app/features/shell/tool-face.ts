import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

import { TUNABLES } from '../../../config/tunables';
import type { IconKey } from '../../ui/icons/icon-key';
import { StampGlyph } from '../annotation/stamp-glyph';

/** What a tool control shows: its icon, or the stamp it places (ANN-036). */
@Component({
  selector: 'app-tool-face',
  imports: [MatIcon, StampGlyph],
  template: `
    @if (symbol(); as stamp) {
      <app-stamp-glyph [symbol]="stamp" [span]="span" [emPx]="emPx" />
    } @else if (icon(); as name) {
      <mat-icon [class.cm-turned-icon]="name === 'jump'" [svgIcon]="name" />
    }
  `,
  // As wide as an icon and part of the text line, as a toggle's label expects (UIX-047); a larger stamp overflows into the padding.
  styles: `
    :host { display: inline-flex; justify-content: center; align-items: center; width: var(--cm-icon-size); vertical-align: middle; }
    app-stamp-glyph { flex: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolFace {
  readonly icon = input<IconKey | null>(null);
  readonly symbol = input<string | null>(null);
  /** The stamp fills the control, so that small signs can be told apart. */
  protected readonly span = TUNABLES.stamps.menuSpanEm;
  protected readonly emPx = TUNABLES.layout.minTouchTargetPx / TUNABLES.stamps.menuSpanEm;
}
