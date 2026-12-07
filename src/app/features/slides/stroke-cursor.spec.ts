import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { attachSlide } from '../../../testing/draw-surface';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { CursorInput } from '../../input/cursor-input';
import { CLOCK } from '../../state/clock';
import { SlideNavStore } from '../../state/slide-nav.store';
import { FakeClock } from '../../state/testing/fake-clock';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { StrokeCursor } from './stroke-cursor';
import { StrokePreview } from './stroke-preview';

const SCALE = 4;

/** The slide view's geometry without a document: display scale and zoom as given. */
async function setup() {
  const clock = new FakeClock();
  TestBed.configureTestingModule({ providers: [...provideTestPorts(), { provide: CLOCK, useValue: clock }] });
  const nav = TestBed.inject(SlideNavStore);
  const view = signal({ zoom: 1, panX: 0, panY: 0 });
  Object.defineProperty(nav, 'displayScale', { value: signal(SCALE) });
  Object.defineProperty(nav, 'view', { value: view });
  attachSlide({ composition: () => null });
  const ui = TestBed.inject(UiStore);
  ui.setMode('annotation'); // the app opens in organization mode
  ui.hasDocument.set(true);
  ui.setTool('highlighter');
  const settings = TestBed.inject(ToolSettingsStore);
  await settings.ready;
  return { clock, view, ui, settings, width: TUNABLES.annotation.defaultHighlighter.widthPt };
}

describe('StrokeCursor', () => {
  it('ANN-046 a circle of the stroke size at the current zoom in the tool color follows the pointer', async () => {
    const { view, ui, width } = await setup();
    const fixture = TestBed.createComponent(StrokeCursor);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const cursor = TestBed.inject(CursorInput);
    expect(element.style.display).toBe('none');
    cursor.at({ x: 30, y: 40 });
    expect(element.style.display).toBe('block');
    expect(element.style.transform).toBe('translate(30px, 40px) translate(-50%, -50%)');
    expect(element.style.width).toBe(`${width * SCALE}px`);
    expect(element.style.height).toBe(`${width * SCALE}px`);
    view.set({ zoom: 2, panX: 0, panY: 0 });
    await fixture.whenStable();
    expect(element.style.width).toBe(`${width * SCALE * 2}px`);
    cursor.at(null);
    expect(element.style.display).toBe('none');
    cursor.at({ x: 30, y: 40 });
    ui.setTool('eraser');
    await fixture.whenStable();
    expect(element.style.display).toBe('none');
  });
});

describe('StrokeCursor of the pen', () => {
  it('ANN-046 a pencil on a dot of the stroke size in the tool color, also for a very thin stroke', async () => {
    const { view, ui, settings } = await setup();
    const fixture = TestBed.createComponent(StrokeCursor);
    const element = fixture.nativeElement as HTMLElement;
    const widthPt = TUNABLES.annotation.defaultPen.widthPt;
    ui.setTool('pen');
    await fixture.whenStable();
    TestBed.inject(CursorInput).at({ x: 30, y: 40 });
    expect(element.classList.contains('pencil')).toBe(true);
    expect(element.querySelector('mat-icon')?.getAttribute('data-mat-icon-name')).toBe('penCursor');
    expect(element.style.display).toBe('block');
    expect(element.style.width).toBe(`${widthPt * SCALE}px`);
    expect(element.style.color).not.toBe('');
    view.set({ zoom: 0.25, panX: 0, panY: 0 });
    await settings.stepWidth('pen', -1);
    await fixture.whenStable();
    expect(element.style.display).toBe('block');
    expect(element.style.width).toBe(`${TUNABLES.annotation.penWidth.min}px`);
    ui.setTool('highlighter');
    await fixture.whenStable();
    expect(element.classList.contains('pencil')).toBe(false);
  });
});

describe('StrokePreview', () => {
  it('ANN-027 shows the new stroke after each change of thickness for previewMs, and no change made before it existed', async () => {
    const { clock, settings, width } = await setup();
    await settings.stepWidth('highlighter', 1);
    const fixture = TestBed.createComponent(StrokePreview);
    await fixture.whenStable();
    const dot = (): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector('.dot');
    expect(dot()).toBeNull();
    const step = TUNABLES.annotation.highlighterWidth.step;
    await settings.stepWidth('highlighter', 1);
    await fixture.whenStable();
    expect(dot()?.style.width).toBe(`${(width + 2 * step) * SCALE}px`);
    expect(dot()?.style.opacity).toBe(String(TUNABLES.annotation.highlighterOpacity));
    clock.advance(TUNABLES.annotation.previewMs - 1);
    await settings.stepWidth('highlighter', -1);
    await fixture.whenStable();
    clock.advance(TUNABLES.annotation.previewMs - 1);
    await fixture.whenStable();
    expect(dot()?.style.width).toBe(`${(width + step) * SCALE}px`); // the further change started the time again
    clock.advance(1);
    await fixture.whenStable();
    expect(dot()).toBeNull();
  });

  it('ANN-036 shows the selected stamp itself, as large as it will be placed, in its color', async () => {
    const { ui, settings } = await setup();
    ui.setTool('stamp');
    const fixture = TestBed.createComponent(StrokeCursor);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(CursorInput).at({ x: 30, y: 40 });
    expect(element.style.display).toBe('flex');
    expect(element.classList).toContain('stamp');
    expect(element.style.width).toBe('');
    expect(element.querySelector('app-stamp-glyph')?.getAttribute('data-symbol')).toBe(settings.stamp());
    expect(TestBed.inject(CursorInput).stroke()?.shape).toEqual({ kind: 'stamp', symbol: settings.stamp(), emPx: settings.stampSize() * SCALE });
    ui.setTool('text');
    await fixture.whenStable();
    expect(element.style.display).toBe('none');
  });
});
