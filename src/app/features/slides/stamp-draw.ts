import { TUNABLES } from '../../../config/tunables';
import { parsePath } from '../../core';
import type { PlacedStamp, Point } from '../../core';

/** The part of a 2D context that drawing stamps needs, so that a spec can record it. */
type StampContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'setTransform' | 'scale' | 'beginPath' | 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'closePath' | 'fill'
  | 'fillText' | 'measureText' | 'font' | 'fillStyle' | 'textBaseline'
>;

/**
 * ANN-012, SAV-018: the stamps of a slide, `origin` being the slide point at the canvas's top left. The context is set up so
 * that its units are points from the top-left corner of the stamp's box, along its reading directions.
 */
export function drawStamps(context: StampContext, stamps: readonly PlacedStamp[], origin: Point, pxPerUnit: number): void {
  for (const { note, shape, origin: at, right, down } of stamps) {
    const [left, , rightEdge, top] = shape.box;
    const size = note.sizePt;
    context.save();
    context.setTransform(
      right.x * pxPerUnit, right.y * pxPerUnit, down.x * pxPerUnit, down.y * pxPerUnit,
      (at.x - origin.x) * pxPerUnit, (at.y - origin.y) * pxPerUnit,
    );
    context.fillStyle = note.color;
    if ('text' in shape) {
      context.font = `${shape.italic ? 'italic ' : ''}${size}px ${TUNABLES.textNote.fontFamily}`;
      context.textBaseline = 'alphabetic';
      const measured = context.measureText(shape.text).width;
      if (measured > 0) {
        context.save();
        context.scale((((shape.textRight ?? rightEdge) - left) * size) / measured, 1);
        context.fillText(shape.text, 0, top * size);
        context.restore();
      }
    }
    const outline = 'text' in shape ? shape.accidental : shape.path;
    if (outline !== undefined) {
      context.beginPath();
      for (const { op, values } of parsePath(outline)) {
        const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x = 0, y = 0] = values.map((value, i) => (i % 2 === 0 ? value - left : top - value) * size);
        if (op === 'M') {
          context.moveTo(x1, y1);
        } else if (op === 'L') {
          context.lineTo(x1, y1);
        } else if (op === 'C') {
          context.bezierCurveTo(x1, y1, x2, y2, x, y);
        } else {
          context.closePath();
        }
      }
      context.fill();
    }
    context.restore();
  }
}
