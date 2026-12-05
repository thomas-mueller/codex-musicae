import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { FilePrompts } from '../../state/file-prompts';

import { OrgViewStore } from '../../state/org-view.store';
import { SlideNavStore } from '../../state/slide-nav.store';
import { UiStore } from '../../state/ui.store';
import { StampPopup } from '../annotation/stamp-popup';
import { TextPopup } from '../annotation/text-popup';
import { ToolPopup } from '../annotation/tool-popup';
import { POPUP_SLIDER } from './bottom-bar';
import { MarkList, POPUP_MARK_LIST } from '../organization/mark-list';
import { DetectionParamsPopup } from '../organization/detection-params-popup';
import { POPUP_DETECTION_PARAMS } from '../organization/detection-popups';
import { POPUP_MARK_TEXT } from '../organization/mark-text';
import { POPUP_PASS_STEPPER } from '../organization/pass-stepper';
import { DetectionTool } from '../organization/detection-tool';
import { POPUP_REFINE } from '../organization/refine-popups';
import { RefineTools } from '../organization/refine-tools';
import { MarkTools } from '../organization/mark-tools';
import { HistoryButtons } from './history-buttons';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatSlider, MatSliderThumb } from '@angular/material/slider';
import { LabelDirective } from '../../ui/button/label.directive';
import { SheetDirective } from '../../ui/sheet/sheet.directive';
import { injectAnnotationTools, POPUP_ORG, POPUP_TOOLS } from './tool-area';
import { ToolButton } from './tool-button';
import { POPUP_TOOL_SETTINGS } from './tool-button';

const OWN_AREA = '[data-popup], [data-popup-trigger]';
/** Popups without a backdrop, which a press elsewhere closes here. */
const WITHOUT_BACKDROP: readonly string[] = [POPUP_DETECTION_PARAMS, POPUP_PASS_STEPPER, POPUP_MARK_TEXT];

/** The bottom sheets of the compact layout, at most one at a time (UIX-050, UIX-015), and the press that closes a popup without a backdrop. */
@Component({
  selector: 'app-popup-host',
  imports: [
    DetectionParamsPopup, DetectionTool, RefineTools, HistoryButtons, LabelDirective, MarkList, MatIcon, MatIconButton, MatSlider, MatSliderThumb, MarkTools, SheetDirective, StampPopup, TextPopup,
    ToolButton, ToolPopup, TranslocoPipe,
  ],
  templateUrl: './popup-host.html',
  styles: `
    :host { display: none; }
    .sheet { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; } /* the organization tools take two rows on a phone */
    .slider { flex: 1; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'onOutside($event)',
  },
})
export class PopupHost {
  protected readonly store = inject(UiStore);
  protected readonly view = inject(OrgViewStore);
  protected readonly tools = injectAnnotationTools();
  protected readonly nav = inject(SlideNavStore);
  private readonly prompts = inject(FilePrompts);
  protected readonly ids = {
    slider: POPUP_SLIDER,
    org: POPUP_ORG,
    tools: POPUP_TOOLS,
    markList: POPUP_MARK_LIST,
    toolSettings: POPUP_TOOL_SETTINGS,
    detectionParams: POPUP_DETECTION_PARAMS,
  };
  /** No sheet in wider layouts, and none while a save question is asked, which it would cover. */
  private readonly sheets = computed(() => this.store.sizeClass() === 'compact' && this.prompts.current() === null);
  protected readonly organization = computed(() => this.store.mode() === 'organization');
  protected readonly annotation = computed(() => this.store.mode() === 'annotation');
  protected readonly sliderDisabled = computed(() =>
    this.organization() ? !this.view.active() : this.annotation() ? !this.nav.canSlide() : !this.store.hasDocument(),
  );
  protected readonly sliderMax = computed(() => (this.annotation() ? this.nav.count() : this.view.pageCount()));
  protected readonly sliderValue = computed(() => (this.annotation() ? this.nav.shown() : this.view.currentPage()) + 1);
  protected readonly settingsTool = computed<'pen' | 'highlighter' | 'text' | 'stamp' | null>(() => {
    const tool = this.store.tool();
    return tool === 'eraser' || tool === 'mover' ? null : tool;
  });
  protected readonly paramsSheet = computed(
    () => this.sheets() && this.organization() && this.store.popup()?.id === POPUP_DETECTION_PARAMS,
  );
  protected readonly sheetId = computed(() => {
    const id = this.store.popup()?.id;
    if (!this.sheets() || id === undefined) {
      return null;
    }
    if (id === POPUP_REFINE) {
      return this.organization() ? POPUP_ORG : null; // the choice is a popover at its tool, whose sheet stays
    }
    if (id === POPUP_TOOL_SETTINGS && this.settingsTool() === null) {
      return null; // a tool without settings has no popup
    }
    if (id === POPUP_TOOLS) {
      return this.annotation() ? id : null;
    }
    return [POPUP_SLIDER, POPUP_ORG, POPUP_MARK_LIST, POPUP_TOOL_SETTINGS].includes(id) ? id : null;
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
    const id = this.store.popup()?.id;
    const target = event.target;
    if (id !== undefined && WITHOUT_BACKDROP.includes(id) && target instanceof Element && !target.closest(OWN_AREA)) {
      this.store.closePopup();
    }
  }
}
