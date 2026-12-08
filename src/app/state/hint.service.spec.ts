import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TUNABLES } from '../../config/tunables';
import { ALL_FEATURES_ON } from '../../testing/provide-test-ports';
import { APP_VERSION } from '../ports/app-version';
import { FEATURE_FLAGS } from '../ports/feature-flags';
import { PREFERENCES } from '../ports/preferences';
import { CLOCK } from './clock';
import { HintService } from './hint.service';
import { SessionStore } from './session.store';
import { SettingsRegistry } from './settings-registry';
import { FakeClock } from './testing/fake-clock';
import { memoryPreferences } from './testing/fake-ports';
import { UiStore } from './ui.store';

const KEY = TUNABLES.persistence.hintsKey;
const SETTING_KEY = 'setting.showHints';

/** A document that is ready, detected and has systems. */
const document = {
  status: signal('ready'),
  detectionProgress: signal({ done: 2, total: 2 }),
  detectionComplete: signal(true),
  systems: signal([{}]),
  systemMarks: signal<{ jumps: unknown[]; breaks: unknown[] }>({ jumps: [], breaks: [] }),
};

async function start(stored: unknown = undefined, version = 'v1.16.0', showHints?: boolean) {
  TestBed.resetTestingModule();
  const preferences = memoryPreferences({ ...(stored === undefined ? {} : { [KEY]: stored }), ...(showHints === undefined ? {} : { [SETTING_KEY]: showHints }) });
  const clock = new FakeClock();
  const session = { tabs: signal<readonly unknown[]>([]), activeDocument: signal<unknown>(null) };
  TestBed.configureTestingModule({
    providers: [
      { provide: PREFERENCES, useValue: preferences },
      { provide: FEATURE_FLAGS, useValue: ALL_FEATURES_ON },
      { provide: APP_VERSION, useValue: version },
      { provide: CLOCK, useValue: clock },
      { provide: SessionStore, useValue: session },
    ],
  });
  const hints = TestBed.inject(HintService);
  const ui = TestBed.inject(UiStore);
  const registry = TestBed.inject(SettingsRegistry);
  await registry.entries()[0]!.ready;
  await settle();
  return { hints, ui, registry, preferences, clock, session };
}

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  TestBed.tick();
};

const open = (session: { tabs: { set(v: readonly unknown[]): void }; activeDocument: { set(v: unknown): void } }) => {
  session.tabs.set([{}]);
  session.activeDocument.set(document);
};


