import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AnnotationSettingsStore } from '../app/state/annotation-settings.store';
import { HintService } from '../app/state/hint.service';
import { LanguageStore } from '../app/state/language.store';
import { OverwriteChoices } from '../app/state/overwrite-choices';
import { SETTINGS_GROUPS, SettingsRegistry } from '../app/state/settings-registry';
import { SlideDeadTimeStore } from '../app/state/slide-dead-time.store';
import { SlideTurnStore } from '../app/state/slide-turn.store';
import { provideTestPorts } from './provide-test-ports';

describe('settings sections', () => {
  it('UIX-074 every registered setting is in one of the two sections, in a fixed order, however the stores were created', () => {
    TestBed.configureTestingModule({ providers: provideTestPorts() });
    const owners: Type<unknown>[] = [SlideTurnStore, SlideDeadTimeStore, AnnotationSettingsStore, OverwriteChoices, HintService, LanguageStore];
    owners.forEach((owner) => TestBed.inject(owner));
    const registry = TestBed.inject(SettingsRegistry);
    const sections = Object.fromEntries(
      SETTINGS_GROUPS.map((group) => [group, registry.entries().filter((entry) => entry.definition.group === group).map((entry) => entry.definition.id)]),
    );
    expect(sections).toEqual({
      general: ['language', 'showHints', 'overwriteAll', 'sameAnnotationColor', 'stampTools'],
      slideMode: ['deadTime', 'deadTimeTouch', 'turnAnimation'],
    });
    expect(Object.values(sections).flat()).toHaveLength(registry.entries().length);
  });
});
