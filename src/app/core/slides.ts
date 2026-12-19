/**
 * core/slides — slide packing. Requirements: SLD-001..SLD-006, SLD-012, SLD-023..SLD-027, SLD-035.
 * All geometry in page display space (PDF points).
 */
import { rectUnion, type Rect } from './geometry';

/** Tolerance when comparing a stack height with the slide height (SLD-003). */
const STACK_EPSILON = 1e-9;

/** A system with its padded area (clamped to the page), as produced by `paddedArea`. */
export interface SystemGeom {
  readonly index: number; // 1-based print index
  readonly pageIndex: number;
  readonly box: Rect;
  readonly padded: Rect;
}

/** SLD-032: the slides per page of a file ("page break"); a number is that many slides per page. */
export type PageBreak = 'off' | 'auto' | 1 | 2 | 3 | 4;

/** Every choice, in the order it is offered. */
export const PAGE_BREAKS: readonly PageBreak[] = ['off', 'auto', ...['1', '2', '3', '4'].map((count) => Number(count) as PageBreak)];

export interface PackInput {
  /** Playing order: system indices (1..N). */
  readonly entries: readonly number[];
  /** forcedBreakAfter[i] === true forces a slide boundary between entries[i] and entries[i+1]. Length = entries.length - 1. */
  readonly forcedBreakAfter: readonly boolean[];
  /** SLD-035: the slide breaks of the user by junction (after system k in print); they also cut the parts of a page. */
  readonly breakJunctions?: ReadonlySet<number>;
  /** All systems; systems[k].index === k + 1. */
  readonly systems: readonly SystemGeom[];
  /** W_ref: slide width in PDF units (SLD-002). */
  readonly slideWidth: number;
  /** r = width / height of a normal slide. */
  readonly aspectRatio: number;
}

/** A vertical piece of a slide: one system, or several consecutive entries adjacent in print order on one page. */
export interface Region {
  readonly pageIndex: number;
  readonly firstSystem: number;
  readonly lastSystem: number;
  /** Union (bounding box) of the padded areas of its systems, in page display space. */
  readonly area: Rect;
  /** Inclusive range of entry positions (0-based indices into `entries`). */
  readonly entryStart: number;
  readonly entryEnd: number;
}

export interface SlidePlan {
  /** Inclusive range of entry positions (0-based indices into `entries`). */
  readonly entryStart: number;
  readonly entryEnd: number;
  readonly regions: readonly Region[];
  /** Logical slide size in PDF units (enlarged slides: height = stackHeight, width = height * aspectRatio). */
  readonly width: number;
  readonly height: number;
  /** Sum of the region heights. */
  readonly stackHeight: number;
  /** True when the content is taller than the normal slide height (SLD-006; SLD-026: a part of a page). */
  readonly enlarged: boolean;
}

/** SLD-002: maximum `padded.width` over all systems. */
export function referenceWidth(systems: readonly SystemGeom[]): number {
  return systems.reduce((max, s) => Math.max(max, s.padded.width), 0);
}

const stackOf = (regions: readonly Region[]): number => regions.reduce((sum, r) => sum + r.area.height, 0);

const newRegion = (s: SystemGeom, i: number): Region => ({
  pageIndex: s.pageIndex,
  firstSystem: s.index,
  lastSystem: s.index,
  area: { ...s.padded },
  entryStart: i,
  entryEnd: i,
});

/** The regions after adding entry `i`: merged into the last region when it is next in print order on the same page. */
function addEntry(regions: readonly Region[], input: PackInput, i: number, s: SystemGeom): Region[] {
  const previousIndex = input.entries[i - 1] ?? 0;
  const prev = input.systems[previousIndex - 1];
  const adjacent = s.index === previousIndex + 1 && prev?.pageIndex === s.pageIndex;
  const result = [...regions];
  const last = result[result.length - 1];
  if (adjacent && last) {
    result[result.length - 1] = { ...last, area: rectUnion(last.area, s.padded), lastSystem: s.index, entryEnd: i };
  } else {
    result.push(newRegion(s, i));
  }
  return result;
}

/** A slide of the normal size, or enlarged to hold a stack taller than that. */
function closeSlide(input: PackInput, entryStart: number, entryEnd: number, regions: readonly Region[]): SlidePlan {
  const { slideWidth, aspectRatio } = input;
  const slideHeight = slideWidth / aspectRatio;
  const stackHeight = stackOf(regions);
  const enlarged = stackHeight > slideHeight + STACK_EPSILON;
  const height = enlarged ? stackHeight : slideHeight;
  const width = enlarged ? height * aspectRatio : slideWidth;
  return { entryStart, entryEnd, regions, width, height, stackHeight, enlarged };
}

