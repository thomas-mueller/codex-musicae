import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { CLOCK } from '../../state/clock';
import { SlideNavStore } from '../../state/slide-nav.store';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import type { StyledTool } from '../../state/tool-settings.store';

/** After a change of thickness on a touch screen: the new stroke, as large as on screen, in the middle for a moment. ANN-027 */
@Component({
  selector: 'app-stroke-preview',
  template: `
    @if (dot(); as dot) {
      <span class="dot" data-testid="stroke-preview" [style.width.px]="dot.px" [style.height.px]="dot.px" [style.background]="dot.color" [style.opacity]="dot.opacity"></span>
    }
  `,
  styles: `
    /* A mouse or pen pointer shows the stroke with its cursor instead. */
    :host { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; pointer-events: none; }
    @media (pointer: coarse) {
      :host { display: flex; }
    }
    .dot { flex: none; border-radius: 50%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StrokePreview {
  private readonly settings = inject(ToolSettingsStore);
  private readonly nav = inject(SlideNavStore);
  private readonly clock = inject(CLOCK);
  protected readonly dot = signal<{ readonly px: number; readonly color: string; readonly opacity: number } | null>(null);
  /** A change made before this view existed is not shown again. */
  private shown = this.settings.widthChange()?.seq;
  private cancel: (() => void) | null = null;

  constructor() {
    effect(() => {
      const change = this.settings.widthChange();
      if (change !== null && change.seq !== this.shown) {
        this.shown = change.seq;
        untracked(() => this.show(change.tool));
      }
    });
    inject(DestroyRef).onDestroy(() => this.cancel?.());
  }

  private show(tool: StyledTool): void {
    const { widthPt, color, opacity } = this.settings.style(tool);
    this.cancel?.();
    this.dot.set({ px: widthPt * this.nav.displayScale() * this.nav.view().zoom, color, opacity });
    this.cancel = this.clock.schedule(TUNABLES.annotation.previewMs, () => this.dot.set(null));
  }
}
