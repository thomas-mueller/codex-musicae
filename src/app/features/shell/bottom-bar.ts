import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { bookmarkTicks, PERCENT_MAX } from '../../core';
import { DetectionService } from '../../state/detection.service';
import { HeldStep } from '../../state/held-step';
import { OrgViewStore } from '../../state/org-view.store';
import { TUNABLES } from '../../../config/tunables';
import { UiStore } from '../../state/ui.store';
import { markColor } from '../organization/mark-color';
import { LongPressDirective } from '../../ui/long-press.directive';
import { Popover } from '../../ui/popover/popover';
import { MatIcon } from '@angular/material/icon';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { MatTooltip } from '@angular/material/tooltip';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MenuOpenDirective } from '../../ui/menu/menu-open.directive';
import { HintAnchorDirective } from '../../ui/hint-anchor/hint-anchor';
import { LabelDirective } from '../../ui/button/label.directive';

const POPUP_SLIDER = 'slider';
const POPUP_ZOOM_LEVELS = 'zoom-levels';

/** Page navigation, indicator or slider, zoom, per size class. UIX-004, 005, 006 */
@Component({
  selector: 'app-bottom-bar',
  imports: [HintAnchorDirective, LabelDirective, LongPressDirective, MatButton, MatDivider, MatIcon, MatIconButton, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger, MatProgressBar, MatSlider, MatSliderThumb, MatTooltip, MenuOpenDirective, Popover, TranslocoPipe],
  templateUrl: './bottom-bar.html',
  styleUrl: './bars.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomBar {
  /** The bar itself: the compact slider opens above it. */
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  private readonly detection = inject(DetectionService);
  private readonly held = inject(HeldStep);
  private stopHold: (() => void) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.endHold());
  }
  protected readonly sliderId = POPUP_SLIDER;
  protected readonly zoomLevelsId = POPUP_ZOOM_LEVELS;
  protected readonly zoomLevels = TUNABLES.zoom.percentages;
  protected readonly percentSign = TUNABLES.layout.percentSign;
  protected readonly zoomLevelsOpen = computed(() => this.store.popup()?.id === POPUP_ZOOM_LEVELS && !this.zoomMenuDisabled());
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');

  /** ORG-006: the controls follow the page view. */
  protected readonly previousDisabled = computed(() => !this.view.canPrevious());
  protected readonly nextDisabled = computed(() => !this.view.canNext());
  protected readonly zoomOutDisabled = computed(() => !this.view.canZoomOut());
  protected readonly zoomInDisabled = computed(() => !this.view.canZoomIn());
  protected readonly zoomMenuDisabled = computed(() => !this.view.active());
  /** ORG-058: the current zoom as a percentage of the real size; 0 without a page. */
  protected readonly zoomPercent = computed(() => (this.view.active() ? this.view.zoomPercent() : 0));
  /** ORG-058: that, as text; empty without a page, where the style shows the bare sign. */
  protected readonly zoomPercentText = computed(() => (this.zoomPercent() > 0 ? `${this.zoomPercent()}${TUNABLES.layout.percentSign}` : ''));
  /** ORG-058: the fit the view is in, marked in the zoom menu. */
  protected readonly fitted = computed<'page' | 'width' | null>(() => {
    if (TUNABLES.zoom.orgDefault === 'fitPage' && this.view.document()?.orgZoom() === 1) {
      return 'page';
    }
    const width = this.view.viewport().width;
    return Math.abs(this.view.pagesWidth() - width) <= width * TUNABLES.zoom.fitEpsilon ? 'width' : null;
  });
  protected readonly sliderDisabled = computed(() => !this.view.active());
  protected readonly sliderMax = computed(() => this.view.pageCount());
  protected readonly sliderValue = computed(() => this.view.currentPage() + 1);
  /** ORG-068: where the bookmarks lie on the slider, in their colors. */
  protected readonly bookmarkMarks = computed(() => {
    const doc = this.view.document();
    return doc === null
      ? []
      : bookmarkTicks(doc.systemMarks(), this.view.pageCount(), TUNABLES.colors.bookmarkPalette.length).map((tick) => ({
          pageIndex: tick.pageIndex,
          at: tick.at,
          color: markColor('bookmark', tick.colorIndex),
          text: tick.text,
        }));
  });
  /** ORG-064: while all pages are detected, how many of them are done, in percent, then full for a moment; else null. */
  protected readonly detected = computed(() => {
    const doc = this.view.document();
    if (!doc) {
      return null;
    }
    const running = this.view.detecting();
    if (running !== 'all') {
      return running === null && this.detection.justFinished() === doc ? PERCENT_MAX : null;
    }
    const { done, total } = doc.detectionProgress();
    return total > 0 ? (done / total) * PERCENT_MAX : 0;
  });
  /** ORG-064: "x / n", empty when there is nothing to show. */
  protected readonly indicatorText = computed(() => {
    const page = this.view.currentPage();
    return this.view.active() && page >= 0 ? `${page + 1}${TUNABLES.layout.indicatorSeparator}${this.view.pageCount()}` : '';
  });

  /** NAV-029: the long press is over, so the first repetition is due at once. */
  protected startHold(direction: 1 | -1): void {
    this.endHold();
    this.stopHold = this.held.hold(direction, () => (direction === 1 ? this.view.next() : this.view.previous()), 0);
  }

  protected endHold(): void {
    this.stopHold?.();
    this.stopHold = null;
  }

  protected onFitPage(): void {
    this.view.zoomReset();
    this.store.closePopup();
  }

  protected onFitWidth(): void {
    this.view.zoomFitWidth();
    this.store.closePopup();
  }

  protected zoomTo(percent: number): void {
    this.view.zoomToPercent(percent);
    this.store.closePopup();
  }

  /** ORG-068: a tap on the tick of a bookmark goes to its page. */
  protected goToTick(pageIndex: number): void {
    this.view.goToPage(pageIndex, false);
  }

  protected onSlide(event: Event): void {
    this.view.goToPage(Number((event.target as HTMLInputElement).value) - 1, false);
  }
}
