import { TUNABLES } from '../../config/tunables';
import { EditHistoryStore } from './edit-history.store';
import type { AnnotationCommand, OrganizationCommand } from './edit-history.store';

const DEPTH = 3;
const log: string[] = [];

const ink = (name: string): AnnotationCommand => ({
  kind: 'erase',
  strokes: [],
  do: () => log.push(`do ${name}`),
  undo: () => log.push(`undo ${name}`),
});

const marks = (name: string, pages: number[]): OrganizationCommand => ({
  pages,
  change: { removed: [], added: [{ kind: 'stop', mark: { at: { pageIndex: pages[0]!, system: name.length } } }] },
  do: () => log.push(`do ${name}`),
  undo: () => log.push(`undo ${name}`),
});

describe('EditHistoryStore', () => {
  beforeEach(() => (log.length = 0));

  it('ANN-062 recording does the edit; undo reverts it and redo does it again', () => {
    const edits = new EditHistoryStore(DEPTH);
    edits.record(ink('a'));
    edits.undo();
    edits.redo();
    expect(log).toEqual(['do a', 'undo a', 'do a']);
  });

  it('ANN-016 can undo and redo follow the history; with nothing to do, nothing runs', () => {
    const edits = new EditHistoryStore(DEPTH);
    expect([edits.canUndo(), edits.canRedo()]).toEqual([false, false]);
    edits.undo();
    edits.redo();
    expect(log).toEqual([]);
    edits.record(marks('a', [0]));
    expect([edits.canUndo(), edits.canRedo()]).toEqual([true, false]);
    edits.undo();
    expect([edits.canUndo(), edits.canRedo()]).toEqual([false, true]);
  });

  it('ANN-062 ink and marks are one history, undone in the order they were made', () => {
    const edits = new EditHistoryStore(DEPTH);
    edits.record(ink('a'));
    edits.record(marks('bb', [0]));
    edits.undo();
    edits.undo();
    expect(log).toEqual(['do a', 'do bb', 'undo bb', 'undo a']);
    edits.record(ink('c')); // a new edit clears what could be redone
    expect(edits.canRedo()).toBe(false);
  });

  it('ANN-062 the history is bounded, and clear empties it', () => {
    const edits = new EditHistoryStore(DEPTH);
    for (let i = 0; i < DEPTH + 2; i++) {
      edits.record(ink(`${i}`));
    }
    edits.record(marks('a', [0]));
    expect(edits.history().undo).toHaveLength(DEPTH);
    edits.undo();
    edits.clear();
    expect(edits.history()).toEqual({ undo: [], redo: [] });
  });

  it('ANN-062 DET-026 a changed page drops its mark steps from both stacks and leaves the ink', () => {
    const edits = new EditHistoryStore(DEPTH + 1);
    edits.record(marks('b', [0]));
    edits.record(marks('cc', [1]));
    edits.record(ink('a'));
    edits.record(marks('ddd', [1]));
    edits.undo();
    edits.invalidatePages(new Set([1]));
    expect(edits.history().undo.map((step) => ('change' in step ? 'marks' : 'ink'))).toEqual(['marks', 'ink']);
    expect(edits.canRedo()).toBe(false);
  });

  it('ANN-062 the history depth is the one of the V1 undo steps', () => {
    expect(TUNABLES.history.depth).toBe(TUNABLES.annotation.undoDepth);
  });
});
