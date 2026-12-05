import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../../config/tunables';
import { overlayRoot } from '../../../testing/overlay-root';
import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { TOOL_ENTRIES } from './tool-area';
import { POPUP_TOOL_SETTINGS, ToolButton } from './tool-button';

const entryOf = (tool: 'pen' | 'highlighter' | 'eraser') => TOOL_ENTRIES.find((e) => e.tool === tool)!;

describe('ToolButton', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] }));
  afterEach(() => vi.useRealTimers());

  async function setup(tool: 'pen' | 'highlighter' | 'eraser', panel = false) {
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    const fixture = TestBed.createComponent(ToolButton);
    fixture.componentRef.setInput('entry', entryOf(tool));
    fixture.componentRef.setInput('panel', panel);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const main = () => root.querySelector('button') as HTMLButtonElement;
    const settle = () => fixture.whenStable();
    /** The toggle around the button: it carries the pressed look and its colors. */
    const face = () => root.querySelector('mat-button-toggle') as HTMLElement;
    return { ui, fixture, root, main, face, settle };
  }

  /** Fake timers only while holding: the zoneless stability check needs real ones. */
  async function longPress(button: HTMLElement, settle: () => Promise<unknown>) {
    vi.useFakeTimers();
    button.dispatchEvent(new PointerEvent('pointerdown', { clientX: 5, clientY: 5, bubbles: true }));
    vi.advanceTimersByTime(TUNABLES.layout.longPressMs);
    vi.useRealTimers();
    button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    button.click(); // the browser's click after the release
    await settle();
  }

  it('ANN-001 the active tool has the toggled look; ANN-002 tapping toggles it', async () => {
    const { ui, main, settle } = await setup('pen');
    main().click();
    await settle();
    expect(ui.tool()).toBe('pen');
    expect(main().getAttribute('aria-pressed')).toBe('true');
    main().click();
    await settle();
    expect(ui.tool()).toBeNull();
    expect(main().getAttribute('aria-pressed')).toBe('false');
  });

  it('ANN-001 the active pen or highlighter is filled with its stroke color and follows a color change; the icon reads on it', async () => {
    const { ui, face, settle } = await setup('highlighter');
    const settings = TestBed.inject(ToolSettingsStore);
    ui.setTool('highlighter');
    await settle();
    const yellow = settings.setting('highlighter').color;
    expect(face().style.getPropertyValue('--cm-toggled-bg')).toBe(yellow);
    expect(face().style.getPropertyValue('--cm-toggled-fg')).toBe(TUNABLES.colors.iconDefault); // dark icon on yellow
    const dark = TUNABLES.colors.highlighterPresets.find((c) => c === '#BA68C8') ?? TUNABLES.colors.highlighterPresets[5]!;
    await settings.setColor('highlighter', dark);
    await settle();
    expect(face().style.getPropertyValue('--cm-toggled-bg')).toBe(dark);
  });

  it('ANN-001 a dark stroke color gets the light icon; the eraser keeps the accent look', async () => {
    const { ui, face, settle } = await setup('pen');
    const settings = TestBed.inject(ToolSettingsStore);
    await settings.setColor('pen', TUNABLES.colors.penPresets[TUNABLES.colors.penPresets.length - 1]!);
    ui.setTool('pen');
    await settle();
    expect(face().style.getPropertyValue('--cm-toggled-fg')).toBe(TUNABLES.colors.onAccent);
    const eraser = await setup('eraser');
    expect(eraser.face().style.getPropertyValue('--cm-toggled-bg')).toBe('');
  });

  it('ANN-002 the active pen has no extra settings button; the popup comes from the long press', async () => {
    const { ui, root, settle } = await setup('pen');
    ui.setTool('pen');
    await settle();
    expect(root.querySelectorAll('button')).toHaveLength(1);
  });

  it('ANN-002 a long press activates the tool and opens the settings, and the trailing click does not toggle it off', async () => {
    const { ui, main, settle } = await setup('pen');
    await longPress(main(), settle);
    expect(ui.tool()).toBe('pen');
    expect(ui.popup()?.id).toBe(POPUP_TOOL_SETTINGS);
  });

  it('ANN-002 a long press on the active tool keeps it active', async () => {
    const { ui, main, settle } = await setup('highlighter');
    ui.setTool('highlighter');
    await longPress(main(), settle);
    expect(ui.tool()).toBe('highlighter');
    expect(ui.popup()?.id).toBe(POPUP_TOOL_SETTINGS);
  });

  it('ANN-002 the eraser has no popup; it just toggles', async () => {
    const { ui, root, main, settle } = await setup('eraser');
    ui.setTool('eraser');
    await settle();
    main().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    main().click();
    await settle();
    expect(ui.popup()).toBeNull();
    expect(ui.tool()).toBeNull();
    expect(root.querySelector('app-tool-popup')).toBeNull();
  });

  it('ANN-004 in the expanded strip the popup opens beside the button', async () => {
    const { ui, settle } = await setup('pen', true);
    ui.setTool('pen');
    ui.openPopup(POPUP_TOOL_SETTINGS);
    await settle();
    expect(overlayRoot().querySelector('[data-testid="tool-settings"] app-tool-popup')).not.toBeNull();
  });

  it('ANN-056 ANN-039 the text tool is filled with its color; its long press opens smaller, a sample and larger, the palette not yet', async () => {
    const ui = TestBed.inject(UiStore);
    ui.hasDocument.set(true);
    const fixture = TestBed.createComponent(ToolButton);
    fixture.componentRef.setInput('entry', TOOL_ENTRIES.find((e) => e.tool === 'text')!);
    fixture.componentRef.setInput('panel', true);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('button') as HTMLButtonElement;
    await longPress(button, () => fixture.whenStable());
    expect(ui.tool()).toBe('text');
    expect(ui.popup()?.id).toBe(POPUP_TOOL_SETTINGS);
    expect(root.querySelector<HTMLElement>('mat-button-toggle')!.style.getPropertyValue('--cm-toggled-bg')).toBe(TestBed.inject(ToolSettingsStore).setting('pen').color);
    const settings = TestBed.inject(ToolSettingsStore);
    const before = settings.textSize();
    const popup = overlayRoot().querySelector<HTMLElement>('[data-testid="tool-settings"]')!;
    expect(popup.querySelector('.swatch')).toBeNull();
    expect(popup.querySelector('input')).toBeNull(); // ANN-039: no number field
    (popup.querySelector('.larger') as HTMLButtonElement).click();
    expect(settings.textSize()).toBeGreaterThan(before);
    await fixture.whenStable();
    const preview = popup.querySelector<HTMLElement>('[data-testid="text-preview"]')!;
    expect(preview.textContent).toBe(TUNABLES.textNote.previewSample);
    expect(preview.style.fontSize).toBe(`${settings.textSize()}px`); // no slide: one px per point
  });

  it('ANN-036 the button of the stamp tool shows the first stamp of the start set, then the one last used', async () => {
    TestBed.inject(UiStore).hasDocument.set(true);
    const settings = TestBed.inject(ToolSettingsStore);
    await settings.ready;
    const fixture = TestBed.createComponent(ToolButton);
    fixture.componentRef.setInput('entry', TOOL_ENTRIES.find((e) => e.tool === 'stamp')!);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const shown = (): string | null | undefined => root.querySelector('button app-stamp-glyph')?.getAttribute('data-symbol');
    expect(shown()).toBe(TUNABLES.stamps.initial[0]);
    expect(root.querySelector('button mat-icon')).toBeNull();
    await settings.setStamp('coda');
    await settings.stampUsed('coda');
    await fixture.whenStable();
    expect(shown()).toBe('coda');
  });

  it('ANN-053 the tools are highlighter, pen, stamp, text, mover and eraser', () => {
    expect(TOOL_ENTRIES.map((entry) => entry.tool)).toEqual(['highlighter', 'pen', 'stamp', 'text', 'mover', 'eraser']);
  });
});
