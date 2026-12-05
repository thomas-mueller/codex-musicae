import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { OrgViewStore } from '../../state/org-view.store';
import { SessionStore } from '../../state/session.store';
import { SlideNavStore } from '../../state/slide-nav.store';
import { UiStore } from '../../state/ui.store';
import { StampPopup } from '../annotation/stamp-popup';
import { TextPopup } from '../annotation/text-popup';
import { ToolPopup } from '../annotation/tool-popup';
import { POPUP_SLIDER } from './bottom-bar';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { FileItem, POPUP_FILES } from '../files/file-item';
import { FileReorderDirective } from '../files/file-reorder.directive';
import { DetectionParamsPopup } from '../organization/detection-params-popup';
import { POPUP_DETECTION_CHOICE, POPUP_DETECTION_PARAMS } from '../organization/detection-popups';
import { DetectionTool } from '../organization/detection-tool';
import { POPUP_REFINE } from '../organization/refine-popups';
import { RefineTools } from '../organization/refine-tools';
import { MarkTools } from '../organization/mark-tools';
import { HistoryButtons } from './history-buttons';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { LabelDirective } from '../../ui/button/label.directive';
import { POPUP_ORG } from './tool-area';
import { POPUP_TOOL_SETTINGS } from './tool-button';

const POPUP_SELECTOR = '[data-popup], [data-popup-trigger]';

/** Renders at most one popup: a sheet (compact) or a side panel (expanded). UIX-013, 015 */
@Component({
  selector: 'app-popup-host',
  imports: [
    DetectionParamsPopup, DetectionTool, RefineTools, FileItem, FileReorderDirective, HistoryButtons, LabelDirective, MarkList, MatIcon, MatIconButton, MarkTools, StampPopup, TextPopup, ToolPopup,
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
  protected readonly session = inject(SessionStore);
  protected readonly ids = {
    slider: POPUP_SLIDER,
    org: POPUP_ORG,
    files: POPUP_FILES,
    markList: POPUP_MARK_LIST,
    toolSettings: POPUP_TOOL_SETTINGS,
    detectionChoice: POPUP_DETECTION_CHOICE,
    detectionParams: POPUP_DETECTION_PARAMS,
    refine: POPUP_REFINE,
  };
  protected readonly compact = computed(() => this.store.sizeClass() === 'compact');
  protected readonly organization = computed(() => this.store.mode() === 'organization');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly sliderDisabled = computed(() =>
    this.organization() ? !this.view.active() : this.annotation() ? !this.nav.canSlide() : this.noDocument(),
  );
  protected readonly sliderMax = computed(() => (this.annotation() ? this.nav.count() : this.view.pageCount()));
  protected readonly sliderValue = computed(() => (this.annotation() ? this.nav.shown() : this.view.currentPage()) + 1);
  protected readonly noDocument = computed(() => !this.store.hasDocument());
  protected readonly settingsTool = computed<'pen' | 'highlighter' | 'text' | 'stamp' | null>(() => {
    const tool = this.store.tool();
    return tool === 'eraser' || tool === 'mover' ? null : tool;
  });
  /** The file list hangs below the top bar across the full width, in every layout. FIL-027 */
  protected readonly below = computed(() => this.store.popup()?.id === this.ids.files);
  protected readonly popupId = computed(() => {
    const id = this.store.popup()?.id;
    if (id === this.ids.markList && !this.compact()) {
      return null; // expanded layouts open the marks list beside its button (ToolArea)
    }
    if (id === this.ids.detectionChoice || id === this.ids.refine) {
      // UIX-040: the choices open at their tools (DetectionTool, RefineTools); on compact layouts the tools' sheet stays
      return this.compact() && this.organization() ? this.ids.org : null;
    }
    if (id === this.ids.detectionParams && !(this.compact() && this.organization())) {
      return null; // expanded layouts open them beside the detection tool (DetectionTool)
    }
    if (id === this.ids.toolSettings && (this.settingsTool() === null || !this.compact())) {
      return null; // expanded layouts open the settings beside the tool button (ToolButton); a tool without settings has no popup
    }
    if (id === this.ids.files && this.session.tabs().length === 0) {
      return null; // the last file was closed from the list
    }
    return id !== undefined && Object.values(this.ids).includes(id) ? id : null;
  });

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
