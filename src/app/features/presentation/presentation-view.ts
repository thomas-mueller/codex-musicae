import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';

import { TUNABLES } from '../../../config/tunables';
import type { DocumentStore } from '../../state/document.store';
import { CLOCK } from '../../state/clock';
import { SlideView } from '../slides/slide-view';
import { presentationProgress } from './progress';

/** Presentation mode: only the slide stage and a thin progress line. The cursor hides while idle. UIX-009, UIX-019, UIX-020 */
@Component({
  selector: 'app-presentation-view',
  imports: [MatProgressBar, SlideView],
  template: `
    <app-slide-view [document]="document()" />
    @if (progress() !== null) {
      <mat-progress-bar class="progress cm-progress" aria-hidden="true" data-testid="progress-line" mode="determinate" [value]="(progress() ?? 0) * 100" />
    }
  `,
  styles: `
    :host { position: relative; display: block; width: 100%; height: 100%; }
    :host(.cursor-hidden) { cursor: none; }
    .progress { position: absolute; left: 0; bottom: env(safe-area-inset-bottom); pointer-events: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // TST: the browser tests read the position here, as full screen mode shows no number
    '[attr.data-slide]': 'document().currentSlideIndex() + 1',
    '[attr.data-slides]': 'document().detectionComplete() ? document().slideCount() : null',
    '[class.cursor-hidden]': 'cursorHidden()',
    '(pointermove)': 'onMove()',
  },
})
export class PresentationView {
  readonly document = input.required<DocumentStore>();

  private readonly clock = inject(CLOCK);
  private cancelHide: (() => void) | null = null;
  protected readonly cursorHidden = signal(false);
  protected readonly progress = computed(() => presentationProgress(this.document().currentSlideIndex(), this.document().slideCount()));

  constructor() {
    this.armTimer();
    inject(DestroyRef).onDestroy(() => this.cancelHide?.());
  }

  protected onMove(): void {
    this.cursorHidden.set(false);
    this.armTimer();
  }

  private armTimer(): void {
    this.cancelHide?.();
    this.cancelHide = this.clock.schedule(TUNABLES.layout.cursorHideMs, () => this.cursorHidden.set(true));
  }
}
