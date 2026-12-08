import { TEXT_METRICS } from '../../../config/text-metrics';
import type { PlacedStamp, PlacedStroke, PlacedText } from '../../core';
import { drawPlaced } from './ink-draw';
import { drawStamps } from './stamp-draw';
import { drawTexts } from './text-draw';
import type { InkKind } from './ink-draw';

const KINDS: readonly InkKind[] = ['highlighter', 'pen'];
const NOTHING_HIDDEN: ReadonlySet<string> = new Set();

/**
 * The ink, text and stamps of the slide on display: one canvas for the highlighter (blended with the page by CSS multiply)
 * and one for pens and, above them, texts and stamps, both with the geometry of the slide canvas. Imperative, no signals.
 */
export class InkLayer {
  private placed: readonly PlacedStroke[] = [];
  private texts: readonly PlacedText[] = [];
  private stamps: readonly PlacedStamp[] = [];
  private pxPerUnit = 1;

  constructor(private readonly base: Readonly<Record<InkKind, HTMLCanvasElement>>) {}

  /** Same pixel and CSS size as the slide canvas; resizing also wipes the canvases. */
  resize(widthPx: number, heightPx: number, cssWidth: string, cssHeight: string, pxPerUnit: number): void {
    this.pxPerUnit = pxPerUnit;
    for (const kind of KINDS) {
      const canvas = this.base[kind];
      canvas.width = widthPx;
      canvas.height = heightPx;
      canvas.style.width = cssWidth;
      canvas.style.height = cssHeight;
    }
  }

  /** The strokes, texts and stamps to show, in slide space. */
  setContent(placed: readonly PlacedStroke[], texts: readonly PlacedText[], stamps: readonly PlacedStamp[]): void {
    this.placed = placed;
    this.texts = texts;
    this.stamps = stamps;
    for (const kind of KINDS) {
      this.draw(kind);
    }
  }

  private draw(kind: InkKind): void {
    const canvas = this.base[kind];
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    const origin = { x: 0, y: 0 };
    drawPlaced(context, this.placed, origin, this.pxPerUnit, kind, NOTHING_HIDDEN);
    if (kind === 'pen') {
      drawTexts(context, this.texts, origin, this.pxPerUnit, TEXT_METRICS);
      drawStamps(context, this.stamps, origin, this.pxPerUnit);
    }
  }
}
