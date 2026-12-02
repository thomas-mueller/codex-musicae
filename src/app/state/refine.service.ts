import { inject, Injectable } from '@angular/core';

import { hintBox } from '../core';
import { DetectionService } from './detection.service';
import type { DocumentStore } from './document.store';
import { ToolSettingsStore } from './tool-settings.store';
import { UiStore } from './ui.store';

/** Saves the rectangle of the refine tool: as drawn, or in hint mode snapped to the content inside it. ORG-036..ORG-038 */
@Injectable({ providedIn: 'root' })
export class RefineService {
  private readonly ui = inject(UiStore);
  private readonly settings = inject(ToolSettingsStore);
  private readonly detection = inject(DetectionService);

  /**
   * Confirms the draft. Hint mode may first have to extract the page; the draft stays until then, and discarding it (or
   * changing the tool, the mode or the file) drops the save.
   */
  async confirm(doc: DocumentStore): Promise<void> {
    const draft = this.ui.refineDraft();
    if (draft === null || draft.saving) {
      return;
    }
    if (!this.settings.refineHint()) {
      this.ui.refineDraft.set(null);
      doc.insertSystem(draft.pageIndex, draft.rect);
      return;
    }
    const saving = { ...draft, saving: true };
    this.ui.refineDraft.set(saving);
    const components = await this.detection.componentBoxesFor(doc, draft.pageIndex);
    if (this.ui.refineDraft() !== saving) {
      return;
    }
    this.ui.refineDraft.set(null);
    // ORG-038: nothing found inside: the drawn rectangle, without a message
    doc.insertSystem(draft.pageIndex, hintBox(draft.rect, components) ?? draft.rect);
  }
}
