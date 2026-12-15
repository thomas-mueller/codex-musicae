import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, untracked } from '@angular/core';

import { TUNABLES } from '../../../config/tunables';
import { nearestFirst, tilesCovering } from '../../core';
import type { Rect, Size } from '../../core';
import type { DocumentStore } from '../../state/document.store';
import { RegionRenderer } from '../../state/region-renderer';
import { Scheduler } from '../../state/scheduler';
import { TileProbe } from '../../state/tile-probe';
import type { TileLayerReport } from '../../state/tile-probe';

interface Tile {
  readonly scale: number;
  readonly rect: Rect;
  readonly canvas: HTMLCanvasElement;
  readonly controller: AbortController;
  readonly cls: 'visible' | 'prefetch';
  done: boolean;
  drawn: boolean;
}

interface Inputs {
  readonly doc: DocumentStore;
  readonly pageIndex: number;
  readonly pageSize: Size;
  readonly settled: number;
  readonly live: number;
  readonly visible: Rect;
  readonly viewport: Rect;
}

const KEY_SEPARATOR = '|';

const intersects = (a: Rect, b: Rect): boolean =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);

/**
 * Tiles of one page, rendered lazily through the scheduler and bitmap cache (ORG-002, NFR-007, NFR-008).
 * Rects are page-local CSS px at the live scale. Tiles are rendered at the settled scale and shown scaled by
 * live/settled until the zoom settles; old tiles are dropped once the new ones are drawn. Canvases are managed
 * imperatively: no per-tile reactivity.
 */
