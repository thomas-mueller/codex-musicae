import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AnnotationSettingsStore } from '../app/state/annotation-settings.store';
import { HintService } from '../app/state/hint.service';
import { LanguageStore } from '../app/state/language.store';
import { OverwriteChoices } from '../app/state/overwrite-choices';
import { MarkDisplayStore } from '../app/state/mark-display.store';
import { OrgDisplayStore } from '../app/state/org-display.store';
import { PageBreakStore } from '../app/state/page-break.store';
import { SETTINGS_GROUPS, SettingsRegistry } from '../app/state/settings-registry';
import { SlideDeadTimeStore } from '../app/state/slide-dead-time.store';
import { provideTestPorts } from './provide-test-ports';

describe('settings sections', () => {
  it('UIX-060 every registered setting is in exactly one of the four sections, the one of its mode', () => {
    TestBed.configureTestingModule({ providers: provideTestPorts() });
    const stores: Type<unknown>[] = [LanguageStore, HintService, OverwriteChoices, AnnotationSettingsStore, MarkDisplayStore, OrgDisplayStore, PageBreakStore, SlideDeadTimeStore];
    stores.forEach((store) => TestBed.inject(store));
    const sections = Object.fromEntries(
      SETTINGS_GROUPS.map((group) => [group, TestBed.inject(SettingsRegistry).entries().filter((entry) => entry.definition.group === group).map((entry) => entry.definition.id).sort()]),
    );
    expect(sections).toEqual({
      general: ['language', 'overwriteAll', 'showHints'],
      organization: ['highlight', 'pageNumbers', 'showSlides'],
      annotation: ['marksWhileAnnotating', 'sameAnnotationColor', 'stampTools'],
      slideMode: ['deadTime', 'deadTimeTouch', 'pageBreak'],
    });
    expect(Object.values(sections).flat()).toHaveLength(TestBed.inject(SettingsRegistry).entries().length);
  });
});
