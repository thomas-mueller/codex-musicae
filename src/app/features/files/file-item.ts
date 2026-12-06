import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { TUNABLES } from '../../../config/tunables';
import { fileMarkers } from '../../core';
import type { FileMarker } from '../../core';
import { FEATURE_FLAGS } from '../../ports/feature-flags';
import { FilePrompts } from '../../state/file-prompts';
import { SessionStore } from '../../state/session.store';
import type { Tab } from '../../state/session.store';
import { UiStore } from '../../state/ui.store';
import { MatIcon } from '@angular/material/icon';
import type { IconKey } from '../../ui/icons/icon-key';
import { MatTooltip } from '@angular/material/tooltip';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { LabelDirective } from '../../ui/button/label.directive';

export const POPUP_FILES = 'files';

/** The row's controls with an action of their own. */
const OWN_CONTROLS = '.marker, .send, .close';

interface MarkerView {
  readonly icon: IconKey;
  /** Translation key under `a11y.` and `tooltip.`. */
  readonly labelKey: string;
  /** Present when the marker is a control. */
  readonly action?: 'grantAccess' | 'reopen';
}

/** The markers drawn as icons behind the name; unsaved changes and the lock belong to the name itself. */
type IconMarker = Exclude<FileMarker, 'unsaved' | 'readOnly'>;

const isIconMarker = (marker: FileMarker): marker is IconMarker => marker !== 'unsaved' && marker !== 'readOnly';

const MARKER_VIEWS: Readonly<Record<Exclude<IconMarker, 'loadError'>, MarkerView>> = {
  saveFailed: { icon: 'error', labelKey: 'saveFailed' },
  writeAccess: { icon: 'save', labelKey: 'grantWriteAccess', action: 'grantAccess' },
  needsReopen: { icon: 'needsReopen', labelKey: 'needsReopen', action: 'reopen' },
};

const ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid: 'errorInvalid',
  encrypted: 'errorEncrypted',
  empty: 'errorEmpty',
  unknown: 'errorUnknown',
};

/** FIL-055, EXP-004: the send button is visible and disabled where nothing can be sent; a spinner while the copy is made. */
const SEND_VIEWS: Readonly<Record<ReturnType<SessionStore['sendState']>, { icon: IconKey | null; labelKey: string; disabled: boolean }>> = {
  unavailable: { icon: 'sendTo', labelKey: 'sendTo', disabled: true },
  ready: { icon: 'sendTo', labelKey: 'sendTo', disabled: false },
  sending: { icon: null, labelKey: 'sendTo', disabled: true },
  failed: { icon: 'error', labelKey: 'sendFailed', disabled: false },
};

/** An error of loading carries its reason. FIL-009 */
function viewOf(marker: IconMarker, tab: Tab): MarkerView {
  return marker === 'loadError'
    ? { icon: 'error', labelKey: ERROR_KEYS[tab.errorCode ?? 'unknown'] ?? 'errorUnknown' }
    : MARKER_VIEWS[marker];
}

/**
 * One open file: the close icon, then the name with a red "*" for unsaved changes, then the lock of a read-only file,
 * further status icons and, at the end, the send icon. Only the name is shortened where room is short. The name's button takes all the room the controls leave. In the top bar it opens the file list; in the list it makes the file current. The current file's name is a tonal button. FIL-055, FIL-022, FIL-023
 */
