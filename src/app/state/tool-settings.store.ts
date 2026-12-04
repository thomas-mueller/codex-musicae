import { computed, inject, Injectable, signal } from '@angular/core';
import type { Signal } from '@angular/core';

import { STAMP_SHAPES } from '../../config/stamp-shapes';
import { TUNABLES } from '../../config/tunables';
import { nextStep, roundToRange, storedWidthPt, usedStamp } from '../core';
import type { ParamRange } from '../core';
import { PREFERENCES } from '../ports/preferences';
import type { Tool } from './ui.store';

/** The tools that draw strokes. */
export type StyledTool = Exclude<Tool, 'eraser' | 'text' | 'stamp' | 'mover'>;

/** The tools whose color is the pen's while the colors are coupled (ANN-056). */
export type NoteColorTool = 'text' | 'stamp';
/** What one stamp tool remembers (ANN-055). */
interface StampSlot {
  readonly stamp: string;
  readonly size: number;
  readonly recent: readonly string[];
}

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

const KEYS = { pen: 'tool.pen', highlighter: 'tool.highlighter', textSize: 'tool.textSize', textColor: 'tool.textColor', stampColor: 'tool.stampColor', refineHint: 'tool.refineHint' } as const;
const PALETTE_KEYS = { pen: 'tool.penPalette', highlighter: 'tool.highlighterPalette' } as const;
const COLOR = /^#[0-9A-F]{6}$/i;
const STAMP_SLOTS = Array.from({ length: TUNABLES.stamps.tools.max }, (_, slot) => slot);

/** The keys of a stamp tool; the first keeps the keys there were before there could be several. */
function slotKeys(slot: number): Readonly<Record<keyof StampSlot, string>> {
  const suffix = slot === 0 ? '' : `.${slot + 1}`;
  return { stamp: `tool.stamp${suffix}`, size: `tool.stampSize${suffix}`, recent: `tool.recentStamps${suffix}` };
}

/** The stamp a tool starts with: each its own of the start set, so that the buttons differ. */
function startStamp(slot: number): string {
  return TUNABLES.stamps.initial[slot % TUNABLES.stamps.initial.length] as string;
}

function defaultSlot(slot: number): StampSlot {
  return { stamp: startStamp(slot), size: TUNABLES.stamps.defaultSizePt, recent: validatedRecent(null) };
}

