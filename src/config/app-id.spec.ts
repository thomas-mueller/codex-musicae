// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appIdFor, editionOf } from './app-id';
import { TUNABLES } from './tunables';

const APP_ID = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/;

describe('application IDs', () => {
  it('GEN-011 the free and the pro app have distinct, valid IDs and the pro app keeps the ID of V1', () => {
    expect(TUNABLES.identity.appId).not.toBe(TUNABLES.identity.appIdPro);
    expect(TUNABLES.identity.appId).toMatch(APP_ID);
    expect(TUNABLES.identity.appIdPro).toMatch(APP_ID);
    expect(TUNABLES.identity.appIdPro).toBe('app.web.codexmusicae');
  });

  it('GEN-011 the edition picks its ID and anything but pro is the free app', () => {
    expect(appIdFor('free')).toBe(TUNABLES.identity.appId);
    expect(appIdFor('pro')).toBe(TUNABLES.identity.appIdPro);
    expect(editionOf('pro')).toBe('pro');
    expect(editionOf('free')).toBe('free');
    expect(editionOf(undefined)).toBe('free');
    expect(editionOf('anything')).toBe('free');
  });

  it.each([
    ['free', TUNABLES.identity.appId],
    ['pro', TUNABLES.identity.appIdPro],
  ] as const)('GEN-011 EDN-010 apply-edition writes the %s ID for Gradle and Xcode', (edition, id) => {
    const out = mkdtempSync(join(tmpdir(), 'cm-edition-'));
    const result = spawnSync(process.execPath, ['scripts/apply-edition.mjs', edition, out]);
    expect(result.status).toBe(0);
    expect(readFileSync(join(out, 'android/edition.properties'), 'utf8')).toContain(`appId=${id}\n`);
    expect(readFileSync(join(out, 'ios/edition.xcconfig'), 'utf8')).toContain(`APP_BUNDLE_ID = ${id}\n`);
  });

  it.each([
    ['free', TUNABLES.identity.labelFree],
    ['pro', TUNABLES.identity.labelPro],
  ] as const)('GEN-021 STO-003 apply-edition writes the %s home-screen label for Gradle and Xcode', (edition, label) => {
    const out = mkdtempSync(join(tmpdir(), 'cm-label-'));
    expect(spawnSync(process.execPath, ['scripts/apply-edition.mjs', edition, out]).status).toBe(0);
    expect(readFileSync(join(out, 'android/edition.properties'), 'utf8')).toContain(`appLabel=${label}\n`);
    expect(readFileSync(join(out, 'ios/edition.xcconfig'), 'utf8')).toContain(`APP_DISPLAY_NAME = ${label}\n`);
  });

  it('EDN-010 the repository passes the edition consistency check', () => {
    expect(spawnSync(process.execPath, ['scripts/check-editions.mjs']).status).toBe(0);
  });

  it('GEN-012 the repository has no analytics or crash-reporting dependency', () => {
    expect(spawnSync(process.execPath, ['scripts/check-static-compliance.mjs']).status).toBe(0);
  });
});
