import { TUNABLES } from '../../../config/tunables';
import { jumpColorIndex } from '../../core';
import type { MarkerKind, MarkTool, SystemMarks } from '../../core';

/** MRK-033, MRK-034: the color of a mark; jumps and bookmarks take theirs from a palette by index. */
export function markColor(kind: MarkerKind, colorIndex: number): string {
  const { jumpPalette, bookmarkPalette, markStart, markStop, markBreak, accent } = TUNABLES.colors;
  switch (kind) {
    case 'jump':
      return jumpPalette[colorIndex] ?? accent;
    case 'bookmark':
      return bookmarkPalette[colorIndex] ?? accent;
    case 'start':
      return markStart;
    case 'stop':
      return markStop;
    case 'break':
      return markBreak;
  }
}

/** MRK-058: the color of the mark that the tool would add next. */
export function nextMarkColor(tool: MarkTool, marks: SystemMarks): string {
  const { jumpPalette, bookmarkPalette } = TUNABLES.colors;
  const index =
    tool === 'jump'
      ? jumpColorIndex(marks.nextJumpId, jumpPalette.length)
      : tool === 'bookmark'
        ? (marks.nextBookmarkId - 1) % bookmarkPalette.length
        : 0;
  return markColor(tool, index);
}