@Component({
  selector: 'app-file-item',
  imports: [LabelDirective, MatButton, MatIcon, MatIconButton, MatProgressSpinner, MatTooltip, TranslocoPipe],
  template: `
    @if (closable()) {
      <button matIconButton class="close" appLabel="closeTab" (click)="session.closeTab(tab().id)"><mat-icon svgIcon="closeTab" /></button>
    }
    <button
      [matButton]="active() ? 'tonal' : 'text'"
      type="button"
      class="name cm-plain"
      [class.centered]="inBar()"
      [attr.aria-expanded]="inBar() ? ui.popup()?.id === popupId : null"
      [attr.aria-current]="!inBar() && active() ? 'true' : null"
      (click)="onName()"
    >
      <span class="label">
        <!-- FIL-056: the tooltip sits on the name itself, not on the button, so that it never shows beside a marker's; on hover
             only, because a long press drags the row -->
        <span
          class="text"
          [textContent]="tab().name"
          #fullName="matTooltip"
          [matTooltip]="tab().name"
          matTooltipTouchGestures="off"
          matTooltipClass="cm-wrap-tooltip"
          (pointerenter)="onTextEnter($event, fullName)"
        ></span>
        @if (unsaved()) {
          <span class="marker unsaved" role="img" [matTooltip]="'tooltip.unsaved' | transloco" [attr.aria-label]="'a11y.unsaved' | transloco" [textContent]="unsavedMark"></span>
        }
      </span>
    </button>
    @if (readOnly()) {
      <button matIconButton class="marker lock" appLabel="readOnly" disabledInteractive [disabled]="!allowed('saveAs')" (click)="onMarker('saveAs')">
        <mat-icon svgIcon="readOnly" />
      </button>
    }
    @for (marker of listed(); track marker.labelKey) {
      @if (marker.action) {
        <button matIconButton class="marker" [appLabel]="marker.labelKey" disabledInteractive [disabled]="!allowed(marker.action)" (click)="onMarker(marker.action)">
          <mat-icon [svgIcon]="marker.icon" />
        </button>
      } @else {
        <span class="marker" role="img" [matTooltip]="'tooltip.' + marker.labelKey | transloco" [attr.aria-label]="'a11y.' + marker.labelKey | transloco">
          <mat-icon [svgIcon]="marker.icon" />
        </span>
      }
    }
    @if (summary(); as marker) {
      <!-- the narrow bar's single status icon is no control of its own: a tap on it does what the name does -->
      <span class="marker summary" role="img" [matTooltip]="'tooltip.' + marker.labelKey | transloco" [attr.aria-label]="'a11y.' + marker.labelKey | transloco" (click)="onName()">
        <mat-icon [svgIcon]="marker.icon" />
      </span>
    }
    @if (closable()) {
      <button matIconButton class="send" [appLabel]="sendView().labelKey" disabledInteractive [disabled]="sendView().disabled" (click)="send()">
        @if (sendView().icon; as icon) {
          <mat-icon [svgIcon]="icon" />
        } @else {
          <mat-spinner aria-hidden="true" [diameter]="spinnerSize" />
        }
      </button>
    }
  `,
  styleUrl: './file-item.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // FIL-053: a press on one of the row's own controls takes no row in hand (the list starts a drag on these two events)
  host: { '(mousedown)': 'keepPress($event)', '(touchstart)': 'keepPress($event)' },
})
export class FileItem {
  protected readonly session = inject(SessionStore);
  protected readonly ui = inject(UiStore);
  private readonly flags = inject(FEATURE_FLAGS);
  private readonly prompts = inject(FilePrompts);
  private readonly transloco = inject(TranslocoService);
  protected readonly popupId = POPUP_FILES;
  protected readonly spinnerSize = TUNABLES.layout.iconSizePx;
  readonly tab = input.required<Tab>();
  readonly active = input(false);
  /** True for the entry of the top bar, false for a row of the file list. */
  readonly inBar = input(false);
  /** The narrow top bar has room for the most important status icon only; the list shows all. FIL-022 */
  readonly firstMarkerOnly = input(false);
  /** False for the entry of the narrow top bar: files are closed and sent from the file list there. FIL-055 */
  readonly closable = input(true);

  protected readonly unsavedMark = TUNABLES.layout.unsavedMarkText;
  private readonly markers = computed(() => {
    const tab = this.tab();
    return fileMarkers({ ...tab, loadError: tab.status === 'error' });
  });
  protected readonly unsaved = computed(() => this.markers().includes('unsaved'));
  protected readonly readOnly = computed(() => this.markers().includes('readOnly'));
  private readonly icons = computed(() => this.markers().filter(isIconMarker).map((marker) => viewOf(marker, this.tab())));
  /** The single status icon of the narrow bar: no control of its own, a tap on it opens the list. */
  protected readonly summary = computed(() => (this.firstMarkerOnly() ? (this.icons()[0] ?? null) : null));
  protected readonly listed = computed(() => (this.firstMarkerOnly() ? [] : this.icons()));

  protected readonly sendView = computed(() => SEND_VIEWS[this.session.sendState(this.tab().id)]);

  protected keepPress(event: Event): void {
    if ((event.target as Element).closest(OWN_CONTROLS) !== null) {
      event.stopPropagation();
    }
  }

  protected send(): void {
    void this.session.send(this.tab().id, this.transloco.translate('send.saveToDevice'));
  }

  /**
   * FIL-056: the tooltip only while the name is shortened. Measured when the pointer arrives and set on the tooltip itself,
   * before its own listener of the following mouse event asks.
   */
  protected onTextEnter(event: Event, tooltip: MatTooltip): void {
    const text = event.target as HTMLElement;
    tooltip.disabled = text.scrollWidth <= text.clientWidth;
  }

  protected onName(): void {
    if (this.inBar()) {
      this.ui.togglePopup(POPUP_FILES);
      return;
    }
    this.session.setActive(this.tab().id); // synchronous: a reopen may need this tap as its user gesture (FIL-013)
    this.ui.closePopup();
  }

  /** EDN-003: a marker that offers a blocked action stays visible but does nothing. */
  protected allowed(action: MarkerView['action'] | 'saveAs'): boolean {
    if (action === 'reopen') {
      return true;
    }
    return action === 'grantAccess' ? this.flags.autosave : this.flags.saveCopy;
  }

  /** FIL-022: the lock shows the notice that offers "save as new file". */
  protected onMarker(action: MarkerView['action'] | 'saveAs'): void {
    if (!this.allowed(action)) {
      return;
    }
    if (action === 'grantAccess') {
      void this.session.grantWriteAccess(this.tab().id);
    } else if (action === 'reopen') {
      this.session.setActive(this.tab().id);
    } else {
      this.prompts.showNotice(this.tab().id, true);
      this.ui.closePopup(); // the notice shows where the file list is
    }
  }
}
