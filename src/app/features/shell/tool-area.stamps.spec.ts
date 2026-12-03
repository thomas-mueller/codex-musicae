import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../../testing/provide-test-ports';
import { provideTestTransloco } from '../../../testing/transloco';
import { AnnotationSettingsStore } from '../../state/annotation-settings.store';
import { SettingsRegistry } from '../../state/settings-registry';
import { ToolSettingsStore } from '../../state/tool-settings.store';
import { UiStore } from '../../state/ui.store';
import { ToolArea } from './tool-area';

async function setup(height: number, stampTools: number) {
  TestBed.configureTestingModule({ providers: [provideTestTransloco(), provideTestPorts()] });
  TestBed.inject(AnnotationSettingsStore);
  await TestBed.inject(SettingsRegistry).entries().find((entry) => entry.definition.id === 'stampTools')!.set(stampTools);
  const ui = TestBed.inject(UiStore);
  ui.hasDocument.set(true);
  ui.setViewport(1200, height);
  const tools = TestBed.inject(ToolSettingsStore);
  await tools.ready;
  const fixture = TestBed.createComponent(ToolArea);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const labels = (): string[] => [...root.querySelectorAll('button')].map((button) => button.getAttribute('aria-label') ?? '');
  const click = async (name: string): Promise<void> => {
    root.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click();
    await fixture.whenStable();
  };
  return { fixture, root, ui, tools, labels, click };
}

describe('ToolArea with stamp tools', () => {
  it('ANN-053 ANN-055 shows as many stamp tools as set, between pen and text, in one column where it fits', async () => {
    const { root, labels } = await setup(800, 3);
    expect(labels()).toEqual(['Highlighter', 'Pen', 'Stamp 1', 'Stamp 2', 'Stamp 3', 'Text', 'Move', 'Eraser', 'Undo', 'Redo']);
    expect(root.getAttribute('data-columns')).toBeNull();
  });

  it('ANN-055 a single stamp tool has no number', async () => {
    const { labels } = await setup(800, 1);
    expect(labels()).toContain('Stamp');
    expect(labels()).not.toContain('Stamp 1');
  });

  it('ANN-053 a strip too short for one column gets two', async () => {
    const { root } = await setup(500, 3);
    expect(root.getAttribute('data-columns')).toBe('two');
  });

  it('ANN-055 a stamp tool takes over from another; a tap on the active one switches it off', async () => {
    const { ui, tools, click, root } = await setup(800, 2);
    const pressed = () => [...root.querySelectorAll('button[aria-pressed="true"]')].map((button) => button.getAttribute('aria-label'));
    await click('Stamp 1');
    expect([ui.tool(), tools.stampSlot(), pressed()]).toEqual(['stamp', 0, ['Stamp 1']]);
    await click('Stamp 2');
    expect([ui.tool(), tools.stampSlot(), pressed()]).toEqual(['stamp', 1, ['Stamp 2']]);
    await click('Stamp 2');
    expect(ui.tool()).toBeNull();
  });
});
