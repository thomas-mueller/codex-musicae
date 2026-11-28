import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { OrgDisplayStore } from './org-display.store';
import { SettingsRegistry } from './settings-registry';

const IDS = ['highlightSystems', 'highlightBars', 'numberSystems'] as const;

describe('OrgDisplayStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  const setup = () => {
    const store = TestBed.inject(OrgDisplayStore);
    const registry = TestBed.inject(SettingsRegistry);
    const entry = (id: string) => registry.entries().find((setting) => setting.definition.id === id)!;
    return { store, registry, entry, values: () => IDS.map((id) => store[id]()) };
  };

  it('ORG-026 ORG-027 ORG-028 registers three switches in the Display group: systems and bars off, numbers on', () => {
    const { registry, values } = setup();
    expect(registry.entries().map(({ definition }) => [definition.id, definition.group, definition.type])).toEqual(
      IDS.map((id) => [id, 'display', 'boolean']),
    );
    expect(values()).toEqual([false, false, true]);
  });

  it('EDN-017 UIX-026 each switch is kept between app starts and has no feature switch', async () => {
    const { entry } = setup();
    for (const id of IDS) {
      expect(entry(id).definition.persist, id).toBe(true);
      expect(entry(id).definition.feature, id).toBeUndefined();
      expect(entry(id).enabled, id).toBe(true);
    }
    await entry('highlightBars').set(true);
    expect(await TestBed.inject(PREFERENCES).get('setting.highlightBars')).toBe(true);
  });

  it('UIX-023 "Reset all settings" brings the defaults back', async () => {
    const { entry, registry, values } = setup();
    await entry('highlightSystems').set(true);
    await entry('highlightBars').set(true);
    await entry('numberSystems').set(false);
    expect(values()).toEqual([true, true, false]);
    await registry.resetAll();
    expect(values()).toEqual([false, false, true]);
  });
});