/**
 * Greedy packing in playing order. H = slideWidth / aspectRatio.
 * For each entry i (in order) with system s:
 *   - If a slide is open and forcedBreakAfter[i - 1] is not true, try to add s:
 *       adjacent = entries[i] === entries[i-1] + 1 AND the two systems are on the same page.
 *       If adjacent: merge into the LAST region (area = union of the old area and s.padded; lastSystem = s.index; entryEnd = i).
 *       Else: append a new region (area = s.padded).
 *       stack = sum of region area heights. If stack <= H + 1e-9: accept and continue with the next entry.
 *   - Otherwise close the open slide and open a new one whose only region is s (entryStart = i).
 * When closing: enlarged = stack > H + 1e-9; height = enlarged ? stack : H; width = enlarged ? height * aspectRatio : slideWidth.
 * An enlarged slide of this packing always holds a single entry. No entries -> []. Slide entry ranges cover 0..entries.length-1 without gaps.
 */
export function packSlides(input: PackInput): SlidePlan[] {
  const { entries, forcedBreakAfter, systems, slideWidth, aspectRatio } = input;
  const slideHeight = slideWidth / aspectRatio;
  const slides: SlidePlan[] = [];
  let open: { entryStart: number; regions: Region[] } | null = null;

  entries.forEach((systemIndex, i) => {
    const s = systems[systemIndex - 1];
    if (!s) {
      return;
    }
    if (open && forcedBreakAfter[i - 1] !== true) {
      const trial = addEntry(open.regions, input, i, s);
      if (stackOf(trial) <= slideHeight + STACK_EPSILON) {
        open.regions = trial;
        return;
      }
    }
    if (open) {
      slides.push(closeSlide(input, open.entryStart, i - 1, open.regions));
    }
    open = { entryStart: i, regions: [newRegion(s, i)] };
  });

  if (open) {
    const { entryStart, regions } = open;
    slides.push(closeSlide(input, entryStart, entries.length - 1, regions));
  }
  return slides;
}

/**
 * Cuts the sequence 0..count-1 into exactly `parts` non-empty contiguous pieces (1 <= parts <= count) and returns the end
 * (exclusive) of each. `height(from, to)` is the height of the piece from..to-1, Infinity where it is not allowed.
 * Chosen: the lowest tallest piece; among those the smallest sum of squared heights; among those the earlier pieces longer.
 */
function splitEvenly(count: number, parts: number, height: (from: number, to: number) => number): number[] {
  interface Cut {
    readonly cost: number;
    readonly ends: readonly number[];
  }
  /** The cheapest cut of from..count-1 into `left` pieces; `join` combines a piece with the cost of the rest. */
  const cheapest = (join: (piece: number, rest: number) => number, piece: (from: number, to: number) => number): Cut => {
    const memo = new Map<string, Cut>();
    const cut = (from: number, left: number): Cut => {
      const key = `${from}/${left}`;
      let best = memo.get(key);
      if (best) {
        return best;
      }
      best = { cost: Infinity, ends: [] };
      // Longest first piece first, and only a strictly cheaper cut replaces it.
      for (let to = count - left + 1; to > from; to--) {
        if (left === 1 && to !== count) {
          continue;
        }
        const rest = left === 1 ? { cost: 0, ends: [] } : cut(to, left - 1);
        const cost = join(piece(from, to), rest.cost);
        if (cost < best.cost - STACK_EPSILON) {
          best = { cost, ends: [to, ...rest.ends] };
        }
      }
      memo.set(key, best);
      return best;
    };
    return cut(0, parts);
  };
  const tallest = cheapest(Math.max, height).cost;
  const square = (from: number, to: number): number => {
    const h = height(from, to);
    return h <= tallest + STACK_EPSILON ? h * h : Infinity;
  };
  return [...cheapest((a, b) => a + b, square).ends];
}

/**
 * SLD-025: page break "auto". A run ends at a slide break and where the next entry lies on another page. Each run gets as
 * many slides as greedy packing needs for it, cut by `splitEvenly`; a piece must fit the slide height unless it is a
 * single entry.
 */
function packAuto(input: PackInput): SlidePlan[] {
  const { entries, forcedBreakAfter, systems, slideWidth, aspectRatio } = input;
  const slideHeight = slideWidth / aspectRatio;
  const pageOf = (i: number): number | undefined => systems[(entries[i] ?? 0) - 1]?.pageIndex;
  const regionsOf = (from: number, to: number): Region[] => {
    let regions: Region[] = [];
    for (let i = from; i < to; i++) {
      const s = systems[(entries[i] ?? 0) - 1];
      if (s) {
        regions = i === from ? [newRegion(s, i)] : addEntry(regions, input, i, s);
      }
    }
    return regions;
  };
  const slides: SlidePlan[] = [];
  let start = 0;
  for (let end = 1; end <= entries.length; end++) {
    if (end < entries.length && forcedBreakAfter[end - 1] !== true && pageOf(end) === pageOf(start)) {
      continue;
    }
    const first = start;
    const needed = packSlides({ ...input, entries: entries.slice(first, end), forcedBreakAfter: [] }).length;
    if (needed > 0) {
      let from = first;
      for (const length of splitEvenly(end - first, needed, (a, b) => {
        const stack = stackOf(regionsOf(first + a, first + b));
        return b - a === 1 || stack <= slideHeight + STACK_EPSILON ? stack : Infinity;
      })) {
        const to = first + length;
        slides.push(closeSlide(input, from, to - 1, regionsOf(from, to)));
        from = to;
      }
    }
    start = end;
  }
  return slides;
}

