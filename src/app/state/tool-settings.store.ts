import { inject, Injectable, signal } from '@angular/core';

import { TUNABLES } from '../../config/tunables';
import { nextStep, storedWidthPt } from '../core';
import type { ParamRange } from '../core';
import { PREFERENCES } from '../ports/preferences';
import type { Tool } from './ui.store';

export type StyledTool = Exclude<Tool, 'eraser'>;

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

const KEYS = { pen: 'tool.pen', highlighter: 'tool.highlighter', refineHint: 'tool.refineHint' } as const;

export function toolPresets(tool: StyledTool): readonly string[] {
  return tool === 'pen' ? TUNABLES.colors.penPresets : TUNABLES.colors.highlighterPresets;
}

export function toolWidthRange(tool: StyledTool): ParamRange {
  return tool === 'pen' ? TUNABLES.annotation.penWidth : TUNABLES.annotation.highlighterWidth;
}

function defaultSetting(tool: StyledTool): ToolSetting {
  return tool === 'pen' ? TUNABLES.annotation.defaultPen : TUNABLES.annotation.defaultHighlighter;
}

function isValidColor(tool: StyledTool, color: unknown): color is string {
  return typeof color === 'string' && toolPresets(tool).includes(color);
}

/** Invalid parts of a stored value fall back to the default; a V1 value holds a width index (ANN-024). */
function validated(tool: StyledTool, stored: unknown): ToolSetting {
  const fallback = defaultSetting(tool);
  const color = typeof stored === 'object' && stored !== null ? (stored as { color?: unknown }).color : undefined;
  return {
    color: isValidColor(tool, color) ? color : fallback.color,
    widthPt: storedWidthPt(stored, TUNABLES.annotation.v1WidthsPt[tool], toolWidthRange(tool), fallback.widthPt),
  };
}

/** Color and thickness of the pen and the highlighter and the mode of the refine tool, remembered across sessions. ANN-004, ANN-022, ANN-024, ORG-035 */
@Injectable({ providedIn: 'root' })
export class ToolSettingsStore {
  private readonly preferences = inject(PREFERENCES);
  private readonly penSignal = signal<ToolSetting>(defaultSetting('pen'));
  private readonly highlighterSignal = signal<ToolSetting>(defaultSetting('highlighter'));
  private readonly refineHintSignal = signal(false);
  private readonly widthChangeSignal = signal<{ readonly tool: StyledTool; readonly seq: number } | null>(null);
  private pending: Promise<void>;

  readonly pen = this.penSignal.asReadonly();
  readonly highlighter = this.highlighterSignal.asReadonly();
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

  /** Colors that are not a preset of the tool are ignored. */
  setColor(tool: StyledTool, color: string): Promise<void> {
    if (!isValidColor(tool, color)) {
      return this.pending;
    }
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

  setRefineHint(hint: boolean): Promise<void> {
    this.refineHintSignal.set(hint);
    return this.enqueue(() => this.preferences.set(KEYS.refineHint, hint));
  }

  /** UIX-023: colors, thicknesses and the refine mode go back to their defaults and the stored values are removed; queued behind the first read. */
  reset(): Promise<void> {
    return this.enqueue(async () => {
      this.penSignal.set(defaultSetting('pen'));
      this.highlighterSignal.set(defaultSetting('highlighter'));
      await this.preferences.remove(KEYS.pen);
      await this.preferences.remove(KEYS.highlighter);
      this.refineHintSignal.set(false);
      await this.preferences.remove(KEYS.refineHint);
    });
  }

  private change(tool: StyledTool, next: ToolSetting): Promise<void> {
    (tool === 'pen' ? this.penSignal : this.highlighterSignal).set(next);
    return this.enqueue(() => this.preferences.set(KEYS[tool], next));
  }

  private async load(): Promise<void> {
    this.penSignal.set(validated('pen', await this.preferences.get<unknown>(KEYS.pen)));
    this.highlighterSignal.set(validated('highlighter', await this.preferences.get<unknown>(KEYS.highlighter)));
    this.refineHintSignal.set((await this.preferences.get<unknown>(KEYS.refineHint)) === true);
  }

  private enqueue(change: () => Promise<void>): Promise<void> {
    this.pending = this.pending.then(change, change);
    return this.pending;
  }
}
