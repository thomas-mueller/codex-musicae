import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { counterText } from '../../core';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { HeldStep } from '../../state/held-step';
import { OrgViewStore } from '../../state/org-view.store';
import { TUNABLES } from '../../../config/tunables';
import { SlideNavStore } from '../../state/slide-nav.store';
import { UiStore } from '../../state/ui.store';
import { LongPressDirective } from '../../ui/long-press.directive';
import { Popover } from '../../ui/popover/popover';
import { MatIcon } from '@angular/material/icon';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MenuOpenDirective } from '../../ui/menu/menu-open.directive';
import { ControlledToggleDirective } from '../../ui/button/controlled-toggle.directive';
import { LabelDirective } from '../../ui/button/label.directive';

const POPUP_OVERFLOW_BOTTOM = 'overflow-bottom';
export const POPUP_SLIDER = 'slider';
const POPUP_ZOOM_LEVELS = 'zoom-levels';

/** Navigation, indicator/slider, zoom and overflow, per mode and size class. UIX-004, 005, 006 */
@Component({
  selector: 'app-bottom-bar',
  imports: [ControlledToggleDirective, LabelDirective, LongPressDirective, MatButton, MatButtonToggle, MatIcon, MatIconButton, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger, MatSlider, MatSliderThumb, MenuOpenDirective, Popover, TranslocoPipe],
  templateUrl: './bottom-bar.html',
  styleUrl: './bars.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomBar {
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  protected readonly nav = inject(SlideNavStore);
  protected readonly aspect = inject(AspectRatioService);
  private readonly held = inject(HeldStep);
  private stopHold: (() => void) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.endHold());
  }
  protected readonly overflowId = POPUP_OVERFLOW_BOTTOM;
  protected readonly sliderId = POPUP_SLIDER;
  protected readonly zoomLevelsId = POPUP_ZOOM_LEVELS;
  protected readonly zoomLevels = TUNABLES.zoom.percentages;
  protected readonly percentSign = TUNABLES.layout.percentSign;
  protected readonly zoomLevelsOpen = computed(() => this.store.popup()?.id === POPUP_ZOOM_LEVELS && this.view.active());
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  protected readonly indicatorKey = computed(() => (this.annotation() ? 'slideIndicator' : 'pageIndicator'));
  protected readonly sliderKey = computed(() => (this.annotation() ? 'slideSlider' : 'pageSlider'));

  /** ORG-006: in organization mode the controls follow the page view; the other modes keep the document gating. */
  protected readonly organization = computed(() => this.store.mode() === 'organization');
  protected readonly previousDisabled = computed(() => this.byMode(!this.view.canPrevious(), !this.nav.canPrevious()));
  protected readonly nextDisabled = computed(() => this.byMode(!this.view.canNext(), !this.nav.canNext()));
  protected readonly zoomOutDisabled = computed(() => this.byMode(!this.view.canZoomOut(), !this.nav.canZoomOut()));
  protected readonly zoomInDisabled = computed(() => this.byMode(!this.view.canZoomIn(), !this.nav.canZoomIn()));
  protected readonly zoomResetDisabled = computed(() => (this.annotation() ? !this.nav.canZoomReset() : this.noDocument()));
  protected readonly fitDisabled = computed(() => !this.view.active());
  /** ORG-047: the current zoom as a percentage of the page's real size; the bare sign without a page. */
  protected readonly zoomPercentText = computed(
    () => `${this.view.active() && this.view.zoomPercent() > 0 ? this.view.zoomPercent() : ''}${TUNABLES.layout.percentSign}`,
  );
  protected readonly sliderDisabled = computed(() => this.byMode(!this.view.active(), !this.nav.canSlide()));
  protected readonly sliderMax = computed(() => (this.annotation() ? this.nav.count() : this.view.pageCount()));
  protected readonly sliderValue = computed(() => (this.annotation() ? this.nav.shown() : this.view.currentPage()) + 1);
  /** SLD-013, SLD-019: disabled when the step would not change the ratio, and with n slides per page (SLD-027). */
  protected readonly showMoreDisabled = computed(() => !this.nav.active() || !this.aspect.canShowMore());
  protected readonly showLessDisabled = computed(() => !this.nav.active() || !this.aspect.canShowLess());
  protected readonly ratioResetDisabled = computed(() => !this.nav.active() || !this.aspect.canReset());
  /**
   * ORG-004, ORG-032, SLD-016: "x / n", empty when there is nothing to show. While detection runs n carries a "+": in
   * annotation mode the slides there are so far, in organization mode the pages the running detection has processed,
   * followed there by the number of pages, which compact layouts leave out.
   */
  protected readonly indicatorText = computed(() => {
    if (this.annotation()) {
      return this.nav.indicatorText();
    }
    const doc = this.view.document();
    const page = this.view.currentPage();
    if (!doc || !this.organization() || !this.view.active() || page < 0) {
      return '';
    }
    const running = !doc.detectionComplete();
    const count = running ? doc.detectionProgress().done : this.view.pageCount();
    const style = { separator: TUNABLES.layout.indicatorSeparator, openSuffix: TUNABLES.layout.indicatorOpenSuffix };
    return counterText(page + 1, count, running, style, running && !this.compact() ? this.view.pageCount() : undefined);
  });

  protected onPrevious(): void {
    return this.annotation() ? this.nav.previous() : this.view.previous();
  }

  protected onNext(): void {
    return this.annotation() ? this.nav.next() : this.view.next();
  }

  /** NAV-029: the long press is over, so the first repetition is due at once. */
  protected startHold(direction: 1 | -1): void {
    this.endHold();
    this.stopHold = this.held.hold(direction, () => (direction === 1 ? this.onNext() : this.onPrevious()), 0);
  }

  protected endHold(): void {
    this.stopHold?.();
    this.stopHold = null;
  }

  protected onZoomIn(): void {
    return this.annotation() ? this.nav.zoomIn() : this.view.zoomIn();
  }

  protected onZoomOut(): void {
    return this.annotation() ? this.nav.zoomOut() : this.view.zoomOut();
  }

  /** The reset button of annotation mode and the "fit page" button of organization mode. */
  protected onZoomReset(): void {
    return this.annotation() ? this.nav.zoomReset() : this.view.zoomReset();
  }

  protected onFitWidth(): void {
    return this.view.zoomFitWidth();
  }

  protected zoomTo(percent: number): void {
    this.view.zoomToPercent(percent);
    this.store.closePopup();
  }

  protected onSlide(event: Event): void {
    const index = Number((event.target as HTMLInputElement).value) - 1;
    return this.annotation() ? this.nav.scrub(index) : this.view.goToPage(index, false);
  }

  /** Organization mode follows the page view; the other modes keep the document gating (annotation: the slide model). */
  private byMode(organization: boolean, annotation: boolean): boolean {
    if (this.organization()) {
      return organization;
    }
    return this.annotation() ? annotation : this.noDocument();
  }
}
