import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { MarkDisplayStore } from './mark-display.store';
import { SettingsRegistry } from './settings-registry';

describe('MarkDisplayStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  const setup = () => {
    const store = TestBed.inject(MarkDisplayStore);
    const registry = TestBed.inject(SettingsRegistry);
    const entry = registry.entries().find((setting) => setting.definition.id === 'candidateFading')!;
    return { store, registry, entry };
  };

  it('MRK-025 registers the candidate fading in the Display group, linear by default', () => {
    const { store, entry } = setup();
    const { definition } = entry;
    expect([definition.group, definition.type]).toEqual(['display', 'choice']);
    expect(definition.type === 'choice' && definition.options.map((option) => option.value)).toEqual(['linear', 'exponential', 'constant']);
    expect(store.candidateFading()).toBe('linear');
  });

  it('MRK-025 EDN-019 takes the listed values only, is kept between app starts and has no feature switch', async () => {
    const { store, entry } = setup();
    expect(entry.definition.persist).toBe(true);
    expect(entry.definition.feature).toBeUndefined();
    await entry.set('exponential');
    await entry.set('steep');
    expect(store.candidateFading()).toBe('exponential');
    expect(await TestBed.inject(PREFERENCES).get('setting.candidateFading')).toBe('exponential');
  });

  it('MRK-025 UIX-023 "Reset all settings" brings linear back', async () => {
    const { store, registry, entry } = setup();
    await entry.set('constant');
    await registry.resetAll();
    expect(store.candidateFading()).toBe('linear');
  });

  it('MRK-027 EDN-019 marks while annotating are off by default, kept between app starts and reset', async () => {
    const { store, registry } = setup();
    const entry = registry.entries().find((setting) => setting.definition.id === 'marksWhileAnnotating')!;
    expect([entry.definition.group, entry.definition.type, entry.definition.persist, entry.definition.feature]).toEqual(['display', 'boolean', true, undefined]);
    expect(store.marksWhileAnnotating()).toBe(false);
    await entry.set(true);
    expect(await TestBed.inject(PREFERENCES).get('setting.marksWhileAnnotating')).toBe(true);
    await registry.resetAll();
    expect(store.marksWhileAnnotating()).toBe(false);
  });
});