/** Stored values of one stamp tool; without a selected stamp the last used one, else its start stamp. */
function validatedSlot(slot: number, stamp: unknown, size: unknown, recent: unknown): StampSlot {
  const { size: range, defaultSizePt } = TUNABLES.stamps;
  const used = validatedRecent(recent);
  return {
    stamp: isStamp(stamp) ? stamp : Array.isArray(recent) ? (used[0] as string) : startStamp(slot),
    size: validatedSize(size, range, defaultSizePt),
    recent: used,
  };
}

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
  private readonly slotsSignal = signal<readonly StampSlot[]>(STAMP_SLOTS.map(defaultSlot));
  private readonly chosenSlot = signal(0);
  /** Own colors of text and stamps; null: not chosen since the colors were last coupled, so the pen's. */
  private readonly noteColors = signal<Readonly<Record<NoteColorTool, string | null>>>({ text: null, stamp: null });
  private coupled: Signal<boolean> = signal(true);
  private stampTools: Signal<number> = signal(TUNABLES.stamps.tools.defaultCount);
  private readonly refineHintSignal = signal(false);
  private readonly widthChangeSignal = signal<{ readonly tool: StyledTool; readonly seq: number } | null>(null);
  private pending: Promise<void>;

  readonly pen = this.penSignal.asReadonly();
  readonly highlighter = this.highlighterSignal.asReadonly();
  /** ANN-039: the size of a new text, in points. */
  readonly textSize = this.textSizeSignal.asReadonly();
  /** ANN-055: the stamp tool in use: one of those the setting offers. */
  readonly stampSlot = computed(() => (this.chosenSlot() < this.stampTools() ? this.chosenSlot() : 0));
  private readonly current = computed(() => this.slotsSignal()[this.stampSlot()] as StampSlot);
  /** ANN-036: the stamp that tool places and its button shows: the last used one, or the one picked since. */
  readonly stamp = computed(() => this.current().stamp);
  /** ANN-033: the size of its next stamp, in points per em. */
  readonly stampSize = computed(() => this.current().size);
  /** ANN-047: its latest used stamps, the last used first. */
  readonly recentStamps = computed(() => this.current().recent);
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

  /** The settings that say how the tools are set up (ANN-055, ANN-056); their owner registers them. */
  follow(settings: { readonly sameColor: Signal<boolean>; readonly stampTools: Signal<number> }): void {
    this.coupled = settings.sameColor;
    this.stampTools = settings.stampTools;
  }

  /** ANN-055 */
  selectStampSlot(slot: number): void {
    this.chosenSlot.set(slot);
  }

  /** The stamp the tool of a slot shows. */
  stampOf(slot: number): string {
    return (this.slotsSignal()[slot] ?? defaultSlot(slot)).stamp;
  }

  /** ANN-056: the color of a tool; with coupled colors text and stamps have the pen's. Reactive inside `computed()`. */
  colorOf(tool: StyledTool | NoteColorTool): string {
    if (tool !== 'text' && tool !== 'stamp') {
      return this.setting(tool).color;
    }
    return (this.coupled() ? null : this.noteColors()[tool]) ?? this.penSignal().color;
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

  /** Colors that are not in the palette of the tool are ignored; text and stamps use the pen's palette. */
  setColor(tool: StyledTool | NoteColorTool, color: string): Promise<void> {
    const strokes = tool === 'highlighter' ? tool : 'pen';
    if (!isValidColor(this.palette(strokes), color)) {
      return this.pending;
    }
    if (tool === 'highlighter') {
      return this.change(tool, { ...this.highlighterSignal(), color });
    }
    if (this.coupled()) {
      // one color for all three: what text and stamps had of their own is gone
      this.storeNoteColors({ text: null, stamp: null });
      return this.change('pen', { ...this.penSignal(), color });
    }
    if (tool === 'pen') {
      // text and stamps keep what they had, so far the pen's
      const { text, stamp } = this.noteColors();
      this.storeNoteColors({ text: text ?? this.penSignal().color, stamp: stamp ?? this.penSignal().color });
      return this.change('pen', { ...this.penSignal(), color });
    }
    this.storeNoteColors({ ...this.noteColors(), [tool]: color });
    return this.pending;
  }

  /** ANN-020, ANN-056: changes one color of the palette; the tool then draws with it, as does every tool that used the old one. */
  setPaletteColor(tool: StyledTool | NoteColorTool, index: number, color: string): Promise<void> {
    const strokes = tool === 'highlighter' ? tool : 'pen';
    const palette = this.palette(strokes);
    const old = palette[index];
    if (old === undefined || !COLOR.test(color)) {
      return this.pending;
    }
    const next = palette.map((one, i) => (i === index ? color : one));
    (strokes === 'pen' ? this.penPaletteSignal : this.highlighterPaletteSignal).set(next);
    void this.enqueue(() => this.preferences.set(PALETTE_KEYS[strokes], next));
    if (strokes === 'pen') {
      const { text, stamp } = this.noteColors();
      this.storeNoteColors({ text: text === old ? color : text, stamp: stamp === old ? color : stamp });
      if (this.penSignal().color === old) {
        void this.change('pen', { ...this.penSignal(), color });
      }
    }
    return this.setColor(tool, color);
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
    return isStamp(symbol) ? this.changeSlot('stamp', symbol) : this.pending;
  }

  /** ANN-033: the size of the next stamp, kept within its limits. */
  setStampSize(value: number): Promise<void> {
    const size = roundToRange(value, TUNABLES.stamps.size);
    return size === this.stampSize() ? this.pending : this.changeSlot('size', size);
  }

  /** ANN-047: a stamp was placed on a page. */
  stampUsed(symbol: string): Promise<void> {
    return this.changeSlot('recent', usedStamp(this.recentStamps(), symbol, TUNABLES.stamps.recentCount));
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
      this.slotsSignal.set(STAMP_SLOTS.map(defaultSlot));
      this.chosenSlot.set(0);
      for (const key of STAMP_SLOTS.flatMap((slot) => Object.values(slotKeys(slot)))) {
        await this.preferences.remove(key);
      }
      this.noteColors.set({ text: null, stamp: null });
      await this.preferences.remove(KEYS.textColor);
      await this.preferences.remove(KEYS.stampColor);
      this.refineHintSignal.set(false);
      await this.preferences.remove(KEYS.refineHint);
    });
  }

  private changeSlot<K extends keyof StampSlot>(field: K, value: StampSlot[K]): Promise<void> {
    const slot = this.stampSlot();
    this.slotsSignal.update((slots) => slots.map((one, i) => (i === slot ? { ...one, [field]: value } : one)));
    return this.enqueue(() => this.preferences.set(slotKeys(slot)[field], value));
  }

  private storeNoteColors(next: Readonly<Record<NoteColorTool, string | null>>): void {
    const before = this.noteColors();
    this.noteColors.set(next);
    for (const tool of ['text', 'stamp'] as const) {
      const color = next[tool];
      if (color !== before[tool]) {
        const key = tool === 'text' ? KEYS.textColor : KEYS.stampColor;
        void this.enqueue(() => (color === null ? this.preferences.remove(key) : this.preferences.set(key, color)));
      }
    }
  }

  private change(tool: StyledTool, next: ToolSetting): Promise<void> {
    (tool === 'pen' ? this.penSignal : this.highlighterSignal).set(next);
    return this.enqueue(() => this.preferences.set(KEYS[tool], next));
  }

  /** All keys are read together, so that little can be set before the stored values arrive and replace it. */
  private async load(): Promise<void> {
    const keys = [PALETTE_KEYS.pen, PALETTE_KEYS.highlighter, KEYS.pen, KEYS.highlighter, KEYS.textSize, KEYS.textColor, KEYS.stampColor, KEYS.refineHint];
    const slots = STAMP_SLOTS.map((slot) => slotKeys(slot));
    const [[penPalette, highlighterPalette, pen, highlighter, textSize, textColor, stampColor, refineHint], stored] = await Promise.all([
      Promise.all(keys.map((key) => this.preferences.get<unknown>(key))),
      Promise.all(slots.map((slot) => Promise.all([slot.stamp, slot.size, slot.recent].map((key) => this.preferences.get<unknown>(key))))),
    ]);
    const { textNote } = TUNABLES;
    const color = (value: unknown): string | null => (typeof value === 'string' && COLOR.test(value) ? value : null);
    this.penPaletteSignal.set(validatedPalette('pen', penPalette));
    this.highlighterPaletteSignal.set(validatedPalette('highlighter', highlighterPalette));
    this.penSignal.set(validated('pen', pen, this.palette('pen')));
    this.highlighterSignal.set(validated('highlighter', highlighter, this.palette('highlighter')));
    this.textSizeSignal.set(validatedSize(textSize, textNote.size, textNote.defaultSizePt));
    this.noteColors.set({ text: color(textColor), stamp: color(stampColor) });
    this.slotsSignal.set(stored.map(([stamp, size, recent], slot) => validatedSlot(slot, stamp, size, recent)));
    this.refineHintSignal.set(refineHint === true);
  }

  private enqueue(change: () => Promise<void>): Promise<void> {
    this.pending = this.pending.then(change, change);
    return this.pending;
  }
}
