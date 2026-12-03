import { inject, Injectable } from '@angular/core';

import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TEXT_METRICS } from '../../config/text-metrics';
import { TUNABLES } from '../../config/tunables';
import { clientToSlide, movedNote, NO_ANNOTATIONS, noteAt, startOwner } from '../core';
import type { AnnotationSet, MovableNote, PlacedPage, Point, Rect, SlideComposition, ViewState } from '../core';
import { newAnnotationId } from '../state/annotation-id';
import type { DocumentStore } from '../state/document.store';
import { SessionStore } from '../state/session.store';
import { SlideNavStore } from '../state/slide-nav.store';
import { TextEditStore } from '../state/text-edit.store';
import { InkInput } from './ink-input';

/** Where a drag is shown. Implemented by the slide view. */
interface MoveSurface {
  /** Shows the one being moved `delta` slide units from its place, which stays empty meanwhile. */
  drag(item: MovableNote, delta: Point): void;
  /** Back to showing the document as it is. */
  drop(): void;
}

interface Candidate {
  readonly doc: DocumentStore;
  readonly item: MovableNote;
  readonly from: PlacedPage;
  readonly composition: SlideComposition;
  readonly stageRect: Rect;
  readonly view: ViewState;
  readonly displayScale: number;
  /** Where the press was, slide space. */
  readonly start: Point;
}

function only(item: MovableNote, note = item.note): AnnotationSet {
  return item.kind === 'text'
    ? { ...NO_ANNOTATIONS, texts: [note as typeof item.note] }
    : { ...NO_ANNOTATIONS, stamps: [note as typeof item.note] };
}

/**
 * ANN-051: dragging a text or a stamp with the text or the stamp tool. A press notes what lies under it; only when the
 * pointer then moves (`start`) is it a drag, else the press stays a tap of the tool.
 */
@Injectable({ providedIn: 'root' })
export class MoveInput {
  private readonly session = inject(SessionStore);
  private readonly nav = inject(SlideNavStore);
  private readonly textEdit = inject(TextEditStore);
  private readonly ink = inject(InkInput);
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

  /** True when a text or stamp lies under the press and could be dragged; not while a text is being typed. */
  press(client: Point, stageRect: Rect): boolean {
    this.cancel();
    const doc = this.session.activeDocument();
    const composition = this.ink.composition();
    const displayScale = this.nav.displayScale();
    if (this.textEdit.editing() || !doc || doc.status() !== 'ready' || !composition || displayScale <= 0) {
      return false;
    }
    const view = this.nav.view();
    const start = clientToSlide(client, stageRect, view, displayScale, { width: composition.width, height: composition.height });
    const boxOfPage = (page: number) => doc.pageInfos()[page]?.box;
    const hit = noteAt(composition, start, TUNABLES.annotation.eraserHitRadiusPx / (displayScale * view.zoom), {
      textsOfPage: (page) => doc.textsOfPage(page),
      stampsOfPage: (page) => doc.stampsOfPage(page),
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
    doc.changeAnnotations(only(item), only(item, movedNote(item.note, newAnnotationId(), from, to, this.deltaOf(candidate, point))));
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

  private slidePoint({ stageRect, view, displayScale, composition }: Candidate, client: Point): Point {
    return clientToSlide(client, stageRect, view, displayScale, { width: composition.width, height: composition.height });
  }

  private deltaOf({ start }: Candidate, point: Point): Point {
    return { x: point.x - start.x, y: point.y - start.y };
  }
}
