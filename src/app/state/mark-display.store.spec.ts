import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { MarkDisplayStore } from './mark-display.store';
import { SettingsRegistry } from './settings-registry';

describe('MarkDisplayStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  const setup = () => ({ store: TestBed.inject(MarkDisplayStore), registry: TestBed.inject(SettingsRegistry) });

  it('MRK-027 EDN-019 marks while annotating are off by default, kept between app starts and reset', async () => {
    const { store, registry } = setup();
    const entry = registry.entries().find((setting) => setting.definition.id === 'marksWhileAnnotating')!;
    expect([entry.definition.group, entry.definition.type, entry.definition.persist, entry.definition.feature]).toEqual(['annotation', 'boolean', true, undefined]);
    expect(store.marksWhileAnnotating()).toBe(false);
    await entry.set(true);
    expect(await TestBed.inject(PREFERENCES).get('setting.marksWhileAnnotating')).toBe(true);
    await registry.resetAll();
    expect(store.marksWhileAnnotating()).toBe(false);
  });
});
