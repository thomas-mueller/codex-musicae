/**
 * Mark edits addressed by junctions, for specs written before V2-M10: junction k is the right side of system k (a jump start,
 * stop or slide break) and the left side of system k+1 (a jump target). They write through the system-based store methods.
 */
import { findMark, isValidMarkJunction, refAt } from '../app/core';
import type { Jump, SystemRef } from '../app/core';
import type { DocumentStore } from '../app/state/document.store';

/** A reference no layout holds, so that the store rejects the edit. */
const NOWHERE: SystemRef = { pageIndex: 0, system: 0 };

const systemAt = (doc: DocumentStore, index: number): SystemRef => refAt(index, doc.pageSystemCounts()) ?? NOWHERE;

/** The id of the new jump, or null if it was rejected. */
export function addJump(doc: DocumentStore, { origin, target, pass }: Jump): number | null {
  const id = doc.systemMarks().nextJumpId;
  return doc.addMark({ kind: 'jump', from: systemAt(doc, origin), to: systemAt(doc, target + 1), pass }) ? id : null;
}

export function removeJump(doc: DocumentStore, id: number): void {
  doc.removeMark({ kind: 'jump', id });
}

export function updateJump(doc: DocumentStore, id: number, { target, pass }: { target?: number; pass?: number }): void {
  doc.updateJump(id, {
    ...(target === undefined ? {} : { to: systemAt(doc, target + 1) }),
    ...(pass === undefined ? {} : { pass }),
  });
}

/** Removes the mark of that junction if there is one, else adds it (a stop then replaces any other). Junctions outside 1..N-1 are ignored. */
function toggle(doc: DocumentStore, kind: 'stop' | 'break', junction: number): void {
  const total = doc.pageSystemCounts().reduce((sum, n) => sum + n, 0);
  if (!isValidMarkJunction(junction, total)) {
    return;
  }
  const at = systemAt(doc, junction);
  if (findMark(doc.systemMarks(), { kind, at }) === null) {
    doc.addMark({ kind, at });
  } else {
    doc.removeMark({ kind, at });
  }
}

export function toggleStop(doc: DocumentStore, junction: number): void {
  toggle(doc, 'stop', junction);
}

export function toggleBreak(doc: DocumentStore, junction: number): void {
  toggle(doc, 'break', junction);
}
