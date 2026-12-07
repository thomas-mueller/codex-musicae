import { computed, inject, Injectable } from '@angular/core';

import { FilePrompts } from './file-prompts';
import { SessionStore } from './session.store';
import { UiStore } from './ui.store';

/**
 * The history that undo and redo act on, for the buttons and the keys alike (ANN-016, NAV-037): the one of the active
 * document (ANN-062). There is none in full screen mode. Nothing happens while a stroke is drawn (ANN-013) or while a
 * question is open, which covers the tools.
 */
@Injectable({ providedIn: 'root' })
export class ActiveHistory {
  private readonly ui = inject(UiStore);
  private readonly session = inject(SessionStore);
  private readonly prompts = inject(FilePrompts);

  private readonly controls = computed(() => (this.ui.mode() === 'presentation' ? undefined : this.session.activeDocument()?.edits));
  private readonly blocked = computed(() => this.ui.strokeInProgress() || this.prompts.current() !== null || this.ui.pendingReset() || this.ui.pendingRerun() !== null);
  readonly canUndo = computed(() => !this.blocked() && (this.controls()?.canUndo() ?? false));
  readonly canRedo = computed(() => !this.blocked() && (this.controls()?.canRedo() ?? false));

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
