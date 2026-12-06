import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { AnnotationSettingsStore } from './annotation-settings.store';
import { SettingsRegistry } from './settings-registry';
import { memoryPreferences } from './testing/fake-ports';
import { ToolSettingsStore } from './tool-settings.store';

async function setup(initial: Record<string, unknown> = {}) {
  const preferences = memoryPreferences(initial);
  TestBed.configureTestingModule({ providers: [...provideTestPorts(), { provide: PREFERENCES, useValue: preferences }] });
  TestBed.inject(AnnotationSettingsStore);
  const tools = TestBed.inject(ToolSettingsStore);
  const registry = TestBed.inject(SettingsRegistry);
  const setting = (id: string) => registry.entries().find((entry) => entry.definition.id === id)!;
  await Promise.all([tools.ready, setting('stampTools').ready, setting('sameAnnotationColor').ready]);
  const [red, other, third] = tools.palette('pen') as [string, string, string];
  await tools.setColor('pen', red);
  const colors = () => (['pen', 'text', 'stamp'] as const).map((tool) => tools.colorOf(tool));
  return { tools, setting, registry, preferences, colors, red, other, third };
}

describe('annotation settings', () => {
  it('ANN-056 with the same color, a color picked for any of pen, text and stamp is that of all three', async () => {
    const { tools, colors, other, third } = await setup();
    await tools.setColor('text', other);
    expect(colors()).toEqual([other, other, other]);
    await tools.setColor('stamp', third);
    expect(colors()).toEqual([third, third, third]);
  });

  it('ANN-056 with own colors each keeps its own, starting from the pen color; coupled again all use the pen color', async () => {
    const { tools, setting, colors, red, other, third, preferences } = await setup();
    await setting('sameAnnotationColor').set(false);
    expect(colors()).toEqual([red, red, red]);
    await tools.setColor('pen', other);
    expect(colors()).toEqual([other, red, red]);
    await tools.setColor('stamp', third);
    expect(colors()).toEqual([other, red, third]);
    await tools.ready;
    expect(preferences.data.get('tool.stampColor')).toBe(third);
    await setting('sameAnnotationColor').set(true);
    expect(colors()).toEqual([other, other, other]);
  });

  it('ANN-056 ANN-020 a changed palette color changes for every tool that used it', async () => {
    const { tools, setting, colors, red, other } = await setup();
    await setting('sameAnnotationColor').set(false);
    await tools.setColor('stamp', other);
    await tools.setPaletteColor('text', tools.palette('pen').indexOf(red), '#123456');
    expect(colors()).toEqual(['#123456', '#123456', other]);
  });

  it('ANN-055 every stamp tool has its own stamp, size and latest used; hidden ones keep theirs', async () => {
    const { tools, setting, preferences } = await setup();
    const { initial, defaultSizePt } = TUNABLES.stamps;
    expect(tools.stampSlot()).toBe(0);
    await setting('stampTools').set(3);
    expect([0, 1, 2].map((slot) => tools.stampOf(slot))).toEqual(initial.slice(0, 3));
    tools.selectStampSlot(2);
    await tools.setStamp('coda');
    await tools.stampUsed('coda');
    await tools.setStampSize(defaultSizePt + 2);
    expect(preferences.data.get('tool.stamp.3')).toBe('coda');
    tools.selectStampSlot(0);
    expect([tools.stamp(), tools.stampSize(), tools.recentStamps()]).toEqual([initial[0], defaultSizePt, initial]);
    tools.selectStampSlot(2);
    await setting('stampTools').set(1);
    expect(tools.stampSlot()).toBe(0);
    await setting('stampTools').set(3);
    expect(tools.stampOf(2)).toBe('coda');
  });

  it('ANN-055 UIX-023 both settings are in the Annotation section, accept their values only and are reset with the colors and slots', async () => {
    const { tools, setting, registry, preferences } = await setup();
    expect([setting('stampTools').definition.group, setting('sameAnnotationColor').definition.group]).toEqual(['annotation', 'annotation']);
    for (const wrong of [0, TUNABLES.stamps.tools.max + 1, 1.5]) {
      await setting('stampTools').set(wrong);
    }
    expect(setting('stampTools').value()).toBe(1);
    await setting('stampTools').set(2);
    await setting('sameAnnotationColor').set(false);
    tools.selectStampSlot(1);
    await tools.setStamp('coda');
    await tools.setColor('text', tools.palette('pen')[2]!);
    await registry.resetAll();
    await tools.reset();
    expect([setting('stampTools').value(), setting('sameAnnotationColor').value(), tools.stampOf(1)]).toEqual([1, true, TUNABLES.stamps.initial[1]]);
    expect([...preferences.data.keys()].filter((key) => /stamp|Color|textColor/.test(key))).toEqual([]);
  });
});
