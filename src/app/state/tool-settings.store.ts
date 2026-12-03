import { inject, Injectable, signal } from '@angular/core';

import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TUNABLES } from '../../config/tunables';
import { nextStep, roundToRange, storedWidthPt, usedStamp } from '../core';
import type { ParamRange } from '../core';
import { PREFERENCES } from '../ports/preferences';
import type { Tool } from './ui.store';

/** The tools that draw strokes. */
export type StyledTool = Exclude<Tool, 'eraser' | 'text' | 'stamp'>;

interface ToolSetting {
  readonly color: string;
  readonly widthPt: number;
}

/** What a stroke of the tool looks like. ANN-004 */
export interface StrokeStyle {
  readonly color: string;
  readonly widthPt: number;
  readonly opacity: number;
  readonly multiply: boolean;
}

const KEYS = { pen: 'tool.pen', highlighter: 'tool.highlighter', textSize: 'tool.textSize', stamp: 'tool.stamp', stampSize: 'tool.stampSize', recentStamps: 'tool.recentStamps', refineHint: 'tool.refineHint' } as const;
const PALETTE_KEYS = { pen: 'tool.penPalette', highlighter: 'tool.highlighterPalette' } as const;
const COLOR = /^#[0-9A-F]{6}$/i;

/** The palette a tool starts with. */
function presets(tool: StyledTool): readonly string[] {
  return tool === 'pen' ? TUNABLES.colors.penPresets : TUNABLES.colors.highlighterPresets;
}

/** A stored palette keeps the size of the presets; a broken entry is its preset. */
function validatedPalette(tool: StyledTool, stored: unknown): readonly string[] {
  const values: readonly unknown[] = Array.isArray(stored) ? stored : [];
  return presets(tool).map((preset, index) => {
    const value = values[index];
    return typeof value === 'string' && COLOR.test(value) ? value : preset;
  });
}

export function toolWidthRange(tool: StyledTool): ParamRange {
  return tool === 'pen' ? TUNABLES.annotation.penWidth : TUNABLES.annotation.highlighterWidth;
}

function defaultSetting(tool: StyledTool): ToolSetting {
  return tool === 'pen' ? TUNABLES.annotation.defaultPen : TUNABLES.annotation.defaultHighlighter;
}

function validatedSize(stored: unknown, range: ParamRange, fallback: number): number {
  return typeof stored === 'number' && Number.isFinite(stored) ? roundToRange(stored, range) : fallback;
}

function isStamp(symbol: unknown): symbol is string {
  return typeof symbol === 'string' && Object.hasOwn(STAMP_SHAPES, symbol);
}

/** The stored latest used stamps, each known one once, filled up with the start set. */
function validatedRecent(stored: unknown): readonly string[] {
  const values: readonly unknown[] = Array.isArray(stored) ? stored : [];
  return [...new Set([...values.filter(isStamp), ...TUNABLES.stamps.initial])].slice(0, TUNABLES.stamps.recentCount);
}

function isValidColor(palette: readonly string[], color: unknown): color is string {
  return typeof color === 'string' && palette.includes(color);
}

/** Invalid parts of a stored value fall back to the default; a V1 value holds a width index (ANN-024). */
function validated(tool: StyledTool, stored: unknown, palette: readonly string[]): ToolSetting {
  const fallback = defaultSetting(tool);
  const color = typeof stored === 'object' && stored !== null ? (stored as { color?: unknown }).color : undefined;
  return {
    // The default color may have been changed in the palette: then the first color takes its place.
    color: isValidColor(palette, color) ? color : isValidColor(palette, fallback.color) ? fallback.color : (palette[0] ?? fallback.color),
    widthPt: storedWidthPt(stored, TUNABLES.annotation.v1WidthsPt[tool], toolWidthRange(tool), fallback.widthPt),
  };
}

