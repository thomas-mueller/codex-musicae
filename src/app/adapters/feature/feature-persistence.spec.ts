import { vi } from 'vitest';

import { ALL_FEATURES_ON } from '../../../testing/provide-test-ports';
import { TUNABLES } from '../../../config/tunables';
import { FEATURES as WEB } from '../../../config/features.web';
import { FEATURES as NATIVE } from '../../../config/features.native';
import { createCapFileAccess, createWebFileAccess } from '../../app.config';
import { fakeDocumentAccess } from '../capacitor/fake-document-access';
import type { FeatureFlags } from '../../ports/feature-flags';
import { memoryPreferences } from '../../state/testing/fake-ports';
import { FeaturePreferences, createPreferences } from './feature-preferences';

const OFF: FeatureFlags = Object.fromEntries(Object.keys(ALL_FEATURES_ON).map((key) => [key, false])) as unknown as FeatureFlags;

describe('web persistence', () => {
  it('EDN-004 the web file has exactly the feature set of the free native file: every shared switch off', () => {
    const shared = Object.keys(NATIVE);
    expect(Object.keys(WEB).filter((key) => key !== 'webOrganizational').sort()).toEqual([...shared].sort());
    expect(shared.every((key) => (WEB as Record<string, boolean>)[key] === (NATIVE as Record<string, boolean>)[key])).toBe(true);
    expect(Object.entries(WEB).filter(([, value]) => value === true)).toEqual([['firstRunHints', true]]); // DEC-241: the hints are on in every edition
  });

  it('EDN-005 HNT-005 with the web switches only the hint memory and its setting reach the platform store', async () => {
    const store = memoryPreferences();
    const prefs = createPreferences(WEB, () => store);
    await prefs.set(TUNABLES.persistence.hintsKey, { version: 'v1' });
    await prefs.set('setting.showHints', false);
    for (const key of ['recent', TUNABLES.persistence.sessionKey, TUNABLES.persistence.overwriteKey, 'setting.language', 'tool.pen']) {
      await prefs.set(key, 'x');
    }
    expect([...store.data.keys()]).toEqual([TUNABLES.persistence.hintsKey, 'setting.showHints']);
    expect(await prefs.get(TUNABLES.persistence.hintsKey)).toEqual({ version: 'v1' });
    expect(await prefs.get('recent')).toBeUndefined();
  });

  it('EDN-005 the free app drops the stored file references at its start, the paid app keeps them', async () => {
    const free = fakeDocumentAccess();
    createCapFileAccess(NATIVE, free);
    expect(free.calls).toEqual(['forgetStored']);
    const paid = fakeDocumentAccess();
    createCapFileAccess(ALL_FEATURES_ON, paid);
    expect(paid.calls).toEqual([]);
    const broken = fakeDocumentAccess(); // an older native part without the method must not stop the start
    broken.forgetStored = () => Promise.reject(new Error('unimplemented'));
    expect(() => createCapFileAccess(NATIVE, broken)).not.toThrow();
    await Promise.resolve();
  });

  it('EDN-008 with a persistence switch on the store is created behind the switch-aware wrapper', () => {
    const makeStore = vi.fn(() => memoryPreferences());
    expect(createPreferences({ ...OFF, persistSettings: true }, makeStore)).toBeInstanceOf(FeaturePreferences);
    expect(makeStore).toHaveBeenCalledTimes(1);
  });

  it('EDN-014 the web file access with the web switches opens no IndexedDB and writes no localStorage', async () => {
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const access = createWebFileAccess(WEB);
    await access.forget({ id: 'a', name: 'a.pdf' });
    expect(open).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});