@Component({
  selector: 'app-page-tiles',
  template: '',
  styles: ':host { position: absolute; inset: 0; overflow: hidden; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageTiles {
  readonly document = input.required<DocumentStore>();
  readonly pageIndex = input.required<number>();
  /** Page size in display space. */
  readonly pageSize = input.required<Size>();
  readonly settledScale = input.required<number>();
  readonly liveScale = input.required<number>();
  /** Part of the page to cover with tiles. */
  readonly visibleRect = input.required<Rect>();
  /** The scroll viewport in the same coordinates; tiles intersecting it are `visible`, the others `prefetch`. */
  readonly viewportRect = input.required<Rect>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly scheduler = inject(Scheduler);
  private readonly regions = inject(RegionRenderer);
  private readonly tiles = new Map<string, Tile>();
  private readonly attempts = new Map<string, number>();
  private currentScale = 0;
  private last: Inputs | null = null;
  /** The document and page the tiles were rendered for: tiles are keyed by scale and rectangle only. */
  private source: { doc: DocumentStore; pageIndex: number } | null = null;

  constructor() {
    effect(() => {
      const doc = this.document();
      const pageIndex = this.pageIndex();
      const pageSize = this.pageSize();
      const settled = this.settledScale();
      const live = this.liveScale();
      const visible = this.visibleRect();
      const viewport = this.viewportRect();
      untracked(() => this.reconcile({ doc, pageIndex, pageSize, settled, live, visible, viewport }));
    });
    const leaveProbe = inject(TileProbe).register(() => this.report());
    inject(DestroyRef).onDestroy(() => {
      leaveProbe();
      for (const key of [...this.tiles.keys()]) {
        this.release(key);
      }
    });
  }

  /** TST-017: the tiles as they are on screen; reads only. */
  private report(): TileLayerReport | null {
    const inputs = this.last;
    const scroller = this.host.closest<HTMLElement>('[data-testid="org-viewer"]');
    if (!inputs || !scroller) {
      return null;
    }
    const origin = this.host.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const tiles = [...this.tiles.values()].map(({ rect, scale, canvas, done, drawn }) => ({
      rect: { x: rect.x / scale, y: rect.y / scale, width: rect.width / scale, height: rect.height / scale },
      box: canvas.getBoundingClientRect(),
      bitmapWidth: canvas.width,
      bitmapHeight: canvas.height,
      current: scale === this.currentScale,
      drawn,
      pending: !done,
    }));
    return {
      kind: 'page',
      pageIndex: inputs.pageIndex,
      origin,
      viewport: { x: view.x, y: view.y, width: scroller.clientWidth, height: scroller.clientHeight },
      unitPx: origin.width / inputs.pageSize.width,
      tiled: true,
      pending: inputs.settled !== inputs.live || tiles.some((tile) => tile.pending),
      missing: 0,
      tiles,
    };
  }

  private reconcile(inputs: Inputs): void {
    const { doc, pageIndex, pageSize, settled, live, visible, viewport } = inputs;
    // FIL-005: the viewer is reused when another tab is selected; the tiles of the previous document must not stay.
    if (this.source && (this.source.doc !== doc || this.source.pageIndex !== pageIndex)) {
      for (const key of [...this.tiles.keys()]) {
        this.release(key);
      }
      this.attempts.clear();
    }
    this.source = { doc, pageIndex };
    this.last = inputs;
    if (settled !== this.currentScale) {
      // NFR-022: a scale may come back with tiles that were cancelled when it was left: they are asked for again.
      this.attempts.clear();
      for (const [key, tile] of [...this.tiles]) {
        if (tile.scale === settled && tile.done && !tile.drawn) {
          this.release(key);
        }
      }
    }
    this.currentScale = settled;
    if (settled <= 0 || live <= 0) {
      return;
    }
    const factor = settled / live;
    const toSettled = (r: Rect): Rect => ({ x: r.x * factor, y: r.y * factor, width: r.width * factor, height: r.height * factor });
    const viewportSettled = toSettled(viewport);
    // ORG-002: nearest to the viewport first, so that a page above it renders its lower end before its upper one
    const wanted = nearestFirst(
      tilesCovering(toSettled(visible), { width: pageSize.width * settled, height: pageSize.height * settled }, TUNABLES.resources.tileSizePx),
      viewportSettled,
    );
    const wantedKeys = new Set<string>();
    for (const rect of wanted) {
      const key = this.keyOf(settled, rect);
      wantedKeys.add(key);
      const cls = intersects(rect, viewportSettled) ? 'visible' : 'prefetch';
      const existing = this.tiles.get(key);
      // A margin tile that is not drawn yet and has scrolled into view starts over with the higher priority.
      if (existing && existing.cls === 'prefetch' && cls === 'visible' && !existing.drawn) {
        this.release(key);
      }
      if (!this.tiles.has(key)) {
        this.start(doc, pageIndex, key, settled, rect, cls);
      }
    }
    for (const [key, tile] of [...this.tiles]) {
      if (tile.scale === settled && !wantedKeys.has(key)) {
        this.release(key);
      }
    }
    for (const tile of this.tiles.values()) {
      this.place(tile, live);
    }
    this.sweep();
  }

  private keyOf(scale: number, rect: Rect): string {
    return [scale, rect.x, rect.y, rect.width, rect.height].join(KEY_SEPARATOR);
  }

  private start(doc: DocumentStore, pageIndex: number, key: string, scale: number, rect: Rect, cls: 'visible' | 'prefetch'): void {
    const canvas = this.host.ownerDocument.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.visibility = 'hidden';
    canvas.style.pointerEvents = 'none';
    this.host.appendChild(canvas);
    const tile: Tile = { scale, rect, canvas, controller: new AbortController(), cls, done: false, drawn: false };
    this.tiles.set(key, tile);
    const region: Rect = { x: rect.x / scale, y: rect.y / scale, width: rect.width / scale, height: rect.height / scale };
    const viewKey = `${doc.tabId}${KEY_SEPARATOR}org${KEY_SEPARATOR}${scale}`;
    void this.scheduler
      .submit(
        cls,
        async (taskSignal) => {
          const merged = new AbortController();
          const abort = (): void => merged.abort();
          taskSignal.addEventListener('abort', abort);
          tile.controller.signal.addEventListener('abort', abort);
          try {
            const rendered = await this.regions.renderRegionCached(doc, { pageIndex, region, scale }, merged.signal);
            if (rendered.ok && !merged.signal.aborted) {
              this.draw(tile, rendered.value); // owned by the cache: draw at once, never close
            } else if (!rendered.ok && !merged.signal.aborted) {
              throw new Error(rendered.error); // a failed render is retried like a preempted one (at most `tileRetryMax` times), not left blank (NFR-008)
            }
          } finally {
            taskSignal.removeEventListener('abort', abort);
            tile.controller.signal.removeEventListener('abort', abort);
          }
        },
        { viewKey },
      )
      .then((result) => {
        tile.done = true;
        // Cancelled because the view changed: no retry (it would be refused), and no sweep, so that the tiles of the earlier
        // level stay until those of the new one are there.
        if (!result.ok && !this.scheduler.isCurrentView(viewKey)) {
          return;
        }
        // Preempted by a higher-priority task (not aborted by us): try again, a few times at most (NFR-008).
        if (!result.ok && !tile.controller.signal.aborted && this.tiles.get(key) === tile && tile.scale === this.currentScale) {
          const tries = this.attempts.get(key) ?? 0;
          if (tries < TUNABLES.rendering.tileRetryMax && this.last) {
            this.attempts.set(key, tries + 1);
            this.release(key);
            this.reconcile(this.last);
            return;
          }
        }
        this.sweep();
      });
  }

  private draw(tile: Tile, bitmap: ImageBitmap): void {
    if (tile.controller.signal.aborted) {
      return;
    }
    tile.canvas.width = bitmap.width;
    tile.canvas.height = bitmap.height;
    const context = tile.canvas.getContext('2d');
    if (context) {
      context.drawImage(bitmap, 0, 0);
      tile.canvas.style.visibility = 'visible';
      tile.drawn = true;
    }
  }

  /** CSS box of a tile: its rect scaled from the scale it was rendered at to the live scale. */
  private place(tile: Tile, live: number): void {
    const ratio = live / tile.scale;
    const style = tile.canvas.style;
    style.left = `${tile.rect.x * ratio}px`;
    style.top = `${tile.rect.y * ratio}px`;
    style.width = `${tile.rect.width * ratio}px`;
    style.height = `${tile.rect.height * ratio}px`;
    style.zIndex = tile.scale === this.currentScale ? '1' : '0';
  }

  /** Old-scale tiles go once every tile of the current scale has finished (drawn or failed). */
  private sweep(): void {
    const current = [...this.tiles.values()].filter((t) => t.scale === this.currentScale);
    if (!current.every((t) => t.done)) {
      return;
    }
    for (const [key, tile] of [...this.tiles]) {
      if (tile.scale !== this.currentScale) {
        this.release(key);
      }
    }
  }

  private release(key: string): void {
    const tile = this.tiles.get(key);
    if (!tile) {
      return;
    }
    this.tiles.delete(key);
    tile.controller.abort();
    tile.canvas.width = 0;
    tile.canvas.height = 0;
    tile.canvas.remove();
  }
}
