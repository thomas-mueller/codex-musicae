import { inject, Injectable } from '@angular/core';

import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import { TUNABLES } from '../../config/tunables';
import { NO_ANNOTATIONS, placementsAt, simplifyPath, slidePointToUser, stampHit, startOwner, strokeHit, textHit } from '../core';
import type { InkStroke, PageBox, Point, Rect, StampNote, StrokeOwner, TextNote } from '../core';
import { newAnnotationId } from '../state/annotation-id';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import type { StrokeStyle } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { DrawSurfaces } from './draw-surface';
import type { DrawPlace } from './draw-surface';

interface Drawing {
  readonly doc: DocumentStore;
  readonly owner: StrokeOwner;
  readonly box: PageBox;
  readonly style: StrokeStyle;
  readonly place: DrawPlace;
  readonly points: Point[];
}

/** The eraser gesture: what it has touched so far stays in the model until the pointer is released. */
interface Erasing {
  readonly doc: DocumentStore;
  /** Where it began: samples beyond everything that can be drawn on are measured from here. */
  readonly start: DrawPlace;
  readonly stageRect: Rect;
  readonly strokes: Map<string, InkStroke>;
  readonly texts: Map<string, TextNote>;
  readonly stamps: Map<string, StampNote>;
}

/**
 * One stroke at a time, from the first pointer-down to the pointer-up. Imperative and free of signal writes per point
 * (ANN-011); the only reactive writes are `strokeStarted`/`strokeEnded` of the document. Points are stored in PDF user
 * space of the page that owns the start point, using the owner's translation for all points. ANN-009, ANN-010
 */
@Injectable({ providedIn: 'root' })
export class InkInput {
  private readonly ui = inject(UiStore);
  private readonly session = inject(SessionStore);
  private readonly settings = inject(ToolSettingsStore);
  private readonly surfaces = inject(DrawSurfaces);
  private drawing: Drawing | null = null;
  private erasing: Erasing | null = null;

  constructor() {
    this.surfaces.onGone(() => this.cancel());
  }

  /** True when a stroke started; false when the gesture is to be ignored (no tool, grey outside the page, ...). ANN-010 */
  begin(client: Point, stageRect: Rect): boolean {
    this.cancel();
    const tool = this.ui.tool();
    const doc = this.session.activeDocument();
    const place = this.surfaces.at(client, stageRect);
    if (!doc || doc.status() !== 'ready' || !place || tool === null || tool === 'text' || tool === 'stamp' || tool === 'mover') {
      return false;
    }
    if (tool === 'eraser') {
      this.erasing = { doc, start: place, stageRect, strokes: new Map(), texts: new Map(), stamps: new Map() };
      doc.strokeStarted();
      this.move([client]);
      return true;
    }
    const owner = startOwner(place.composition, place.toUnits(client));
    const box = owner ? doc.pageInfos()[owner.pageIndex]?.box : undefined;
    if (!owner || !box) {
      return false;
    }
    const style = this.settings.style(tool);
    this.drawing = { doc, owner, box, style, place, points: [] };
    doc.strokeStarted();
    place.live.begin(style);
    this.move([client]);
    return true;
  }

  /** All samples since the last call (coalesced events), in order; consecutive duplicates are skipped. */
  move(clientPoints: readonly Point[]): void {
    if (this.erasing) {
      this.erase(this.erasing, clientPoints);
      return;
    }
    const drawing = this.drawing;
    if (!drawing) {
      return;
    }
    const shown: Point[] = [];
    for (const client of clientPoints) {
      const slide = drawing.place.toUnits(client);
      const user = slidePointToUser(drawing.owner, drawing.box, slide);
      const previous = drawing.points[drawing.points.length - 1];
      if (previous === undefined || previous.x !== user.x || previous.y !== user.y) {
        drawing.points.push(user);
        shown.push(slide);
      }
    }
    drawing.place.live.add(shown);
  }

  /** ANN-011: simplified and committed once; fewer than two distinct points make a dot. */
  end(): void {
    const erasing = this.erasing;
    if (erasing) {
      this.erasing = null;
      const { strokes, texts, stamps } = erasing;
      // one undo step; nothing hit, no step
      erasing.doc.changeAnnotations({ strokes: [...strokes.values()], texts: [...texts.values()], stamps: [...stamps.values()] }, NO_ANNOTATIONS);
      this.surfaces.hide(new Set()); // the model is already updated, so nothing flashes back
      erasing.doc.strokeEnded();
      return;
    }
    const drawing = this.drawing;
    if (!drawing) {
      return;
    }
    this.drawing = null;
    const simplified = simplifyPath(drawing.points, TUNABLES.annotation.simplifyEpsilonPt);
    const only = simplified[0];
    const points = simplified.length < 2 && only !== undefined ? [only, { ...only }] : simplified;
    const stroke: InkStroke = { id: newAnnotationId(), pageIndex: drawing.owner.pageIndex, points, ...drawing.style };
    drawing.doc.addStroke(stroke);
    drawing.place.live.clear();
    drawing.doc.strokeEnded();
  }

  /** Pointer cancel or a second pointer: nothing is kept and no undo step is made. */
  cancel(): void {
    const erasing = this.erasing;
    if (erasing) {
      this.erasing = null;
      this.surfaces.hide(new Set());
      erasing.doc.strokeEnded();
      return;
    }
    const drawing = this.drawing;
    if (!drawing) {
      return;
    }
    this.drawing = null;
    drawing.place.live.clear();
    drawing.doc.strokeEnded();
  }

  /**
   * ANN-005, ANN-045: every stroke, text and stamp of a page that lies within `T:annotation.eraserHitRadiusPx` (screen) of a
   * sample, on every placement of that page under the sample. What is newly touched disappears from the layer at once.
   */
  private erase(erasing: Erasing, clientPoints: readonly Point[]): void {
    const { doc } = erasing;
    const count = (): number => erasing.strokes.size + erasing.texts.size + erasing.stamps.size;
    const before = count();
    const take = <T extends { readonly id: string }>(hits: Map<string, T>, all: readonly T[], isHit: (one: T) => boolean): void => {
      for (const one of all) {
        if (!hits.has(one.id) && isHit(one)) {
          hits.set(one.id, one);
        }
      }
    };
    for (const client of clientPoints) {
      // ANN-062: on the pages the eraser goes on from one page to the next
      const place = this.surfaces.at(client, erasing.stageRect) ?? erasing.start;
      const radiusPt = TUNABLES.annotation.eraserHitRadiusPx / place.pxPerUnit;
      const slide = place.toUnits(client);
      for (const placement of placementsAt(place.composition, slide)) {
        const box = doc.pageInfos()[placement.pageIndex]?.box;
        if (!box) {
          continue;
        }
        const user = slidePointToUser(placement, box, slide);
        const page = placement.pageIndex;
        take(erasing.strokes, doc.strokesOfPage(page), (stroke) => strokeHit(stroke, user, radiusPt));
        take(erasing.texts, doc.textsOfPage(page), (note) => textHit(note, user, radiusPt, TEXT_METRICS));
        take(erasing.stamps, doc.stampsOfPage(page), (note) => stampHit(note, STAMP_SHAPES, user, radiusPt));
      }
    }
    if (count() > before) {
      this.surfaces.hide(new Set([...erasing.strokes.keys(), ...erasing.texts.keys(), ...erasing.stamps.keys()]));
    }
  }
}
