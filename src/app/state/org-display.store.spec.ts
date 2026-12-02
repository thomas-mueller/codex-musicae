import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { OrgDisplayStore } from './org-display.store';
import { SettingsRegistry } from './settings-registry';

const IDS = ['highlight', 'numberSystems'] as const;

describe('OrgDisplayStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  const setup = () => {
    const store = TestBed.inject(OrgDisplayStore);
    const registry = TestBed.inject(SettingsRegistry);
    const entry = (id: string) => registry.entries().find((setting) => setting.definition.id === id)!;
    return { store, registry, entry, values: () => [store.highlightSystems(), store.highlightBars(), store.numberSystems()] };
  };

  it('ORG-026 ORG-027 ORG-028 registers a highlight choice and the numbers switch in the Display group: nothing highlighted, numbers on', () => {
    const { registry, values } = setup();
    expect(registry.entries().map(({ definition }) => [definition.id, definition.group, definition.type])).toEqual([
      ['highlight', 'display', 'choice'],
      ['numberSystems', 'display', 'boolean'],
    ]);
    expect(values()).toEqual([false, false, true]);
  });

  it('ORG-026 ORG-027 systems or bars are highlighted, never both', async () => {
    const { entry, values } = setup();
    await entry('highlight').set('systems');
    expect(values()).toEqual([true, false, true]);
    await entry('highlight').set('bars');
    expect(values()).toEqual([false, true, true]);
    await entry('highlight').set('both');
    expect(values()).toEqual([false, true, true]);
  });

  it('EDN-017 UIX-026 each setting is kept between app starts and has no feature switch', async () => {
    const { entry } = setup();
    for (const id of IDS) {
      expect(entry(id).definition.persist, id).toBe(true);
      expect(entry(id).definition.feature, id).toBeUndefined();
      expect(entry(id).enabled, id).toBe(true);
    }
    await entry('highlight').set('bars');
    expect(await TestBed.inject(PREFERENCES).get('setting.highlight')).toBe('bars');
  });

  it('UIX-023 "Reset all settings" brings the defaults back', async () => {
    const { entry, registry, values } = setup();
    await entry('highlight').set('systems');
    await entry('numberSystems').set(false);
    expect(values()).toEqual([true, false, false]);
    await registry.resetAll();
    expect(values()).toEqual([false, false, true]);
  });
});
