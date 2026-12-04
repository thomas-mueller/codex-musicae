import { inject, Injectable } from '@angular/core';

import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import { TUNABLES } from '../../config/tunables';
import { annotationAt, clientToSlide, movedNote, movedStroke, NO_ANNOTATIONS, overlappedStamp, slidePointToUser, startOwner } from '../core';
import type { AnnotationSet, Movable, PlacedPage, Point, Rect, SlideComposition, ViewState } from '../core';
import { newAnnotationId } from '../state/annotation-id';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { TextEditStore } from '../state/text-edit.store';
import { ToolSettingsStore } from '../state/tool-settings.store';
import { UiStore } from '../state/ui.store';
import { InkInput } from './ink-input';

/** Where a drag is shown. Implemented by the slide view. */
interface MoveSurface {
  /** Shows the one being moved `delta` slide units from its place, which stays empty meanwhile. */
  drag(item: Movable, delta: Point): void;
  /** Back to showing the document as it is. */
  drop(): void;
}

interface Candidate {
  readonly doc: DocumentStore;
  readonly item: Movable;
  readonly from: PlacedPage;
  readonly composition: SlideComposition;
  readonly stageRect: Rect;
  readonly view: ViewState;
  readonly displayScale: number;
  /** Where the press was, slide space. */
  readonly start: Point;
}

function only(item: Movable): AnnotationSet {
  switch (item.kind) {
    case 'text':
      return { ...NO_ANNOTATIONS, texts: [item.note] };
    case 'stamp':
      return { ...NO_ANNOTATIONS, stamps: [item.note] };
    default:
      return { ...NO_ANNOTATIONS, strokes: [item.note] };
  }
}

/** The one being moved after the drop, with a new id. */
function moved(item: Movable, from: PlacedPage, to: PlacedPage, delta: Point): Movable {
  const id = newAnnotationId();
  switch (item.kind) {
    case 'text':
      return { kind: 'text', note: movedNote(item.note, id, from, to, delta) };
    case 'stamp':
      return { kind: 'stamp', note: movedNote(item.note, id, from, to, delta) };
    default:
      return { kind: 'stroke', note: movedStroke(item.note, id, from, to, delta) };
  }
}

/**
 * ANN-052: dragging an annotation: with the mover any of them, with the text or the stamp tool a text or a stamp. A press
 * notes what lies under it; only when the pointer then moves (`start`) is it a drag, else the press stays a tap of the tool.
 * With the stamp tool a stamp that the one to be placed would overlap counts as lying under the press (ANN-054).
 */
@Injectable({ providedIn: 'root' })
export class MoveInput {
  private readonly session = inject(SessionStore);
  private readonly nav = inject(SlideNavStore);
  private readonly textEdit = inject(TextEditStore);
  private readonly ink = inject(InkInput);
  private readonly ui = inject(UiStore);
  private readonly settings = inject(ToolSettingsStore);
  private surface: MoveSurface | null = null;
  private candidate: Candidate | null = null;
  private dragging = false;

  /** The returned function removes the surface. */
  attach(surface: MoveSurface): () => void {
    this.surface = surface;
    return () => {
      this.cancel();
      if (this.surface === surface) {
        this.surface = null;
      }
    };
  }

  /** True when something lies under the press that this tool could drag; not while a text is being typed. */
  press(client: Point, stageRect: Rect): boolean {
    this.cancel();
    const at = this.locate(client, stageRect);
    if (!at) {
      return false;
    }
    const { doc, composition, view, displayScale, start } = at;
    const boxOfPage = (page: number) => doc.pageInfos()[page]?.box;
    const hit =
      this.overlap(at) ??
      annotationAt(composition, start, TUNABLES.annotation.eraserHitRadiusPx / (displayScale * view.zoom), {
        textsOfPage: (page) => doc.textsOfPage(page),
        stampsOfPage: (page) => doc.stampsOfPage(page),
        strokesOfPage: this.ui.tool() === 'mover' ? (page) => doc.strokesOfPage(page) : undefined,
        boxOfPage,
        metrics: TEXT_METRICS,
        shapes: STAMP_SHAPES,
      });
    const box = hit ? boxOfPage(hit.placement.pageIndex) : undefined;
    if (!hit || !box) {
      return false;
    }
    this.candidate = { doc, item: hit.item, from: { placement: hit.placement, box }, composition, stageRect, view, displayScale, start };
    return true;
  }

