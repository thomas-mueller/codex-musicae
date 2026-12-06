import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PREFERENCES } from '../ports/preferences';
import { OrgDisplayStore } from './org-display.store';
import { SettingsRegistry } from './settings-registry';

const IDS = ['highlight', 'showSlides', 'pageNumbers'] as const;

describe('OrgDisplayStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  const setup = () => {
    const store = TestBed.inject(OrgDisplayStore);
    const registry = TestBed.inject(SettingsRegistry);
    const entry = (id: string) => registry.entries().find((setting) => setting.definition.id === id)!;
    return { store, registry, entry, values: () => [store.highlightSystems(), store.highlightBars(), store.numberSystems()] };
  };

  it('ORG-026 ORG-051 ORG-055 registers highlight, show slides and the numbers choice in the Organization section: no highlight, slides not shown, system numbers', () => {
    const { store, registry, values } = setup();
    expect(registry.entries().map(({ definition }) => [definition.id, definition.group, definition.type])).toEqual([
      ['highlight', 'organization', 'choice'],
      ['showSlides', 'organization', 'boolean'],
      ['pageNumbers', 'organization', 'choice'],
    ]);
    expect(values()).toEqual([false, false, true]);
    expect(store.showSlides()).toBe(false);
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

  it('EDN-019 UIX-026 each setting is kept between app starts and has no feature switch', async () => {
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
    await entry('pageNumbers').set('none');
    expect(values()).toEqual([true, false, false]);
    await registry.resetAll();
    expect(values()).toEqual([false, false, true]);
  });

  it('ORG-055 slide numbers need the slides shown: without them system numbers apply, and the choice comes back', async () => {
    const { store, entry } = setup();
    await entry('showSlides').set(true);
    await entry('pageNumbers').set('slide');
    expect([store.numberSystems(), store.numberSlides()]).toEqual([false, true]);
    await entry('showSlides').set(false);
    expect([store.showSlides(), store.numberSystems(), store.numberSlides()]).toEqual([false, true, false]);
    await entry('showSlides').set(true);
    expect([store.numberSystems(), store.numberSlides()]).toEqual([false, true]);
  });

  for (const [old, numbers] of [[false, 'none'], [true, 'system']] as const) {
    it(`ORG-055 a stored "Number systems" ${old} carries over as "${numbers}" and does not come back after a reset`, async () => {
      const preferences = TestBed.inject(PREFERENCES);
      await preferences.set('setting.numberSystems', old);
      const { entry, registry } = setup();
      await entry('pageNumbers').ready;
      expect(entry('pageNumbers').value()).toBe(numbers);
      expect(await preferences.get('setting.pageNumbers')).toBe(numbers);
      expect(await preferences.get('setting.numberSystems')).toBeUndefined();
      await registry.resetAll();
      expect(entry('pageNumbers').value()).toBe('system');
    });
  }
});
