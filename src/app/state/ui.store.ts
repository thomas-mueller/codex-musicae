import { computed, inject, Injectable, linkedSignal, signal, untracked } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { isNarrow, sidenavLayoutOf, sizeClassOf } from '../core';
import type { MarkKey, MarkTool, Mode, PendingJump, Rect } from '../core';
import { PresentationPlatform } from './presentation-platform';

export type { Mode };
export type Tool = 'pen' | 'highlighter' | 'eraser' | 'text' | 'stamp' | 'mover';
export type OrgTool = 'refine' | 'delete' | MarkTool;
/** ORG-034: the rectangle of the refine tool until it is saved; `saving` while hint mode looks for its content. */
interface RefineDraft {
  readonly pageIndex: number;
  readonly rect: Rect;
  readonly saving?: boolean;
}
interface Popup {
  readonly id: string;
}
interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** Id of the sheet of the organization tools, and of the popup of the refine tool on it (ORG-035, UIX-040). */
export const POPUP_ORG = 'org';
export const POPUP_REFINE = 'refine';

/** Global UI state: mode, tool, popup, sidenav, viewport. UIX-001, UIX-003, UIX-068 */
@Injectable({ providedIn: 'root' })
export class UiStore {
  private readonly platform = inject(PresentationPlatform);
  readonly mode = signal<Mode>('organization');
  readonly tool = signal<Tool | null>(null);
  readonly popup = signal<Popup | null>(null);
  /** UIX-040: the sheet of the organization tools is open, also while the choice of its refine tool is open on it. */
  readonly orgSheetOpen = computed(() => [POPUP_ORG, POPUP_REFINE].includes(this.popup()?.id ?? ''));
  /** FIL-053: while a file is being moved in the list, puts it back; Escape and Back call it first. Nothing shows it. */
  cancelFileMove: (() => void) | null = null;
  /** No organization tool is active until the user chooses one. */
  readonly orgTool = signal<OrgTool | null>(null);
  readonly refineDraft = signal<RefineDraft | null>(null);
  /** ORG-041: a rerun of all pages of that file waits for the confirmation; the dialog is open while it is set. */
  readonly pendingRerun = signal<{ readonly tabId: string; readonly pageIndex: number } | null>(null);
  /** MRK-044: the selected mark of organization mode. */
  readonly selection = signal<MarkKey | null>(null);
  /** MRK-021: the half-defined jump: one end is chosen, or an existing jump gets a new target. */
  readonly pendingJump = signal<PendingJump | null>(null);
  /** MRK-038: the tab in which the chosen end of the half-defined jump was picked; it counts only while one is pending. */
  readonly pendingTab = signal<string | null>(null);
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
  /** FIL-024: the top bar has no room for the file buttons. */
  readonly narrow = computed(() => isNarrow(this.viewport().width, TUNABLES.layout));
  readonly sidenavLayout = computed(() => sidenavLayoutOf(this.viewport().width, this.viewport().height, TUNABLES.layout));
  /** UIX-068: the user's choice for wide windows, open at first; `SidenavMemory` keeps it between app starts. */
  readonly sidenavWide = signal(true);
  /**
   * UIX-068: on wide windows as chosen there, else closed at first. A choice on another layout holds until a change of the
   * width gives another one; a change of the height alone keeps it, so that an on-screen keyboard closes nothing.
   */
  private readonly sidenav = linkedSignal<{ readonly layout: string; readonly width: number; readonly wide: boolean }, boolean>({
    source: () => ({ layout: this.sidenavLayout(), width: this.viewport().width, wide: this.sidenavWide() }),
    computation: ({ layout, width, wide }, previous) =>
      previous && previous.source.wide === wide && (previous.source.layout === layout || previous.source.width === width)
        ? previous.value
        : layout === 'wide' && wide,
  });
  readonly sidenavOpen = this.sidenav.asReadonly();
  /** The open sidenav lies over the score (full screen mode shows none). */
  readonly sidenavCovers = computed(() => this.sidenavOpen() && this.sidenavLayout() === 'overlay' && this.mode() !== 'presentation');

  setMode(mode: Mode): void {
    if (mode === 'presentation' && !this.hasDocument()) {
      return;
    }
    const previous = this.mode();
    if (this.sidenavLayout() === 'overlay') {
      this.closeSidenav();
    }
    this.mode.set(mode);
    // PLT-004, PLT-005: synchronous, because the browser demands the user gesture that is still running.
    if (mode === 'presentation' && previous !== 'presentation') {
      this.platform.enter();
    } else if (mode !== 'presentation' && previous === 'presentation') {
      this.platform.leave();
    }
    this.selection.set(null);
    this.pendingJump.set(null);
    this.pendingReset.set(false);
    this.pendingRerun.set(null);
    if (mode !== previous) {
      this.tool.set(null);
    }
    if (mode !== 'organization') {
      this.clearOrgTool();
    }
  }

  toggleSidenav(): void {
    this.chooseSidenav(!untracked(this.sidenavOpen));
  }

  closeSidenav(): void {
    this.chooseSidenav(false);
  }

  private chooseSidenav(open: boolean): void {
    this.sidenav.set(open);
    if (untracked(this.sidenavLayout) === 'wide') {
      this.sidenavWide.set(open);
    }
  }

  /** ANN-062: a drawing tool takes the place of a tool of organization mode, with what that has selected or half-defined. */
  setTool(tool: Tool | null): void {
    if (tool !== null) {
      this.clearOrgTool();
      this.deselect();
    }
    this.tool.set(tool);
  }

  /** Tapping the active tool deactivates it; tools need a document and are not there in full screen mode. FIL-007, ANN-062 */
  toggleTool(tool: Tool): void {
    if (!this.hasDocument() || this.mode() === 'presentation') {
      return;
    }
    this.setTool(this.tool() === tool ? null : tool);
  }

  /** ORG-044, ORG-045: pressing the active tool deactivates it; at most one is active, and what is half-defined ends with the change. */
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
    if (tool !== null) {
      this.tool.set(null);
    }
    this.refineDraft.set(null);
    this.selection.set(null);
    this.pendingJump.set(null);
  }

  /** No tool, no draft and no half-defined jump (a new target may be picked without a tool). */
  clearOrgTool(): void {
    this.orgTool.set(null);
    this.refineDraft.set(null);
    this.pendingJump.set(null);
  }

  /** UIX-023: asks for confirmation; nothing changes before it. */
  requestReset(): void {
    this.pendingReset.set(true);
  }

  cancelReset(): void {
    this.pendingReset.set(false);
  }

  select(selection: MarkKey): void {
    this.selection.set(selection);
  }

  deselect(): void {
    this.selection.set(null);
  }

  startPicking(pending: PendingJump, tabId: string | null = null): void {
    this.pendingJump.set(pending);
    this.pendingTab.set(tabId);
  }

  cancelPicking(): void {
    this.pendingJump.set(null);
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

  /** A popup reports that it closed itself; another popup that has opened meanwhile stays. */
  dismissPopup(id: string): void {
    if (this.popup()?.id === id) {
      this.closePopup();
    }
  }

  setViewport(width: number, height: number): void {
    this.viewport.set({ width, height });
  }
}
