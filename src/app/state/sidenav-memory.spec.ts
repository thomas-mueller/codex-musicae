import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { PREFERENCES } from '../ports/preferences';
import { SidenavMemory } from './sidenav-memory';
import { memoryPreferences } from './testing/fake-ports';
import { provideTestPorts } from '../../testing/provide-test-ports';
import { UiStore } from './ui.store';

const KEY = TUNABLES.persistence.sidenavKey;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

async function start(stored: Record<string, unknown>) {
  const preferences = memoryPreferences(stored);
  TestBed.configureTestingModule({ providers: [provideTestPorts(), { provide: PREFERENCES, useValue: preferences }] });
  const ui = TestBed.inject(UiStore);
  ui.setViewport(TUNABLES.layout.sidenavWideMinWidthPx, TUNABLES.layout.compactMaxHeightPx + 100);
  TestBed.inject(SidenavMemory);
  await settle();
  return { ui, preferences };
}

describe('SidenavMemory', () => {
  it('UIX-068 a wide window starts with the sidenav as it was left, open at first', async () => {
    expect((await start({})).ui.sidenavOpen()).toBe(true);
    TestBed.resetTestingModule();
    expect((await start({ [KEY]: false })).ui.sidenavOpen()).toBe(false);
  });

  it('UIX-068 only the choice made on a wide window is stored', async () => {
    const { ui, preferences } = await start({});
    ui.toggleSidenav();
    await settle();
    expect(await preferences.get(KEY)).toBe(false);
    ui.setViewport(TUNABLES.layout.sidenavWideMinWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    ui.toggleSidenav();
    await settle();
    expect(ui.sidenavOpen()).toBe(true);
    expect(await preferences.get(KEY)).toBe(false);
    ui.setViewport(TUNABLES.layout.sidenavWideMinWidthPx, TUNABLES.layout.compactMaxHeightPx + 100);
    expect(ui.sidenavOpen()).toBe(false);
  });
});
