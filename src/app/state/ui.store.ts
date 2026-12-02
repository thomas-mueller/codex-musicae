import { computed, inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { isNarrow, sizeClassOf } from '../core';
import type { Mode, Rect } from '../core';
import { PresentationPlatform } from './presentation-platform';

export type { Mode };
export type Tool = 'pen' | 'highlighter' | 'eraser';
export type OrgTool = 'refine' | 'delete';
/** ORG-034: the rectangle of the refine tool until it is saved; `saving` while hint mode looks for its content. */
interface RefineDraft {
  readonly pageIndex: number;
  readonly rect: Rect;
  readonly saving?: boolean;
}
interface Popup {
  readonly id: string;
}
/** What organization mode has selected: a junction (both bars of a page change) or a jump (its markers). ORG-013, ORG-020 */
type Selection =
  | { readonly kind: 'junction'; readonly junction: number }
  | { readonly kind: 'jump'; readonly id: number };
/** ORG-015: the user is choosing the target bar of a new jump, or of `editJumpId` (change target). */
interface PickingTarget {
  readonly originJunction: number;
  readonly editJumpId?: number;
}
interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** Global UI state: mode, tool, popup, viewport. UIX-001, UIX-003, UIX-025 */
@Injectable({ providedIn: 'root' })
export class UiStore {
  private readonly platform = inject(PresentationPlatform);
  /** UIX-025: where leaving the settings mode goes back to. */
  private readonly modeBeforeSettings = signal<Mode>('annotation');
  readonly mode = signal<Mode>('annotation');
  readonly tool = signal<Tool | null>(null);
  readonly popup = signal<Popup | null>(null);
  /** No organization tool is active until the user chooses one. */
  readonly orgTool = signal<OrgTool | null>(null);
  readonly refineDraft = signal<RefineDraft | null>(null);
  /** ORG-041: a rerun of all pages of that file waits for the confirmation; the dialog is open while it is set. */
  readonly pendingRerun = signal<{ readonly tabId: string; readonly pageIndex: number } | null>(null);
  readonly selection = signal<Selection | null>(null);
  readonly pickingTarget = signal<PickingTarget | null>(null);
  /** UIX-023: "Reset all settings" was pressed and not yet confirmed (the dialog is open while it is set). */
  readonly pendingReset = signal(false);
  /** Set by the shell's resize observer; unmeasured (0x0) until its first callback. */
  /** Placeholder until the DocumentStore (M8): no document can be open yet. FIL-007 */
  readonly hasDocument = signal(false);
  /** ANN-013: true between the start and the end of a stroke; mirrors the active document's `changes` (set by the shell). */
  readonly strokeInProgress = signal(false);
  readonly viewport = signal<Viewport>({ width: 0, height: 0 });

  readonly sizeClass = computed(() =>
    sizeClassOf(this.viewport().width, this.viewport().height, TUNABLES.layout),
  );
  /** UIX-037: the top bar has no room for three mode buttons. */
  readonly narrow = computed(() => isNarrow(this.viewport().width, TUNABLES.layout));
  /** The mode in use; in the settings mode the one that leaving it returns to. */
  readonly workMode = computed(() => (this.mode() === 'settings' ? this.modeBeforeSettings() : this.mode()));

  setMode(mode: Mode): void {
    if (mode === 'presentation' && !this.hasDocument()) {
      return;
    }
    const previous = this.mode();
    if (mode === 'settings' && previous !== 'settings') {
      this.modeBeforeSettings.set(previous);
      this.popup.set(null);
    }
    this.mode.set(mode);
    // PLT-004, PLT-005: synchronous, because the browser demands the user gesture that is still running.
    if (mode === 'presentation' && previous !== 'presentation') {
      this.platform.enter();
    } else if (mode !== 'presentation' && previous === 'presentation') {
      this.platform.leave();
    }
    this.selection.set(null);
    this.pickingTarget.set(null);
    this.pendingReset.set(false);
    this.pendingRerun.set(null);
    if (mode !== 'annotation') {
      this.tool.set(null);
    }
    if (mode !== 'organization') {
      this.clearOrgTool();
    }
  }

  /** UIX-025: the top-bar button opens the settings mode and, used again, returns to the previous mode. */
  toggleSettings(): void {
    if (this.mode() === 'settings') {
      this.closeSettings();
    } else {
      this.setMode('settings');
    }
  }

  closeSettings(): void {
    if (this.mode() === 'settings') {
      this.popup.set(null);
      this.setMode(this.modeBeforeSettings());
    }
  }

  setTool(tool: Tool | null): void {
    this.tool.set(tool);
  }

  /** Tapping the active tool deactivates it; tools need a document and annotation mode. FIL-007, ANN-007 */
  toggleTool(tool: Tool): void {
    if (!this.hasDocument() || this.mode() !== 'annotation') {
      return;
    }
    this.tool.set(this.tool() === tool ? null : tool);
  }

  /** Tapping the active tool deactivates it; at most one is active, and a draft or selection ends with the change. */
  toggleOrgTool(tool: OrgTool): void {
    if (this.hasDocument() && this.mode() === 'organization') {
      this.setOrgTool(this.orgTool() === tool ? null : tool);
    }
  }

  setOrgTool(tool: OrgTool | null): void {
    if (tool === this.orgTool()) {
      return;
    }
    this.orgTool.set(tool);
    this.refineDraft.set(null);
    this.selection.set(null);
    this.pickingTarget.set(null);
  }

  clearOrgTool(): void {
    this.orgTool.set(null);
    this.refineDraft.set(null);
  }

  /** UIX-023: asks for confirmation; nothing changes before it. */
  requestReset(): void {
    if (this.mode() === 'settings') {
      this.pendingReset.set(true);
    }
  }

  cancelReset(): void {
    this.pendingReset.set(false);
  }

  select(selection: Selection): void {
    this.selection.set(selection);
  }

  deselect(): void {
    this.selection.set(null);
  }

  startPicking(target: PickingTarget): void {
    this.pickingTarget.set(target);
  }

  cancelPicking(): void {
    this.pickingTarget.set(null);
  }

  togglePopup(id: string): void {
    this.popup.set(this.popup()?.id === id ? null : { id });
  }

  openPopup(id: string): void {
    this.popup.set({ id });
  }

  closePopup(): void {
    this.popup.set(null);
  }

  setViewport(width: number, height: number): void {
    this.viewport.set({ width, height });
  }
}
