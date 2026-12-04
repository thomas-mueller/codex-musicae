import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import type { FileRef } from '../../ports/file-access';
import { AspectRatioService } from '../../state/aspect-ratio.service';
import { OrgViewStore } from '../../state/org-view.store';
import { PreferencesStore } from '../../state/preferences.store';
import { SessionStore } from '../../state/session.store';
import { SlideNavStore } from '../../state/slide-nav.store';
import { UiStore } from '../../state/ui.store';
import { StampPopup } from '../annotation/stamp-popup';
import { TextPopup } from '../annotation/text-popup';
import { ToolPopup } from '../annotation/tool-popup';
import { POPUP_OVERFLOW_BOTTOM, POPUP_SLIDER, POPUP_ZOOM_LEVELS } from './bottom-bar';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { FileItem, POPUP_FILES } from '../files/file-item';
import { POPUP_RECENT } from '../files/open-file.directive';
import { ModeSwitch, POPUP_MODES } from '../toolbar/mode-switch';
import { DetectionChoice } from '../organization/detection-choice';
import { DetectionParamsPopup } from '../organization/detection-params-popup';
import { POPUP_DETECTION_CHOICE, POPUP_DETECTION_PARAMS } from '../organization/detection-popups';
import { DetectionTool } from '../organization/detection-tool';
import { RefineChoice } from '../organization/refine-choice';
import { POPUP_REFINE } from '../organization/refine-popups';
import { RefineTools } from '../organization/refine-tools';
import { MarkTools } from '../organization/mark-tools';
import { HistoryButtons } from './history-buttons';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { POPUP_ORG } from './tool-area';
import { POPUP_TOOL_SETTINGS } from './tool-button';

const POPUP_SELECTOR = '[data-popup], [data-popup-trigger]';

/** Renders at most one popup: a sheet (compact) or a side panel (expanded). UIX-013, 015 */
@Component({
  selector: 'app-popup-host',
  imports: [
    DetectionChoice, DetectionParamsPopup, DetectionTool, RefineChoice, RefineTools, FileItem, HistoryButtons, Icon, IconButton, MarkList, MarkTools, ModeSwitch, StampPopup, TextPopup, ToolPopup,
    TranslocoPipe,
  ],
  templateUrl: './popup-host.html',
  styleUrl: './popup-host.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'onOutside($event)',
  },
})
export class PopupHost {
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  protected readonly nav = inject(SlideNavStore);
  protected readonly aspect = inject(AspectRatioService);
  protected readonly session = inject(SessionStore);
  protected readonly preferences = inject(PreferencesStore);
  protected readonly ids = {
    overflowBottom: POPUP_OVERFLOW_BOTTOM,
    slider: POPUP_SLIDER,
    zoomLevels: POPUP_ZOOM_LEVELS,
    org: POPUP_ORG,
    recent: POPUP_RECENT,
    files: POPUP_FILES,
    modes: POPUP_MODES,
    markList: POPUP_MARK_LIST,
    toolSettings: POPUP_TOOL_SETTINGS,
    detectionChoice: POPUP_DETECTION_CHOICE,
    detectionParams: POPUP_DETECTION_PARAMS,
    refine: POPUP_REFINE,
  };
  protected readonly zoomLevels = TUNABLES.zoom.percentages;
  protected readonly percentSign = TUNABLES.layout.percentSign;
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly organization = computed(() => this.store.mode() === 'organization');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly sliderDisabled = computed(() =>
    this.organization() ? !this.view.active() : this.annotation() ? !this.nav.canSlide() : this.noDocument(),
  );
  protected readonly sliderMax = computed(() => (this.annotation() ? this.nav.count() : this.view.pageCount()));
  protected readonly sliderValue = computed(() => (this.annotation() ? this.nav.shown() : this.view.currentPage()) + 1);
  protected readonly showMoreDisabled = computed(() => !this.nav.active() || !this.aspect.canShowMore());
  protected readonly showLessDisabled = computed(() => !this.nav.active() || !this.aspect.canShowLess());
  protected readonly ratioResetDisabled = computed(() => !this.nav.active() || !this.aspect.canReset());
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  protected readonly settingsTool = computed<'pen' | 'highlighter' | 'text' | 'stamp' | null>(() => {
    const tool = this.store.tool();
    return tool === 'eraser' || tool === 'mover' ? null : tool;
  });
  /** The file list and the mode choice hang below the top bar across the full width, in every layout. FIL-027, UIX-037 */
  protected readonly below = computed(() => {
    const id = this.store.popup()?.id;
    return id === this.ids.files || id === this.ids.modes;
  });
  protected readonly popupId = computed(() => {
    const id = this.store.popup()?.id;
    if (id === this.ids.markList && !this.compact()) {
      return null; // expanded layouts open the marks list beside its button (ToolArea)
    }
    if ((id === this.ids.detectionChoice || id === this.ids.detectionParams) && !(this.compact() && this.organization())) {
      return null; // expanded layouts open them beside the detection tool (DetectionTool)
    }
    if (id === this.ids.refine && !(this.compact() && this.organization())) {
      return null; // expanded layouts open it beside the refine tool (RefineTools)
    }
    if (id === this.ids.toolSettings && (this.settingsTool() === null || !this.compact())) {
      return null; // expanded layouts open the settings beside the tool button (ToolButton); a tool without settings has no popup
    }
    if (id === this.ids.overflowBottom && !(this.compact() && this.annotation())) {
      return null; // the More menu belongs to the compact annotation layout
    }
    if (id === this.ids.zoomLevels && !this.view.active()) {
      return null; // ORG-047: the zoom choice belongs to the organization view
    }
    if (id === this.ids.files && this.session.tabs().length === 0) {
      return null; // the last file was closed from the list
    }
    return id !== undefined && Object.values(this.ids).includes(id) ? id : null;
  });

  /** FIL-008: success closes the popup; lost access keeps it open with the entry marked (next tap offers the picker). */
  protected async reopen(ref: FileRef): Promise<void> {
    if ((await this.session.reopenRecent(ref)) === 'opened') {
      this.store.closePopup();
    }
  }

  protected zoomTo(percent: number): void {
    this.view.zoomToPercent(percent);
    this.store.closePopup();
  }

  protected onSlide(event: Event): void {
    const index = Number((event.target as HTMLInputElement).value) - 1;
    if (this.organization()) {
      this.view.goToPage(index, false);
    } else if (this.annotation()) {
      this.nav.scrub(index);
    }
  }

  protected onOutside(event: Event): void {
    const target = event.target;
    if (this.store.popup() && target instanceof Element && !target.closest(POPUP_SELECTOR)) {
      this.store.closePopup();
    }
  }
}
