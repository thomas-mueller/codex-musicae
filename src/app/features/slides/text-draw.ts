import { TUNABLES } from '../../../config/tunables';
import { lineWidth, textLines } from '../../core';
import type { PlacedText, Point, TextMetrics } from '../../core';

/** The part of a 2D context that drawing text needs, so that a spec can record it. */
type TextContext = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'setTransform' | 'scale' | 'fillText' | 'measureText' | 'font' | 'fillStyle' | 'textBaseline'
>;

/**
 * ANN-012, SAV-018: the texts of a slide, `origin` being the slide point at the canvas's top left. The context is set up so
 * that its units are points along the reading directions; every line is stretched to the width it has in the file, so that
 * a device without Helvetica shows the same box (DEC-201).
 */
export function drawTexts(context: TextContext, texts: readonly PlacedText[], origin: Point, pxPerUnit: number, metrics: TextMetrics): void {
  for (const { note, origin: at, right, down } of texts) {
    context.save();
    context.setTransform(
      right.x * pxPerUnit, right.y * pxPerUnit, down.x * pxPerUnit, down.y * pxPerUnit,
      (at.x - origin.x) * pxPerUnit, (at.y - origin.y) * pxPerUnit,
    );
    context.font = `${note.sizePt}px ${TUNABLES.textNote.fontFamily}`;
    context.fillStyle = note.color;
    context.textBaseline = 'alphabetic';
    textLines(note.text).forEach((line, index) => {
      const measured = context.measureText(line).width;
      if (measured > 0) {
        context.save();
        context.scale(lineWidth(line, note.sizePt, metrics) / measured, 1);
        context.fillText(line, 0, note.sizePt * (metrics.ascent + index * metrics.lineHeight));
        context.restore();
      }
    });
    context.restore();
  }
}