describe('HintService', () => {
  it('HNT-002 shows the open-file hint first; once closed it does not come again in this session', async () => {
    const { hints } = await start();
    expect(hints.current()).toBe('openFile');
    hints.dismiss();
    await settle();
    expect(hints.current()).toBeNull();
  });

  it('HNT-002 a hint comes when its step becomes relevant, one after the other', async () => {
    const { hints, session, ui } = await start();
    hints.dismiss();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx + 100, TUNABLES.layout.compactMaxHeightPx + 100);
    open(session);
    await settle();
    expect(hints.current()).toBe('detectionTools');
    hints.dismiss();
    await settle();
    expect(hints.current()).toBe('markTools');
  });

  it('HNT-014 in the narrow layout one hint explains the tools', async () => {
    const { hints, session, ui } = await start();
    hints.dismiss();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    open(session);
    await settle();
    expect(hints.current()).toBe('toolsOrganization');
    expect(hints.applicable()).toHaveLength(4);
  });

  it('HNT-004 every start shows the hints again while the switch is on, whatever was seen before', async () => {
    const first = await start();
    first.hints.dismiss();
    await settle();
    expect(first.hints.current()).toBeNull();
    const second = await start({ version: 'v1.16.0' });
    expect(second.hints.current()).toBe('openFile');
  });

  it('HNT-005 the version is stored; a new version switches the hints on, the same version leaves the switch as it is', async () => {
    const same = await start({ version: 'v1.16.0' }, 'v1.16.0', false);
    expect(same.hints.current()).toBeNull();
    const next = await start({ version: 'v1.16.0' }, 'v1.17.0', false);
    expect(next.registry.entries()[0]!.value()).toBe(true);
    expect(next.preferences.data.get(SETTING_KEY)).toBe(true);
    expect(next.preferences.data.get(KEY)).toEqual({ version: 'v1.17.0', auto: true });
    expect(next.hints.current()).toBe('openFile');
    const first = await start();
    expect(first.preferences.data.get(KEY)).toEqual({ version: 'v1.16.0', auto: true });
    expect(first.preferences.data.has(SETTING_KEY)).toBe(false);
  });

  it('HNT-004 once every hint has been seen the switch goes off by itself', async () => {
    const { hints, registry, preferences } = await start();
    hints.dismissAll();
    await settle();
    expect(registry.entries()[0]!.value()).toBe(false);
    expect(preferences.data.get(SETTING_KEY)).toBe(false);
  });

  it('HNT-004 a switch the user turned on does not go off by itself when all hints were seen', async () => {
    const { hints, registry, preferences } = await start({ version: 'v1.16.0' }, 'v1.16.0', false);
    const setting = registry.entries()[0]!;
    await setting.set(true); // the user, in the settings: the app remembers it
    await settle();
    expect(preferences.data.get(KEY)).toEqual({ version: 'v1.16.0', auto: false });
    const next = await start({ version: 'v1.16.0', auto: false }, 'v1.16.0', true);
    expect(next.hints.current()).toBe('openFile');
    next.hints.dismissAll();
    await settle();
    expect(next.registry.entries()[0]!.value()).toBe(true);
    expect(hints.current()).toBeNull();
  });

  it('HNT-004 switched on during a session, the hints wait for the next start; switched off, they stop at once', async () => {
    const off = await start({ version: 'v1.16.0' }, 'v1.16.0', false);
    await off.registry.entries()[0]!.set(true);
    await settle();
    expect(off.hints.current()).toBeNull();
    expect(off.registry.entries()[0]!.value()).toBe(true); // and it stays on for the next start
    const next = await start({ version: 'v1.16.0' }, 'v1.16.0', true);
    expect(next.hints.current()).toBe('openFile');
    await next.registry.entries()[0]!.set(false);
    await settle();
    expect(next.hints.current()).toBeNull();
  });

  it('HNT-006 a bubble closes by itself after the time in the tunables', async () => {
    const { hints, clock } = await start();
    expect(hints.current()).toBe('openFile');
    clock.advance(TUNABLES.hints.autoHideMs);
    await settle();
    expect(hints.current()).toBeNull();
  });

  it('HNT-009 close-all counts every hint as seen', async () => {
    const { hints, session } = await start();
    hints.dismissAll();
    open(session);
    await settle();
    expect(hints.current()).toBeNull();
  });

  it('UIX-023 a reset forgets the stored version and switches the hints on', async () => {
    const { hints, registry, preferences } = await start({ version: 'v1.16.0' });
    const setting = registry.entries().find((entry) => entry.definition.id === 'showHints')!;
    expect(setting.definition).toMatchObject({ group: 'general', type: 'boolean', defaultValue: true });
    await setting.set(false);
    await settle();
    expect(hints.current()).toBeNull();
    await registry.resetAll();
    await hints.reset();
    await settle();
    expect(setting.value()).toBe(true);
    expect(preferences.data.has(KEY)).toBe(false);
    expect(hints.current()).toBe('openFile');
  });

  it('HNT-010 a step the user has taken is not shown as a hint', async () => {
    const { hints, session, ui } = await start();
    open(session);
    ui.hasDocument.set(true);
    await settle();
    ui.setMode('presentation');
    await settle();
    expect(hints.current()).toBeNull();
    ui.setMode('organization');
    await settle();
    const seen: unknown[] = [];
    for (let i = 0; i < hints.applicable().length && hints.current() !== null; i++) {
      seen.push(hints.current());
      hints.dismiss();
      await settle();
    }
    await settle();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain('slideMode'); // full screen was entered already
  });

  it('HNT-006 no hint shows while the sidenav covers the score, and its time starts when it is closed', async () => {
    const { hints, ui, clock } = await start();
    ui.setViewport(TUNABLES.layout.compactMaxWidthPx - 1, TUNABLES.layout.compactMaxHeightPx + 100);
    ui.toggleSidenav();
    await settle();
    expect(hints.current()).toBeNull();
    clock.advance(TUNABLES.hints.autoHideMs * 2);
    await settle();
    ui.closeSidenav();
    await settle();
    expect(hints.current()).toBe('openFile');
  });
});
