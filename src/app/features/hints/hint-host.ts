import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { translateSignal } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import type { HintId } from '../../core';
import { HintService } from '../../state/hint.service';
import { HintAnchors } from '../../ui/hint-anchor/hint-anchor';
import { HintBubble } from '../../ui/hint-bubble/hint-bubble';

/** The side of its control a bubble prefers: below the top bar, above the bottom bar and the floating button, beside the tool strip. HNT-007 */
const SIDE: Readonly<Record<HintId, 'above' | 'below' | 'after'>> = {
  openFile: 'below',
  detectionProgress: 'above',
  detectionTools: 'after',
  markTools: 'after',
  markJump: 'after',
  markBreak: 'after',
  annotationMode: 'below',
  penColor: 'after',
  toolsOrganization: 'above',
  toolsAnnotation: 'above',
  aspectRatio: 'above',
  slideMode: 'below',
};

const TARGET_CLASS = 'cm-hint-target';
/** The hints of one tool of the strip, whose anchor is a toggle and not a button element. HNT-001 */
const ONE_TOOL: readonly (HintId | null)[] = ['markJump', 'markBreak'];

/** Shows the hint that `HintService` names at its anchor. HNT-001, HNT-006, HNT-009 */
@Component({
  selector: 'app-hint-host',
  imports: [HintBubble],
  template: `
    @if (origin(); as element) {
      <app-hint-bubble
        [open]="true"
        [origin]="element"
        [side]="side()"
        [marginPx]="marginPx"
        [text]="text()"
        [position]="position()"
        [total]="total()"
        closeIcon="cancel"
        [closeAllLabel]="closeAllLabel()"
        (closedAll)="hints.dismissAll()"
      />
    }
  `,
  styles: ':host { display: contents; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // HNT-006: a tap anywhere closes the bubble and goes on to what it hits; the bubble itself takes none.
  host: { '(document:pointerdown)': 'hints.dismiss()' },
})
export class HintHost {
  protected readonly hints = inject(HintService);
  private readonly target = inject(HintAnchors).elementOf(this.hints.current);
  /** HNT-007: in a strip of two columns the bubble stands beside the strip, or it would cover the other column. */
  protected readonly origin = computed(() => {
    const element = this.target();
    return this.side() === 'after' ? (element?.closest<HTMLElement>('[data-columns="two"]') ?? element) : element;
  });
  /** HNT-011: where the hint stands in the workflow, of this many. */
  protected readonly total = computed(() => this.hints.applicable().length);
  protected readonly marginPx = TUNABLES.hints.marginPx;
  protected readonly position = computed(() => this.hints.applicable().indexOf(this.hints.current() ?? 'openFile') + 1);
  protected readonly side = computed(() => SIDE[this.hints.current() ?? 'openFile']);
  protected readonly text = translateSignal(computed(() => `hints.${this.hints.current() ?? 'openFile'}`));
  protected readonly closeAllLabel = translateSignal('a11y.hintsCloseAll');

  constructor() {
    // HNT-001: a hint that explains one button shows it as if it were hovered.
    effect((onCleanup) => {
      const element = this.target();
      if (element && (element.tagName === 'BUTTON' || ONE_TOOL.includes(this.hints.current()))) {
        element.classList.add(TARGET_CLASS);
        onCleanup(() => element.classList.remove(TARGET_CLASS));
      }
    });
  }
}
