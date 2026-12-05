import { Injectable } from '@angular/core';

import type { Rect } from '../core';

/** One tile of a layer, as it is on screen (TST-017). */
interface TileReport {
  /** The content of the tile in the units of its layer (page points; slide units). */
  readonly rect: Rect;
  /** Where its canvas is, in client px. */
  readonly box: Rect;
  readonly bitmapWidth: number;
  readonly bitmapHeight: number;
  /** Rendered for the scale and content on display. */
  readonly current: boolean;
  readonly drawn: boolean;
  readonly pending: boolean;
}

export interface TileLayerReport {
  readonly kind: 'page' | 'slide';
  readonly pageIndex: number | null;
  /** Box of the page or slide the tiles lie on, and of what can be seen of it, in client px. */
  readonly origin: Rect;
  readonly viewport: Rect;
  /** Client px per unit. */
  readonly unitPx: number;
  /** Whether the visible part is to be covered by tiles (a slide at fit zoom has none). */
  readonly tiled: boolean;
  /** Something is still to come: a render, or the zoom has not settled. */
  readonly pending: boolean;
  /** Pieces of the slide itself that were painted without their bitmap. */
  readonly missing: number;
  readonly tiles: readonly TileReport[];
}

/** TST-017: what the tile layers show, for the debug hook. A layer registers a reporter that only reads. */
@Injectable({ providedIn: 'root' })
export class TileProbe {
  private readonly layers = new Set<() => TileLayerReport | null>();

  /** Returns the function that takes the reporter out again. */
  register(report: () => TileLayerReport | null): () => void {
    this.layers.add(report);
    return () => this.layers.delete(report);
  }

  read(): TileLayerReport[] {
    return [...this.layers].map((report) => report()).filter((report) => report !== null);
  }
}