/** Palette, color and thickness of the pen and the highlighter and the mode of the refine tool, remembered across sessions. ANN-004, ANN-020, ANN-022, ANN-024, ORG-035 */
@Injectable({ providedIn: 'root' })
export class ToolSettingsStore {
  private readonly preferences = inject(PREFERENCES);
  private readonly penSignal = signal<ToolSetting>(defaultSetting('pen'));
  private readonly highlighterSignal = signal<ToolSetting>(defaultSetting('highlighter'));
  private readonly penPaletteSignal = signal<readonly string[]>(presets('pen'));
  private readonly highlighterPaletteSignal = signal<readonly string[]>(presets('highlighter'));
  private readonly textSizeSignal = signal<number>(TUNABLES.textNote.defaultSizePt);
  private readonly stampSignal = signal<string>(TUNABLES.stamps.initial[0]);
  private readonly stampSizeSignal = signal<number>(TUNABLES.stamps.defaultSizePt);
  private readonly recentStampsSignal = signal<readonly string[]>(validatedRecent(null));
  private readonly refineHintSignal = signal(false);
  private readonly widthChangeSignal = signal<{ readonly tool: StyledTool; readonly seq: number } | null>(null);
  private pending: Promise<void>;

  readonly pen = this.penSignal.asReadonly();
  readonly highlighter = this.highlighterSignal.asReadonly();
  /** ANN-039: the size of a new text, in points; its color is the pen's (ANN-021). */
  readonly textSize = this.textSizeSignal.asReadonly();
  /** ANN-036: the stamp the tool places and its button shows: the last used one, or the one picked since. */
  readonly stamp = this.stampSignal.asReadonly();
  /** ANN-033: the size of the next stamp, in points per em; its color is the pen's (ANN-021). */
  readonly stampSize = this.stampSizeSignal.asReadonly();
  /** ANN-047: the latest used stamps, the last used first. */
  readonly recentStamps = this.recentStampsSignal.asReadonly();
  /** ORG-035: true: a rectangle of the refine tool snaps to the content inside it (hint mode); else it is saved as drawn. */
  readonly refineHint = this.refineHintSignal.asReadonly();
  /** ANN-027: the last change of a thickness by the user; null before the first one. */
  readonly widthChange = this.widthChangeSignal.asReadonly();
  /** Resolves when the stored settings have been read (and queued changes are written). */
  get ready(): Promise<void> {
    return this.pending;
  }

  constructor() {
    this.pending = this.load();
  }

  setting(tool: StyledTool): ToolSetting {
    return tool === 'pen' ? this.penSignal() : this.highlighterSignal();
  }

  /** The colors the tool offers; reactive when read inside `computed()`. */
  palette(tool: StyledTool): readonly string[] {
    return tool === 'pen' ? this.penPaletteSignal() : this.highlighterPaletteSignal();
  }

  /** Reactive when read inside `computed()`. */
  style(tool: StyledTool): StrokeStyle {
    const { color, widthPt } = this.setting(tool);
    return {
      color,
      widthPt,
      opacity: tool === 'pen' ? 1 : TUNABLES.annotation.highlighterOpacity,
      multiply: tool === 'highlighter',
    };
  }

  /** Colors that are not in the palette of the tool are ignored. */
  setColor(tool: StyledTool, color: string): Promise<void> {
    if (!isValidColor(this.palette(tool), color)) {
      return this.pending;
    }
    return this.change(tool, { ...this.setting(tool), color });
  }

  /** ANN-020: changes one color of the palette; the tool then draws with it. */
  setPaletteColor(tool: StyledTool, index: number, color: string): Promise<void> {
    const palette = this.palette(tool);
    if (palette[index] === undefined || !COLOR.test(color)) {
      return this.pending;
    }
    const next = palette.map((old, i) => (i === index ? color : old));
    (tool === 'pen' ? this.penPaletteSignal : this.highlighterPaletteSignal).set(next);
    void this.enqueue(() => this.preferences.set(PALETTE_KEYS[tool], next));
    return this.change(tool, { ...this.setting(tool), color });
  }

  /** ANN-022, ANN-023: one step thinner (-1) or thicker (1); nothing happens at the limit. */
  stepWidth(tool: StyledTool, direction: 1 | -1): Promise<void> {
    const current = this.setting(tool);
    const widthPt = nextStep(current.widthPt, direction, toolWidthRange(tool));
    if (widthPt === current.widthPt) {
      return this.pending;
    }
    this.widthChangeSignal.update((last) => ({ tool, seq: (last?.seq ?? 0) + 1 }));
    return this.change(tool, { ...current, widthPt });
  }

  /** ANN-039: the size of the next text, kept within its limits. */
  setTextSize(value: number): Promise<void> {
    const size = roundToRange(value, TUNABLES.textNote.size);
    if (size === this.textSizeSignal()) {
      return this.pending;
    }
    this.textSizeSignal.set(size);
    return this.enqueue(() => this.preferences.set(KEYS.textSize, size));
  }