/** A fixed part of a page: consecutive systems in print order. */
type PagePart = Pick<Region, 'pageIndex' | 'firstSystem' | 'lastSystem' | 'area'>;

const unionOfPadded = (systems: readonly SystemGeom[]): Rect => systems.map((s) => s.padded).reduce(rectUnion);

/**
 * SLD-026, SLD-035: every page's systems cut into `perPage` parts (fewer where a page has fewer systems), each cut again
 * after a system with a slide break of the user; looked up by system index.
 */
function pageParts(systems: readonly SystemGeom[], perPage: number, breaks: ReadonlySet<number>): ReadonlyMap<number, PagePart> {
  const pages = new Map<number, SystemGeom[]>();
  for (const system of systems) {
    pages.set(system.pageIndex, [...(pages.get(system.pageIndex) ?? []), system]);
  }
  const bySystem = new Map<number, PagePart>();
  for (const [pageIndex, onPage] of pages) {
    const ends = splitEvenly(onPage.length, Math.min(perPage, onPage.length), (from, to) => unionOfPadded(onPage.slice(from, to)).height);
    const cuts = new Set([...ends, ...onPage.flatMap((system, i) => (breaks.has(system.index) ? [i + 1] : []))]);
    let from = 0;
    for (const to of [...cuts].sort((a, b) => a - b)) {
      const members = onPage.slice(from, to);
      const part = {
        pageIndex,
        firstSystem: members[0]?.index ?? 0,
        lastSystem: members[members.length - 1]?.index ?? 0,
        area: unionOfPadded(members),
      };
      members.forEach((member) => bySystem.set(member.index, part));
      from = to;
    }
  }
  return bySystem;
}

/**
 * SLD-026, SLD-035: n slides per page. A slide is always one complete part, whatever of it is played; a new one starts where
 * the playing order moves into another part or passes a slide break.
 */
function packParts(input: PackInput, perPage: number): SlidePlan[] {
  const { entries, forcedBreakAfter } = input;
  const parts = pageParts(input.systems, perPage, input.breakJunctions ?? new Set());
  const slides: SlidePlan[] = [];
  let start = 0;
  for (let end = 1; end <= entries.length; end++) {
    const part = parts.get(entries[start] ?? 0);
    if (end < entries.length && forcedBreakAfter[end - 1] !== true && parts.get(entries[end] ?? 0) === part) {
      continue;
    }
    if (part) {
      slides.push(closeSlide(input, start, end - 1, [{ ...part, entryStart: start, entryEnd: end - 1 }]));
    }
    start = end;
  }
  return slides;
}

/** SLD-032: the slides of the playing order in the page-break mode; "off" is `packSlides` (SLD-024). */
export function buildSlides(input: PackInput, pageBreak: PageBreak): SlidePlan[] {
  if (pageBreak === 'off') {
    return packSlides(input);
  }
  return pageBreak === 'auto' ? packAuto(input) : packParts(input, pageBreak);
}

/** Index of the slide whose [entryStart, entryEnd] contains `entryIndex`, or -1. */
export function slideIndexOfEntry(slides: readonly SlidePlan[], entryIndex: number): number {
  return slides.findIndex((s) => s.entryStart <= entryIndex && entryIndex <= s.entryEnd);
}

/**
 * Entry position (index into `entries`) that represents `systemIndex` after the playing order changed (SLD-012, FIL-014):
 *  - the first entry whose value equals systemIndex;
 *  - else the first entry (lowest position) whose value is the smallest value greater than systemIndex;
 *  - else the last entry position;
 *  - -1 if `entries` is empty.
 */
export function findEntryForSystem(entries: readonly number[], systemIndex: number): number {
  if (entries.length === 0) {
    return -1;
  }
  const exact = entries.indexOf(systemIndex);
  if (exact >= 0) {
    return exact;
  }
  let best = -1;
  entries.forEach((value, i) => {
    if (value > systemIndex && (best < 0 || value < (entries[best] ?? Infinity))) {
      best = i;
    }
  });
  return best >= 0 ? best : entries.length - 1;
}

/**
 * SLD-034: the junctions where a new slide starts between two systems that are neighbours in print. A slide that starts
 * because the playing order jumps is at none.
 */
export function slideBoundaries(slides: readonly SlidePlan[], entries: readonly number[]): ReadonlySet<number> {
  const boundaries = new Set<number>();
  for (const { entryEnd } of slides.slice(0, -1)) {
    const system = entries[entryEnd];
    if (system !== undefined && entries[entryEnd + 1] === system + 1) {
      boundaries.add(system);
    }
  }
  return boundaries;
}