  /** ANN-054: with the stamp tool, whether the stamp placed here would overlap one: a tap then places nothing. */
  overlapsStamp(client: Point, stageRect: Rect): boolean {
    const at = this.locate(client, stageRect);
    return at !== null && this.overlap(at) !== null;
  }

  /** The press became a drag: navigation and saving wait for its end. */
  start(): void {
    if (this.candidate && !this.dragging) {
      this.dragging = true;
      this.candidate.doc.strokeStarted();
    }
  }

  drag(client: Point): void {
    if (this.candidate && this.dragging) {
      this.surface?.drag(this.candidate.item, this.deltaOf(this.candidate, this.slidePoint(this.candidate, client)));
    }
  }

  /** The drop: onto what is shown there, or, on canvas grey, onto its own page; one undo step. */
  release(client: Point): void {
    const candidate = this.candidate;
    if (!candidate || !this.dragging) {
      this.cancel();
      return;
    }
    const { doc, item, from, composition } = candidate;
    const point = this.slidePoint(candidate, client);
    const owner = startOwner(composition, point);
    const box = owner ? doc.pageInfos()[owner.pageIndex]?.box : undefined;
    const to = owner && box ? { placement: owner, box } : from;
    doc.changeAnnotations(only(item), only(moved(item, from, to, this.deltaOf(candidate, point))));
    this.cancel();
  }

  /** Ends the press or the drag; a drag that was not released changes nothing. */
  cancel(): void {
    const candidate = this.candidate;
    this.candidate = null;
    if (candidate && this.dragging) {
      this.dragging = false;
      this.surface?.drop();
      candidate.doc.strokeEnded();
    }
  }

  /** The slide under a client position; null while nothing can be moved or placed there. */
  private locate(client: Point, stageRect: Rect): Omit<Candidate, 'item' | 'from'> | null {
    const doc = this.session.activeDocument();
    const composition = this.ink.composition();
    const displayScale = this.nav.displayScale();
    if (this.textEdit.editing() || !doc || doc.status() !== 'ready' || !composition || displayScale <= 0) {
      return null;
    }
    const view = this.nav.view();
    const start = clientToSlide(client, stageRect, view, displayScale, { width: composition.width, height: composition.height });
    return { doc, composition, stageRect, view, displayScale, start };
  }

  private overlap({ doc, composition, start }: Omit<Candidate, 'item' | 'from'>): { item: Movable; placement: PlacedPage['placement'] } | null {
    if (this.ui.tool() !== 'stamp') {
      return null;
    }
    const placement = startOwner(composition, start);
    const box = placement ? doc.pageInfos()[placement.pageIndex]?.box : undefined;
    if (!placement || !box) {
      return null;
    }
    const wanted = {
      id: '',
      pageIndex: placement.pageIndex,
      at: slidePointToUser(placement, box, start),
      symbol: this.settings.stamp(),
      sizePt: this.settings.stampSize(),
      color: '',
      rotate: box.rotate,
    };
    const note = overlappedStamp(wanted, doc.stampsOfPage(placement.pageIndex), STAMP_SHAPES);
    return note ? { item: { kind: 'stamp', note }, placement } : null;
  }

  private slidePoint({ stageRect, view, displayScale, composition }: Candidate, client: Point): Point {
    return clientToSlide(client, stageRect, view, displayScale, { width: composition.width, height: composition.height });
  }

  private deltaOf({ start }: Candidate, point: Point): Point {
    return { x: point.x - start.x, y: point.y - start.y };
  }
}