  /** Unknown symbols are ignored. */
  setStamp(symbol: string): Promise<void> {
    if (!isStamp(symbol)) {
      return this.pending;
    }
    this.stampSignal.set(symbol);
    return this.enqueue(() => this.preferences.set(KEYS.stamp, symbol));
  }

  /** ANN-033: the size of the next stamp, kept within its limits. */
  setStampSize(value: number): Promise<void> {
    const size = roundToRange(value, TUNABLES.stamps.size);
    if (size === this.stampSizeSignal()) {
      return this.pending;
    }
    this.stampSizeSignal.set(size);
    return this.enqueue(() => this.preferences.set(KEYS.stampSize, size));
  }

  /** ANN-047: a stamp was placed on a page. */
  stampUsed(symbol: string): Promise<void> {
    const recent = usedStamp(this.recentStampsSignal(), symbol, TUNABLES.stamps.recentCount);
    this.recentStampsSignal.set(recent);
    return this.enqueue(() => this.preferences.set(KEYS.recentStamps, recent));
  }

  setRefineHint(hint: boolean): Promise<void> {
    this.refineHintSignal.set(hint);
    return this.enqueue(() => this.preferences.set(KEYS.refineHint, hint));
  }

  /** UIX-023: palettes, colors, thicknesses, the text size, the stamps and the refine mode go back to their defaults and the stored values are removed; queued behind the first read. */
  reset(): Promise<void> {
    return this.enqueue(async () => {
      this.penPaletteSignal.set(presets('pen'));
      this.highlighterPaletteSignal.set(presets('highlighter'));
      await this.preferences.remove(PALETTE_KEYS.pen);
      await this.preferences.remove(PALETTE_KEYS.highlighter);
      this.penSignal.set(defaultSetting('pen'));
      this.highlighterSignal.set(defaultSetting('highlighter'));
      await this.preferences.remove(KEYS.pen);
      await this.preferences.remove(KEYS.highlighter);
      this.textSizeSignal.set(TUNABLES.textNote.defaultSizePt);
      await this.preferences.remove(KEYS.textSize);
      this.stampSignal.set(TUNABLES.stamps.initial[0]);
      this.stampSizeSignal.set(TUNABLES.stamps.defaultSizePt);
      this.recentStampsSignal.set(validatedRecent(null));
      await this.preferences.remove(KEYS.stamp);
      await this.preferences.remove(KEYS.stampSize);
      await this.preferences.remove(KEYS.recentStamps);
      this.refineHintSignal.set(false);
      await this.preferences.remove(KEYS.refineHint);
    });
  }

  private change(tool: StyledTool, next: ToolSetting): Promise<void> {
    (tool === 'pen' ? this.penSignal : this.highlighterSignal).set(next);
    return this.enqueue(() => this.preferences.set(KEYS[tool], next));
  }

  /** All keys are read together, so that little can be set before the stored values arrive and replace it. */
  private async load(): Promise<void> {
    const keys = [PALETTE_KEYS.pen, PALETTE_KEYS.highlighter, KEYS.pen, KEYS.highlighter, KEYS.textSize, KEYS.stampSize, KEYS.recentStamps, KEYS.stamp, KEYS.refineHint];
    const [penPalette, highlighterPalette, pen, highlighter, textSize, stampSize, recent, stamp, refineHint] = await Promise.all(
      keys.map((key) => this.preferences.get<unknown>(key)),
    );
    const { textNote, stamps } = TUNABLES;
    this.penPaletteSignal.set(validatedPalette('pen', penPalette));
    this.highlighterPaletteSignal.set(validatedPalette('highlighter', highlighterPalette));
    this.penSignal.set(validated('pen', pen, this.palette('pen')));
    this.highlighterSignal.set(validated('highlighter', highlighter, this.palette('highlighter')));
    this.textSizeSignal.set(validatedSize(textSize, textNote.size, textNote.defaultSizePt));
    this.stampSizeSignal.set(validatedSize(stampSize, stamps.size, stamps.defaultSizePt));
    this.recentStampsSignal.set(validatedRecent(recent));
    this.stampSignal.set(isStamp(stamp) ? stamp : (this.recentStampsSignal()[0] ?? stamps.initial[0]));
    this.refineHintSignal.set(refineHint === true);
  }

  private enqueue(change: () => Promise<void>): Promise<void> {
    this.pending = this.pending.then(change, change);
    return this.pending;
  }
}
