import { computed, signal } from '@angular/core';
import type { Signal } from '@angular/core';

import { EMPTY_HISTORY, canRedo, canUndo, clearHistory, dropEntries, pushEntry, redoEntry, staleAtRerun, undoEntry } from '../core';
import type { EditAction, EditHistory, HistoryStep, MarkStep, StampAction, TextAction, UndoAction } from '../core';

/** One undoable edit. Both work on the stores, not on pixels; `do` also makes the edit the first time. */
interface Reversible {
  do(): void;
  undo(): void;
}

/** Ink, text and stamps, and what erases or moves several of them. */
export type AnnotationCommand = (UndoAction | TextAction | StampAction | EditAction) & Reversible;
/** Marks, systems and page re-runs. */
export type OrganizationCommand = MarkStep & Reversible;

type Command = AnnotationCommand | OrganizationCommand;

/** The bounded undo and redo history of one document, for every editing tool (ANN-062); cleared when the document closes. */
export class EditHistoryStore {
  private readonly historySignal = signal<EditHistory<Command>>(EMPTY_HISTORY);
  readonly history: Signal<EditHistory<Command>> = this.historySignal.asReadonly();
  readonly canUndo = computed(() => canUndo(this.historySignal()));
  readonly canRedo = computed(() => canRedo(this.historySignal()));

  constructor(private readonly depth: number) {}

  /** Does the edit and keeps it as the newest step; what could be redone is gone. */
  record(command: Command): void {
    command.do();
    this.historySignal.update((history) => pushEntry(history, command, this.depth));
  }

  undo(): void {
    this.take(undoEntry(this.historySignal()))?.undo();
  }

  redo(): void {
    this.take(redoEntry(this.historySignal()))?.do();
  }

  clear(): void {
    this.historySignal.update(clearHistory);
  }

  /**
   * A re-run of all pages changed the system count of `pages`: the steps that rely on them are dropped, and every step that
   * replaced the systems of a page (DET-026). Ink, text and stamps do not depend on systems and stay.
   */
  invalidatePages(pages: ReadonlySet<number>): void {
    const { undo, redo } = this.historySignal();
    const stale: ReadonlySet<Command> = staleAtRerun([...undo, ...redo].filter((command): command is OrganizationCommand => 'change' in command), pages);
    this.historySignal.update((history) => dropEntries(history, (command) => stale.has(command)));
  }

  private take({ history, entry }: HistoryStep<Command>): Command | null {
    this.historySignal.set(history);
    return entry;
  }
}
