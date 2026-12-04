import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { PREFERENCES } from '../ports/preferences';
import { memoryPreferences } from './testing/fake-ports';
import { ToolSettingsStore } from './tool-settings.store';

async function setup(initial: Record<string, unknown> = {}) {
  const preferences = memoryPreferences(initial);
  TestBed.configureTestingModule({ providers: [{ provide: PREFERENCES, useValue: preferences }] });
  const store = TestBed.inject(ToolSettingsStore);
  await store.ready;
  return { store, preferences };
}

describe('ToolSettingsStore', () => {
  it('ANN-003 starts with the tunable defaults', async () => {
    const { store } = await setup();
    expect(store.pen()).toEqual(TUNABLES.annotation.defaultPen);
    expect(store.highlighter()).toEqual(TUNABLES.annotation.defaultHighlighter);
  });

  it('ANN-004 offers 6 colors per tool', () => {
    expect(TUNABLES.colors.penPresets).toHaveLength(6);
    expect(TUNABLES.colors.highlighterPresets).toHaveLength(6);
  });

  it('ANN-022 one step changes the thickness of one tool, applies at once and is persisted', async () => {
    const { store, preferences } = await setup();
    const color = TUNABLES.colors.penPresets[1] as string;
    await store.setColor('pen', color);
    const thicker = TUNABLES.annotation.defaultPen.widthPt + TUNABLES.annotation.penWidth.step;
    const pending = store.stepWidth('pen', 1);
    expect(store.pen().widthPt).toBe(thicker);
    await pending;
    await store.stepWidth('highlighter', -1);
    expect(preferences.data.get('tool.pen')).toEqual({ color, widthPt: thicker });
    expect(preferences.data.get('tool.highlighter')).toEqual({
      color: TUNABLES.annotation.defaultHighlighter.color,
      widthPt: TUNABLES.annotation.defaultHighlighter.widthPt - TUNABLES.annotation.highlighterWidth.step,
    });
  });

  it('ANN-023 the thickness stops at the minimum and the maximum, and a refused step changes nothing', async () => {
    const { store } = await setup();
    const { min, max } = TUNABLES.annotation.penWidth;
    for (let i = 0; i < 20; i++) {
      await store.stepWidth('pen', 1);
    }
    expect(store.pen().widthPt).toBe(max);
    const change = store.widthChange();
    await store.stepWidth('pen', 1);
    expect(store.widthChange()).toBe(change);
    for (let i = 0; i < 20; i++) {
      await store.stepWidth('pen', -1);
    }
    expect(store.pen().widthPt).toBe(min);
  });

  it('ANN-027 every step by the user is announced; a reset is not', async () => {
    const { store } = await setup();
    expect(store.widthChange()).toBeNull();
    await store.stepWidth('pen', 1);
    await store.stepWidth('highlighter', 1);
    expect(store.widthChange()).toEqual({ tool: 'highlighter', seq: 2 });
    await store.reset();
    expect(store.widthChange()).toEqual({ tool: 'highlighter', seq: 2 });
  });

  it('ANN-024 stored settings are restored by a new store', async () => {
    const color = TUNABLES.colors.highlighterPresets[2] as string;
    const { store } = await setup({ 'tool.highlighter': { color, widthPt: 22 } });
    expect(store.highlighter()).toEqual({ color, widthPt: 22 });
  });

  it('ANN-024 a stored V1 width index becomes its thickness and is written in the new form only on a change', async () => {
    const color = TUNABLES.colors.penPresets[1] as string;
    const { store, preferences } = await setup({ 'tool.pen': { color, widthIndex: 2 }, 'tool.highlighter': { color: 'x', widthIndex: 0 } });
    expect(store.pen()).toEqual({ color, widthPt: TUNABLES.annotation.v1WidthsPt.pen[2] });
    expect(store.highlighter().widthPt).toBe(TUNABLES.annotation.v1WidthsPt.highlighter[0]);
    expect(preferences.data.get('tool.pen')).toEqual({ color, widthIndex: 2 });
    await store.stepWidth('pen', 1);
    expect(preferences.data.get('tool.pen')).toEqual({ color, widthPt: TUNABLES.annotation.v1WidthsPt.pen[2] + TUNABLES.annotation.penWidth.step });
  });

  it('ANN-024 invalid stored values fall back to the default per field', async () => {
    const { store } = await setup({
      'tool.pen': { color: '#123456', widthPt: 2 },
      'tool.highlighter': { color: TUNABLES.colors.highlighterPresets[1], widthIndex: 3 },
    });
    expect(store.pen()).toEqual({ color: TUNABLES.annotation.defaultPen.color, widthPt: 2 });
    expect(store.highlighter()).toEqual({ color: TUNABLES.colors.highlighterPresets[1], widthPt: TUNABLES.annotation.defaultHighlighter.widthPt });
  });

  it('ANN-024 garbage stored values (wrong types) fall back to the defaults', async () => {
    const { store } = await setup({ 'tool.pen': 'red', 'tool.highlighter': { color: 7, widthPt: '8' } });
    expect(store.pen()).toEqual(TUNABLES.annotation.defaultPen);
    expect(store.highlighter()).toEqual(TUNABLES.annotation.defaultHighlighter);
  });

  it('ANN-004 refuses colors that are no preset', async () => {
    const { store, preferences } = await setup();
    await store.setColor('pen', '#123456');
    expect(store.pen()).toEqual(TUNABLES.annotation.defaultPen);
    expect(preferences.data.has('tool.pen')).toBe(false);
  });

  it('ANN-004 the pen is opaque and the highlighter uses the configured opacity with multiply', async () => {
    const { store } = await setup();
    expect(store.style('pen')).toEqual({
      color: TUNABLES.annotation.defaultPen.color,
      widthPt: TUNABLES.annotation.defaultPen.widthPt,
      opacity: 1,
      multiply: false,
    });
    expect(store.style('highlighter')).toEqual({
      color: TUNABLES.annotation.defaultHighlighter.color,
      widthPt: TUNABLES.annotation.defaultHighlighter.widthPt,
      opacity: TUNABLES.annotation.highlighterOpacity,
      multiply: true,
    });
  });

  const NEW = '#123456';

  it('ANN-020 changing a palette color changes only that entry, draws with it and is persisted', async () => {
    const { store, preferences } = await setup();
    await store.setPaletteColor('pen', 2, NEW);
    const palette = TUNABLES.colors.penPresets.map((c, i) => (i === 2 ? NEW : c));
    expect(store.palette('pen')).toEqual(palette);
    expect(store.palette('highlighter')).toEqual(TUNABLES.colors.highlighterPresets);
    expect(store.pen().color).toBe(NEW);
    expect(preferences.data.get('tool.penPalette')).toEqual(palette);
    await store.setColor('pen', TUNABLES.colors.penPresets[0] as string);
    expect(store.pen().color).toBe(TUNABLES.colors.penPresets[0]);
  });

  it('ANN-020 an unknown entry or no color changes nothing', async () => {
    const { store, preferences } = await setup();
    await store.setPaletteColor('pen', TUNABLES.colors.penPresets.length, NEW);
    await store.setPaletteColor('pen', 0, 'red');
    expect(store.palette('pen')).toEqual(TUNABLES.colors.penPresets);
    expect(preferences.data.size).toBe(0);
  });

  it('ANN-020 a stored palette and a color of it are restored; a broken entry is its preset', async () => {
    const { store } = await setup({
      'tool.highlighterPalette': [NEW, 7, 'blue'],
      'tool.highlighter': { color: NEW, widthPt: 14 },
    });
    expect(store.palette('highlighter')).toEqual([NEW, ...TUNABLES.colors.highlighterPresets.slice(1)]);
    expect(store.highlighter().color).toBe(NEW);
  });

  it('ANN-020 without a stored color the first entry stands in for a default that was changed', async () => {
    const { store } = await setup({ 'tool.penPalette': [NEW] }); // the first preset is the default color
    expect(store.pen().color).toBe(NEW);
  });

  it('UIX-023 reset restores the palettes and removes them', async () => {
    const { store, preferences } = await setup();
    await store.setPaletteColor('pen', 0, NEW);
    await store.setPaletteColor('highlighter', 0, NEW);
    await store.reset();
    expect(store.palette('pen')).toEqual(TUNABLES.colors.penPresets);
    expect(store.palette('highlighter')).toEqual(TUNABLES.colors.highlighterPresets);
    expect(preferences.data.size).toBe(0);
  });

  it('ANN-028 the highlighter is darker than in V1 and the pen stays opaque', async () => {
    const { store } = await setup();
    expect(TUNABLES.annotation.highlighterOpacity).toBeGreaterThan(0.35);
    expect(TUNABLES.annotation.highlighterOpacity).toBeLessThan(1);
    expect(store.style('highlighter').opacity).toBe(TUNABLES.annotation.highlighterOpacity);
    expect(store.style('pen').opacity).toBe(1);
  });

  it('UIX-023 reset restores the default colors and thicknesses and removes the stored values', async () => {
    const { store, preferences } = await setup();
    await store.setColor('pen', TUNABLES.colors.penPresets[1] as string);
    await store.stepWidth('highlighter', -1);
    await store.reset();
    expect(store.pen()).toEqual(TUNABLES.annotation.defaultPen);
    expect(store.highlighter()).toEqual(TUNABLES.annotation.defaultHighlighter);
    expect(preferences.data.size).toBe(0);
  });

  it('UIX-023 a reset requested while the stored settings are still being read wins', async () => {
    const preferences = memoryPreferences({ 'tool.pen': { color: TUNABLES.colors.penPresets[1], widthPt: 3 } });
    TestBed.configureTestingModule({ providers: [{ provide: PREFERENCES, useValue: preferences }] });
    const store = TestBed.inject(ToolSettingsStore);
    await store.reset();
    expect(store.pen()).toEqual(TUNABLES.annotation.defaultPen);
    expect(preferences.data.size).toBe(0);
  });

  it('ANN-039 the text size starts at its default, stays within its limits, is persisted and reset', async () => {
    const { store, preferences } = await setup();
    const { size, defaultSizePt } = TUNABLES.textNote;
    expect(store.textSize()).toBe(defaultSizePt);
    await store.setTextSize(size.max + size.step);
    expect(store.textSize()).toBe(size.max);
    await store.setTextSize(0);
    expect(store.textSize()).toBe(size.min);
    expect(preferences.data.get('tool.textSize')).toBe(size.min);
    await store.reset();
    expect(store.textSize()).toBe(defaultSizePt);
    expect(preferences.data.has('tool.textSize')).toBe(false);
  });

  it('ANN-039 a stored text size is read within its limits', async () => {
    const { store } = await setup({ 'tool.textSize': 1000 });
    expect(store.textSize()).toBe(TUNABLES.textNote.size.max);
  });

  it('ANN-035 ANN-047 the stamps start from the tunables; the selected one and the used ones are remembered and reset', async () => {
    const { store, preferences } = await setup();
    const { initial, defaultSizePt } = TUNABLES.stamps;
    expect(store.stamp()).toBe(initial[0]);
    expect(store.recentStamps()).toEqual(initial);
    await store.setStamp('coda');
    await store.stampUsed('coda');
    await store.setStampSize(defaultSizePt + 2);
    expect(preferences.data.get('tool.stamp')).toBe('coda');
    expect(preferences.data.get('tool.recentStamps')).toEqual(['coda', ...initial.slice(0, -1)]);
    expect(preferences.data.get('tool.stampSize')).toBe(defaultSizePt + 2);
    await store.setStamp('nothing');
    expect(store.stamp()).toBe('coda');
    await store.reset();
    expect([store.stamp(), store.recentStamps(), store.stampSize()]).toEqual([initial[0], initial, defaultSizePt]);
    expect(preferences.data.has('tool.recentStamps')).toBe(false);
  });

  it('ANN-047 stored stamps that are unknown or doubled are dropped and the places filled from the start set', async () => {
    const { store } = await setup({ 'tool.recentStamps': ['coda', 'nothing', 'coda', 7], 'tool.stamp': 'nothing', 'tool.stampSize': 1000 });
    expect(store.recentStamps()).toEqual(['coda', ...TUNABLES.stamps.initial.slice(0, -1)]);
    expect(store.stamp()).toBe('coda');
    expect(store.stampSize()).toBe(TUNABLES.stamps.size.max);
  });
});
