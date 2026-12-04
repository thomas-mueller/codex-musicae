import { TestBed } from '@angular/core/testing';

import { provideTestPorts } from '../../testing/provide-test-ports';
import { PageBreakStore } from './page-break.store';
import { SettingsRegistry } from './settings-registry';

describe('PageBreakStore', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTestPorts()] }));

  it('SLD-023 one setting of the Slide mode group, off by default, offers off, auto and 1 to 4, kept between app starts', async () => {
    const store = TestBed.inject(PageBreakStore);
    const entry = TestBed.inject(SettingsRegistry).entries().find((setting) => setting.definition.id === 'pageBreak')!;
    const { definition } = entry;
    expect([definition.group, definition.type, definition.persist, definition.feature]).toEqual(['slideMode', 'choice', true, undefined]);
    expect(definition.type === 'choice' && definition.options.map((option) => option.value)).toEqual(['off', 'auto', '1', '2', '3', '4']);
    expect(store.pageBreak()).toBe('off');
    await entry.set('3');
    expect(store.pageBreak()).toBe(3);
    await entry.set('auto');
    expect(store.pageBreak()).toBe('auto');
  });
});
