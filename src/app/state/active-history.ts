import { computed, effect, inject, Injectable, untracked } from '@angular/core';

import { FilePrompts } from './file-prompts';
import { SessionStore } from './session.store';
import { ToolSettingsStore } from './tool-settings.store';
import { UiStore } from './ui.store';

/**
 * The history that undo and redo act on, for the buttons and the keys alike (ANN-016, NAV-037): the one of the active
 * document (ANN-062). There is none in full screen mode. Nothing happens while a stroke is drawn (ANN-013) or while a
 * question is open, which covers the tools.
 *
 * NAV-038: it also knows the steps of the tool in use, which Back and Backspace take back one by one.
 */
@Injectable({ providedIn: 'root' })
export class ActiveHistory {
  private readonly ui = inject(UiStore);
  private readonly session = inject(SessionStore);
  private readonly prompts = inject(FilePrompts);
  private readonly toolSettings = inject(ToolSettingsStore);

  /** The tool in use; every stamp tool is one of its own. */
  private readonly tool = computed(() => {
    const tool = this.ui.tool() ?? this.ui.orgTool();
    return tool === 'stamp' ? `${tool} ${this.toolSettings.stampSlot()}` : tool;
  });
  /** The steps that were there when this tool was picked, in this file: they are not its own. */
  private before: ReadonlySet<object> = new Set();

  private readonly controls = computed(() => (this.ui.mode() === 'presentation' ? undefined : this.session.activeDocument()?.edits));
  private readonly blocked = computed(() => this.ui.strokeInProgress() || this.prompts.current() !== null || this.ui.pendingReset() || this.ui.pendingRerun() !== null);
  readonly canUndo = computed(() => !this.blocked() && (this.controls()?.canUndo() ?? false));
  readonly canRedo = computed(() => !this.blocked() && (this.controls()?.canRedo() ?? false));

  constructor() {
    effect(() => {
      this.tool();
      const doc = this.session.activeDocument();
      untracked(() => {
        const history = doc?.edits.history();
        this.before = new Set(history ? [...history.undo, ...history.redo] : []);
      });
    });
  }

  /**
   * NAV-038: undoes the latest step if the tool in use made it, and says whether it did. A step of the other family
   * (a mark deleted in a list while the pen is active) is not the tool's.
   */
  undoToolStep(): boolean {
    const latest = this.controls()?.history().undo.at(-1);
    const own = latest !== undefined && this.tool() !== null && !this.before.has(latest) && 'change' in latest === (this.ui.orgTool() !== null);
    if (!own || !this.canUndo()) {
      return false;
    }
    this.undo();
    return true;
  }

  undo(): void {
    if (this.canUndo()) {
      this.controls()?.undo();
    }
  }

  redo(): void {
    if (this.canRedo()) {
      this.controls()?.redo();
    }
  }
}
