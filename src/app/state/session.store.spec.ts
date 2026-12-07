import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { TUNABLES } from '../../config/tunables';
import { EMPTY_SYSTEM_MARKS, serializeMetadata } from '../core';
import type { EmbeddedMetadata } from '../core';
import { ALL_FEATURES_ON, provideTestDetectionPorts, provideTestSavePorts } from '../../testing/provide-test-ports';
import { APP_LIFECYCLE } from '../ports/app-lifecycle';
import { DEVICE_INFO } from '../ports/device-info';
import { FEATURE_FLAGS } from '../ports/feature-flags';
import type { FeatureFlags } from '../ports/feature-flags';
import { FILE_ACCESS } from '../ports/file-access';
import type { OpenedFile } from '../ports/file-access';
import { PDF_RENDERER } from '../ports/pdf-renderer';
import { PDF_WRITER } from '../ports/pdf-writer';
import type { ExistingInk } from '../ports/pdf-writer';
import { err, ok } from '../ports/result';
import { PREFERENCES } from '../ports/preferences';
import { BitmapCache } from './bitmap-cache';
import { CLOCK } from './clock';
import { DetectionService } from './detection.service';
import { PreferencesStore } from './preferences.store';
import { ResourceGovernor } from './resource-governor';
import { FilePrompts } from './file-prompts';
import type { FilePrompt } from './file-prompts';
import { newDraft } from '../core';
import { TextEditStore } from './text-edit.store';
import { SessionStore } from './session.store';
import { fakeBitmap } from './testing/fake-bitmap';
import { FakeClock } from './testing/fake-clock';
import { fakeFileAccess, memoryPreferences } from './testing/fake-ports';
import type { FakePdfWriter } from './testing/fake-ports';
import { fakeRenderer } from './testing/fake-renderer';
import { UiStore } from './ui.store';
import { schema1Text } from '../../testing/schema1-text';

const GOOD = 1;
const BAD = 0;

function file(name: string, firstByte = GOOD): OpenedFile {
  return { ref: { id: `id-${name}-${Math.random()}`, name }, bytes: new Uint8Array([firstByte]), writable: true };
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Lifecycle fake that remembers the pause callback so a spec can fire it. */
function pausableLifecycle() {
  const pauseCallbacks: Array<() => void | Promise<void>> = [];
  return {
    pause: () => pauseCallbacks.forEach((cb) => void cb()),
    value: {
      visible: signal(true),
      userActive: signal(true),
      batterySaver: signal<boolean | null>(null),
      onPause: (cb: () => void | Promise<void>) => {
        pauseCallbacks.push(cb);
        return () => undefined;
      },
    },
  };
}

function setup(lifecycle = pausableLifecycle(), flags: Partial<FeatureFlags> = {}) {
  const clock = new FakeClock();
  const files = fakeFileAccess();
  TestBed.configureTestingModule({
    providers: [
      { provide: PDF_RENDERER, useValue: fakeRenderer('invalid') },
      { provide: FILE_ACCESS, useValue: files },
      // FIL-038: these specs are not about the overwrite question, so it is switched off for all files
      { provide: PREFERENCES, useValue: memoryPreferences({ overwrite: { all: true, names: [] } }) },
      ...provideTestDetectionPorts(),
      ...provideTestSavePorts(),
      { provide: FEATURE_FLAGS, useValue: { ...ALL_FEATURES_ON, ...flags } },
      { provide: APP_LIFECYCLE, useValue: lifecycle.value },
      { provide: CLOCK, useValue: clock },
      { provide: DEVICE_INFO, useValue: { deviceMemoryGb: () => 4, devicePixelRatio: () => 1, prefersReducedMotion: () => false, screenSize: () => ({ width: 1280, height: 800 }) } },
    ],
  });
  return {
    session: TestBed.inject(SessionStore),
    preferences: TestBed.inject(PreferencesStore),
    bitmaps: TestBed.inject(BitmapCache),
    governor: TestBed.inject(ResourceGovernor),
    clock,
    files,
    lifecycle,
    writer: TestBed.inject(PDF_WRITER) as FakePdfWriter,
    detection: TestBed.inject(DetectionService),
  };
}

describe('SessionStore', () => {
  it('FIL-001 opening two files creates two tabs and activates the last', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    expect(session.tabs().map((t) => t.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(session.activeTab()?.name).toBe('b.pdf');
  });

  it('FIL-002 opening an already open file focuses its tab and forgets the new reference', async () => {
    const { session, files } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    const again = file('a.pdf');
    await session.openFiles([again]);
    expect(session.tabs()).toHaveLength(2);
    expect(session.activeTab()?.name).toBe('a.pdf');
    expect(files.forget).toHaveBeenCalledWith(again.ref);
  });

  it('FIL-002 the same file twice in one selection opens one tab', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('a.pdf')]);
    expect(session.tabs()).toHaveLength(1);
  });

  it('FIL-009 a damaged file becomes a tab in error state and other tabs stay usable', async () => {
    const { session } = setup();
    await session.openFiles([file('bad.pdf', BAD), file('ok.pdf')]);
    await settle();
    const [bad, ok] = session.tabs();
    expect(bad).toMatchObject({ status: 'error', errorCode: 'invalid' });
    expect(ok?.status).toBe('ready');
  });

  it('FIL-005 each tab keeps its own document', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    await settle();
    const docB = session.activeDocument();
    session.setActive(session.tabs()[0]?.id ?? '');
    expect(session.activeDocument()).not.toBe(docB);
    session.setActive(session.tabs()[1]?.id ?? '');
    expect(session.activeDocument()).toBe(docB);
    expect(docB?.status()).toBe('ready');
  });

  it('FIL-005 closing the active tab selects its right neighbor, else the left one', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf'), file('c.pdf')]);
    const [a, b, c] = session.tabs();
    session.setActive(b?.id ?? '');
    session.closeTab(b?.id ?? '');
    expect(session.activeTabId()).toBe(c?.id);
    session.closeTab(c?.id ?? '');
    expect(session.activeTabId()).toBe(a?.id);
    session.closeTab(a?.id ?? '');
    expect(session.activeTabId()).toBeNull();
    expect(session.tabs()).toEqual([]);
  });

  it('FIL-005 closing an inactive tab keeps the active one', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    const [a, b] = session.tabs();
    session.closeTab(a?.id ?? '');
    expect(session.activeTabId()).toBe(b?.id);
  });

  it('NFR-020 closing a tab frees its bitmaps and destroys its document', async () => {
    const { session, bitmaps } = setup();
    await session.openFiles([file('a.pdf')]);
    await settle();
    const id = session.activeTabId() ?? '';
    const bitmap = fakeBitmap();
    bitmaps.set(`${id}|x`, bitmap);
    session.closeTab(id);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('FIL-026 opened files are added to the recent list', async () => {
    const { session, preferences } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    await preferences.ready;
    expect(preferences.recentFiles().map((r) => r.name)).toEqual(['b.pdf', 'a.pdf']);
  });

  it('NFR-020 NFR-010 leaving a file frees its bitmaps at once; the current file keeps them, also at the highest pressure level', async () => {
    const { session, bitmaps, governor, clock } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    TestBed.tick();
    const [a, b] = session.tabs();
    const left = fakeBitmap();
    const current = fakeBitmap();
    session.setActive(a!.id);
    TestBed.tick();
    bitmaps.set(`${a?.id}|x`, left);
    session.setActive(b!.id);
    bitmaps.set(`${b?.id}|x`, current);
    TestBed.tick();
    expect(left.close).toHaveBeenCalledTimes(1);
    expect(current.close).not.toHaveBeenCalled();
    for (let i = 0; i < TUNABLES.resources.governorMaxLevel; i++) {
      governor.reportFailure();
      clock.advance(TUNABLES.resources.governorEscalateCooldownMs);
    }
    TestBed.tick();
    expect(current.close).not.toHaveBeenCalled();
  });
});

describe('SessionStore picker and recents', () => {
  function setupPicker() {
    const base = setup();
    return base;
  }

  it('FIL-001 pickAndOpen opens the picked files in tabs', async () => {
    const { session, files } = setupPicker();
    files.pickPdfs = () => Promise.resolve({ ok: true, value: [file('a.pdf'), file('b.pdf')] });
    expect(await session.pickAndOpen()).toBe('opened');
    expect(session.tabs().map((t) => t.name)).toEqual(['a.pdf', 'b.pdf']);
  });

  it('FIL-001 a dismissed picker is silent and opens nothing', async () => {
    const { session } = setupPicker();
    expect(await session.pickAndOpen()).toBe('cancelled');
    expect(session.tabs()).toEqual([]);
  });

  it('FIL-001 a picker failure is reported as failed', async () => {
    const { session, files } = setupPicker();
    files.pickPdfs = () => Promise.resolve({ ok: false, error: 'denied' });
    expect(await session.pickAndOpen()).toBe('failed');
  });

  it('FIL-026 reopening a recent file opens it', async () => {
    const { session, files } = setupPicker();
    const opened = file('r.pdf');
    files.reopen = () => Promise.resolve({ ok: true, value: opened });
    expect(await session.reopenRecent(opened.ref)).toBe('opened');
    expect(session.tabs().map((t) => t.name)).toEqual(['r.pdf']);
  });

  for (const error of ['not-found', 'denied', 'needs-user-gesture'] as const) {
    it(`FIL-026 ${error} marks the recent file so the next tap offers the picker`, async () => {
      const { session, files } = setupPicker();
      const lost = file('lost.pdf').ref;
      files.reopen = () => Promise.resolve({ ok: false, error });
      expect(await session.reopenRecent(lost)).toBe('repick');
      expect(session.repickIds().has(lost.id)).toBe(true);
      expect(session.tabs()).toEqual([]);
    });
  }

  it('FIL-026 the second tap runs the picker, replaces the old recent entry and clears the mark', async () => {
    const { session, files, preferences } = setupPicker();
    const old = file('lost.pdf').ref;
    await preferences.addRecent(old);
    files.reopen = () => Promise.resolve({ ok: false, error: 'not-found' });
    await session.reopenRecent(old);
    const fresh = file('lost2.pdf');
    files.pickPdfs = () => Promise.resolve({ ok: true, value: [fresh] });
    expect(await session.reopenRecent(old)).toBe('opened');
    await preferences.ready;
    expect(session.repickIds().has(old.id)).toBe(false);
    expect(preferences.recentFiles().map((r) => r.name)).toEqual(['lost2.pdf']);
    expect(session.tabs().map((t) => t.name)).toEqual(['lost2.pdf']);
  });

  it('FIL-055 tabs expose the marker flags of their document', async () => {
    const { session } = setupPicker();
    await session.openFiles([file('a.pdf')]);
    expect(session.tabs()[0]).toMatchObject({ unsaved: false, saveFailed: false, readOnly: false, needsReopen: false });
  });

  const STROKE = { id: 's1', pageIndex: 0, points: [{ x: 1, y: 1 }], color: '#000000', widthPt: 1, opacity: 1, multiply: false };

  it('FIL-057 a file opened non-writable makes a read-only tab', async () => {
    const { session } = setup();
    await session.openFiles([{ ...file('a.pdf'), writable: false }]);
    expect(session.tabs()[0]?.readOnly).toBe(true);
  });

  it('SAV-009 switching tabs saves the tab being left', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf'), file('b.pdf')]);
    await settle();
    const [a, b] = session.tabs();
    session.setActive(a?.id ?? '');
    session.activeDocument()?.addStroke(STROKE);
    expect(session.tabs()[0]?.unsaved).toBe(true);
    session.setActive(b?.id ?? '');
    await settle();
    expect(session.tabs()[0]?.unsaved).toBe(false);
  });

  it('SAV-009 pausing the app saves every dirty tab', async () => {
    const { session, lifecycle } = setup();
    await session.openFiles([file('a.pdf')]);
    await settle();
    session.activeDocument()?.addStroke(STROKE);
    expect(session.tabs()[0]?.unsaved).toBe(true);
    lifecycle.pause();
    await settle();
    expect(session.tabs()[0]?.unsaved).toBe(false);
  });

  describe('saving (M15 S3)', () => {
    it('FIL-006 closing a tab with unsaved changes saves first and then closes it', async () => {
      const { session, files } = setup();
      await session.openFiles([file('a.pdf')]);
      await settle();
      const id = session.activeTabId() ?? '';
      session.activeDocument()?.addStroke(STROKE);
      expect(await session.closeTab(id)).toBe(true);
      expect(files.write).toHaveBeenCalledTimes(1);
      expect(session.tabs()).toEqual([]);
    });

    it('FIL-006 a failed save keeps the tab open with the error icon', async () => {
      const { session, files } = setup();
      files.write.mockResolvedValue(err('write-failed'));
      await session.openFiles([file('a.pdf')]);
      await settle();
      session.activeDocument()?.addStroke(STROKE);
      expect(await session.closeTab(session.activeTabId() ?? '')).toBe(false);
      expect(session.tabs()).toHaveLength(1);
      expect(session.tabs()[0]).toMatchObject({ saveFailed: true });
      expect(session.activeDocument()?.strokes()).toHaveLength(1);
    });

    it('FIL-057 a read-only tab closes without writing', async () => {
      const { session, files } = setup();
      await session.openFiles([{ ...file('a.pdf'), writable: false }]);
      await settle();
      session.activeDocument()?.addStroke(STROKE);
      // FIL-049: closing would lose the stroke, so the user is asked
      expect(await session.closeTab(session.activeTabId() ?? '')).toBe(false);
      const prompts = TestBed.inject(FilePrompts);
      expect(prompts.current()?.kind).toBe('close');
      await session.answerClose(prompts.current() as FilePrompt & { kind: 'close' }, 'discard');
      expect(session.tabs()).toHaveLength(0);
      expect(files.write).not.toHaveBeenCalled();
    });

    it('FIL-057 a write that is denied turns the tab read-only and never retries by itself', async () => {
      const { session, files, clock } = setup();
      files.write.mockResolvedValue(err('denied'));
      await session.openFiles([file('a.pdf')]);
      await settle();
      session.activeDocument()?.addStroke(STROKE);
      clock.advance(TUNABLES.saving.autosaveIdleMs);
      await settle();
      expect(session.tabs()[0]).toMatchObject({ readOnly: true, unsaved: true, saveFailed: false });
      clock.advance(TUNABLES.saving.autosaveIdleMs * 5);
      await settle();
      expect(files.write).toHaveBeenCalledTimes(1);
    });

    it('FIL-037 PLT-010 without a file chooser "save as new file" downloads a copy of writable and read-only files and keeps the changes unsaved', async () => {
      const { session, files } = setup();
      files.createFile.mockResolvedValue(err('unsupported'));
      await session.openFiles([file('a.pdf'), { ...file('b.pdf'), writable: false }]);
      await settle();
      session.activeDocument()?.addStroke(STROKE);
      expect(await session.saveAsNewFile()).toBe('copied');
      expect(files.saveCopy).toHaveBeenLastCalledWith('b (annotated).pdf', expect.any(Uint8Array));
      expect(await session.saveAsNewFile(session.tabs()[0]!.id)).toBe('copied');
      expect(files.saveCopy).toHaveBeenLastCalledWith('a (annotated).pdf', expect.any(Uint8Array));
      expect(session.activeTab()?.unsaved).toBe(true);
    });
  });

  describe('permission to write (FIL-057)', () => {
    async function pendingPermission() {
      const ports = setup();
      ports.files.write.mockResolvedValueOnce(err('needs-user-gesture'));
      await ports.session.openFiles([file('a.pdf'), file('b.pdf')]);
      await settle();
      const [a, b] = ports.session.tabs();
      ports.session.setActive(a?.id ?? '');
      ports.session.activeDocument()?.addStroke(STROKE);
      ports.clock.advance(TUNABLES.saving.autosaveIdleMs);
      await settle();
      return { ...ports, a: a?.id ?? '', b: b?.id ?? '' };
    }

    it('FIL-057 an autosave that cannot ask for the permission leaves the tab unsaved, flagged, and does not retry', async () => {
      const { session, files, clock } = await pendingPermission();
      expect(session.tabs()[0]).toMatchObject({ needsWriteAccess: true, unsaved: true, saveFailed: false, readOnly: false });
      clock.advance(TUNABLES.saving.autosaveIdleMs * 5);
      await settle();
      expect(files.write).toHaveBeenCalledTimes(1);
    });

    it('FIL-057 selecting the tab asks for the permission inside the click and then saves', async () => {
      const { session, files, a, b } = await pendingPermission();
      session.setActive(b);
      await settle();
      session.setActive(a);
      await settle();
      expect(files.requestWriteAccess).toHaveBeenCalledTimes(1);
      expect(files.write).toHaveBeenCalledTimes(2);
      expect(session.tabs()[0]).toMatchObject({ needsWriteAccess: false, unsaved: false });
    });

    it('FIL-057 a refused permission makes the tab read-only', async () => {
      const { session, files, a } = await pendingPermission();
      files.requestWriteAccess.mockResolvedValueOnce(err('denied'));
      expect(await session.grantWriteAccess(a)).toBe(false);
      expect(session.tabs()[0]).toMatchObject({ readOnly: true, needsWriteAccess: false });
    });

    it('FIL-006 FIL-016 closing such a tab asks for the permission first and saves before it closes', async () => {
      const { session, files, a } = await pendingPermission();
      expect(await session.closeTab(a)).toBe(true);
      expect(files.requestWriteAccess).toHaveBeenCalledTimes(1);
      expect(files.write).toHaveBeenCalledTimes(2);
      expect(session.tabs().map((t) => t.id)).not.toContain(a);
    });

    it('FIL-006 closing such a tab with a refused permission keeps it open', async () => {
      const { session, files, a } = await pendingPermission();
      files.requestWriteAccess.mockResolvedValueOnce(err('denied'));
      expect(await session.closeTab(a)).toBe(false);
      expect(session.tabs().map((t) => t.id)).toContain(a);
    });
  });

  describe('reading existing data on open (M15 S4)', () => {
    const META: EmbeddedMetadata = {
      schemaVersion: 2,
      appVersion: 'v-old',
      pageCount: 2,
      detection: {
        params: { minSystemWidth: 0.5, maxSystemWidth: 1, minSystemHeight: 0, maxSystemHeight: 1, dpi: 150 },
        pages: [0, 1].map((pageIndex) => ({ pageIndex, width: 600, height: 800, state: 'done' as const, systems: [{ x: 10, y: 20, width: 500, height: 100 }] })),
      },
      marks: { ...EMPTY_SYSTEM_MARKS, jumps: [{ id: 1, from: { pageIndex: 1, system: 1 }, to: { pageIndex: 0, system: 1 }, pass: 1 }], nextJumpId: 2 },
      aspectRatio: { landscape: 1.5 },
    };
    const INK: ExistingInk[] = [
      { pageIndex: 0, annotationRef: 'nm:x', strokeId: 'x', points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], color: '#ff0000', widthPt: 2, opacity: 1 },
      { pageIndex: 1, annotationRef: 'obj:7', strokeId: null, points: [{ x: 5, y: 6 }], color: '#ffff00', widthPt: 8, opacity: 0.35 },
    ];

    async function openWith(patch: (ports: ReturnType<typeof setup>) => void, writable = true, flags: Partial<FeatureFlags> = {}) {
      const ports = setup(pausableLifecycle(), flags);
      patch(ports);
      const start = vi.spyOn(ports.detection, 'start').mockImplementation(() => undefined);
      await ports.session.openFiles([{ ...file('a.pdf'), writable }]);
      await settle();
      TestBed.tick();
      const doc = ports.session.activeDocument();
      if (!doc) {
        throw new Error('no document');
      }
      return { ...ports, start, doc };
    }

    it('SAV-005 DET-023 valid metadata is hydrated and detection is not started', async () => {
      const { doc, start } = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok(serializeMetadata(META))));
      expect(start).not.toHaveBeenCalled();
      expect(doc.positionInput().jumps).toEqual([{ id: 1, origin: 2, target: 0, pass: 1 }]);
      expect(doc.ratioOverride()).toEqual({ landscape: 1.5 });
      expect(doc.detectionComplete()).toBe(true);
      expect(doc.detection.startedOrder).toEqual([]);
    });

    it('FIL-048 a file with stored systems opens in annotation mode, one without in organization mode', async () => {
      const withSystems = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok(serializeMetadata(META))));
      expect(TestBed.inject(UiStore).mode()).toBe('annotation');
      TestBed.resetTestingModule();
      await openWith(() => undefined);
      expect(TestBed.inject(UiStore).mode()).toBe('organization');
      expect(withSystems.start).not.toHaveBeenCalled();
    });

    it('FIL-048 a mode the user chose while the file was loading stays', async () => {
      const ports = setup();
      const ui = TestBed.inject(UiStore);
      // the user picks a mode while the file is being read: detection starts at the end of that
      vi.spyOn(ports.detection, 'start').mockImplementation(() => ui.setMode('annotation'));
      await ports.session.openFiles([file('a.pdf')]);
      await settle();
      expect(ui.mode()).toBe('annotation');
    });

    it('FIL-048 a file opened while the settings are open leaves the mode alone', async () => {
      const ports = setup();
      vi.spyOn(ports.detection, 'start').mockImplementation(() => undefined);
      TestBed.inject(UiStore).setMode('settings');
      await ports.session.openFiles([file('a.pdf')]);
      await settle();
      expect(TestBed.inject(UiStore).mode()).toBe('settings');
    });

    it('EDN-018 without the switch the app data is not read and detection runs; ink, texts and stamps of the file still load', async () => {
      const note = { id: 't', pageIndex: 0, at: { x: 1, y: 2 }, text: 'rit.', sizePt: 14, color: '#000000', rotate: 0 as const };
      const stamp = { id: 'st', pageIndex: 0, at: { x: 1, y: 2 }, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0 as const };
      const { writer, start, doc } = await openWith(
        ({ writer: w }) => {
          w.readEmbeddedJson.mockResolvedValue(ok(serializeMetadata(META)));
          w.listAnnotations.mockResolvedValue(
            ok({ ink: INK, texts: [{ annotationRef: 'nm:t', note }], stamps: [{ annotationRef: 'nm:st', note: stamp }] }),
          );
        },
        false,
        { readMetadata: false },
      );
      expect(writer.readEmbeddedJson).not.toHaveBeenCalled();
      expect(start).toHaveBeenCalledTimes(1);
      expect(doc.positionInput().jumps).toEqual([]);
      expect(doc.ratioOverride()).not.toEqual(META.aspectRatio);
      expect(doc.strokes().map((s) => s.id)).toEqual(['x', 'obj:7']);
      expect(doc.texts()).toEqual([note]);
      expect(doc.stamps()).toEqual([stamp]);
      expect(doc.unsaved()).toBe(false);
    });

    it('DET-023 a file without embedded data is detected as usual', async () => {
      const { start, doc } = await openWith(() => undefined);
      expect(start).toHaveBeenCalledTimes(1);
      expect(doc.positionInput().jumps).toEqual([]);
    });

    it('SAV-002 invalid embedded data is ignored and detection runs', async () => {
      const { start, doc } = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok('{"schemaVersion":1}')));
      expect(start).toHaveBeenCalledTimes(1);
      expect(doc.positionInput().jumps).toEqual([]);
    });

    it('SAV-005 embedded data for another page count is ignored and detection runs', async () => {
      const other = serializeMetadata({ ...META, pageCount: 3, detection: null });
      const { start, doc } = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok(other)));
      expect(start).toHaveBeenCalledTimes(1);
      expect(doc.positionInput().jumps).toEqual([]);
    });

    it('SAV-002 a failing read counts as no data', async () => {
      const { start } = await openWith(({ writer }) => {
        writer.readEmbeddedJson.mockResolvedValue(err('invalid-pdf'));
        writer.listAnnotations.mockResolvedValue(err('invalid-pdf'));
      });
      expect(start).toHaveBeenCalledTimes(1);
    });

    it('SAV-003 metadata of a newer version is never overwritten, the ink still is saved', async () => {
      const { session, writer, start, doc } = await openWith(({ writer: w }) =>
        // the writer always writes the current version, so the newer one is made from its text
        w.readEmbeddedJson.mockResolvedValue(ok(serializeMetadata(META).replace('"schemaVersion":3', '"schemaVersion":4'))),
      );
      expect(start).toHaveBeenCalledTimes(1);
      doc.addStroke({ id: 'n', pageIndex: 0, points: [{ x: 1, y: 1 }], color: '#000000', widthPt: 1, opacity: 1, multiply: false });
      expect(await session.closeTab(session.activeTabId() ?? '')).toBe(true);
      const edits = writer.apply.mock.calls.at(-1)?.[1];
      expect(edits?.embeddedJson).toBeNull();
      expect(edits?.addInk).toHaveLength(1);
    });

    it('SAV-006 ANN-005 ink of the file is loaded as saved strokes without undo step or dirty mark', async () => {
      const { doc, files, clock } = await openWith(({ writer }) => writer.listAnnotations.mockResolvedValue(ok({ ink: INK, texts: [], stamps: [] })));
      expect(doc.strokes().map((s) => [s.id, s.multiply])).toEqual([['x', false], ['obj:7', true]]);
      expect(doc.canUndo()).toBe(false);
      expect(doc.unsaved()).toBe(false);
      clock.advance(TUNABLES.saving.autosaveIdleMs * 2);
      await settle();
      expect(files.write).not.toHaveBeenCalled();
    });

    it('ANN-005 erasing ink made by another app removes it from the file by its own reference', async () => {
      const { session, writer, doc } = await openWith(({ writer: w }) => w.listAnnotations.mockResolvedValue(ok({ ink: INK, texts: [], stamps: [] })));
      doc.eraseStrokes(doc.strokes().filter((s) => s.id === 'obj:7'));
      expect(await session.closeTab(session.activeTabId() ?? '')).toBe(true);
      const edits = writer.apply.mock.calls.at(-1)?.[1];
      expect(edits?.addInk).toEqual([]);
      expect(edits?.removeInk).toEqual([{ pageIndex: 1, annotationRef: 'obj:7' }]);
    });

    it('SAV-018 texts of the file are loaded without undo step or dirty mark', async () => {
      const note = { id: 't', pageIndex: 0, at: { x: 1, y: 2 }, text: 'rit.', sizePt: 14, color: '#000000', rotate: 0 as const };
      const { doc } = await openWith(({ writer }) =>
        writer.listAnnotations.mockResolvedValue(ok({ ink: [], texts: [{ annotationRef: 'nm:t', note }], stamps: [] })),
      );
      expect(doc.texts()).toEqual([note]);
      expect(doc.canUndo()).toBe(false);
      expect(doc.unsaved()).toBe(false);
    });

    it('ANN-041 SAV-009 a text still being written is saved when the file is closed', async () => {
      const { session, writer, doc } = await openWith(() => undefined);
      const edit = TestBed.inject(TextEditStore);
      edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, newDraft({ pageIndex: 0, at: { x: 1, y: 2 }, sizePt: 14, color: '#000000', rotate: 0 }));
      edit.type('fine');
      expect(await session.closeTab(session.activeTabId() ?? '')).toBe(true);
      expect(writer.apply.mock.calls.at(-1)?.[1].addText?.map((t) => t.text)).toEqual(['fine']);
    });

    it('SAV-005 opening a file with embedded data is not an edit', async () => {
      const { files, clock, doc } = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok(serializeMetadata(META))));
      TestBed.tick();
      clock.advance(TUNABLES.saving.autosaveIdleMs * 2);
      await settle();
      expect(doc.unsaved()).toBe(false);
      expect(files.write).not.toHaveBeenCalled();
    });

    it('SAV-012 detection completing on a writable file without embedded detection writes it once', async () => {
      const { doc, files, clock } = await openWith(() => undefined);
      doc.detection.reset(2);
      TestBed.tick();
      doc.detection.finish(0, 'done', { pageIndex: 0, width: 600, height: 800, systems: [] });
      doc.detection.finish(1, 'done', { pageIndex: 1, width: 600, height: 800, systems: [] });
      TestBed.tick();
      clock.advance(TUNABLES.saving.autosaveIdleMs);
      await settle();
      expect(files.write).toHaveBeenCalledTimes(1);
      clock.advance(TUNABLES.saving.autosaveIdleMs * 5);
      await settle();
      expect(files.write).toHaveBeenCalledTimes(1);
    });

    it('SAV-012 a read-only file is never written when its detection completes', async () => {
      const { doc, files, clock } = await openWith(() => undefined, false);
      doc.detection.reset(1);
      TestBed.tick();
      doc.detection.finish(0, 'done', { pageIndex: 0, width: 600, height: 800, systems: [] });
      TestBed.tick();
      clock.advance(TUNABLES.saving.autosaveIdleMs * 2);
      await settle();
      expect(files.write).not.toHaveBeenCalled();
    });

    it('SAV-014 switching tabs never loses unsaved ink, and a failed save keeps it too', async () => {
      const { session, files } = setup();
      files.write.mockResolvedValue(err('write-failed'));
      await session.openFiles([file('a.pdf'), file('b.pdf')]);
      await settle();
      const [a, b] = session.tabs();
      session.setActive(a?.id ?? '');
      session.activeDocument()?.addStroke(STROKE);
      session.setActive(b?.id ?? '');
      await settle();
      session.setActive(a?.id ?? '');
      expect(session.activeDocument()?.strokes().map((s) => s.id)).toEqual(['s1']);
      expect(session.tabs()[0]).toMatchObject({ saveFailed: true });
    });

    const V1_MARKS = { jumps: [{ id: 1, origin: 2, target: 0, pass: 1 }], breaks: [], stops: [], nextJumpId: 2 };
    const MIGRATED_JUMP = { id: 1, from: { pageIndex: 1, system: 1 }, to: { pageIndex: 0, system: 1 }, pass: 1 };

    it('SAV-003 SAV-016 a schema 1 file with its detection opens migrated, runs no detection and is not written', async () => {
      const text = schema1Text({ pageCount: 2, detection: { level: 'standard', pages: META.detection!.pages }, marks: V1_MARKS });
      const { doc, start, files, clock } = await openWith(({ writer }) => writer.readEmbeddedJson.mockResolvedValue(ok(text)));
      expect(start).not.toHaveBeenCalled();
      expect(doc.systemMarks().jumps).toStrictEqual([MIGRATED_JUMP]);
      TestBed.tick();
      clock.advance(TUNABLES.saving.autosaveIdleMs * 2);
      await settle();
      expect(files.write).not.toHaveBeenCalled();
    });

    it('SAV-016 SAV-017 a schema 1 file without detection is detected, then written in schema 2', async () => {
      const text = schema1Text({ pageCount: 2, detection: null, marks: V1_MARKS });
      const { doc, start, files, clock, writer } = await openWith(({ writer: w }) => w.readEmbeddedJson.mockResolvedValue(ok(text)));
      expect(start).toHaveBeenCalledTimes(1);
      expect(doc.marksPending()).toBe(true);
      doc.detection.reset(2);
      TestBed.tick();
      for (const page of META.detection?.pages ?? []) {
        doc.detection.finish(page.pageIndex, 'done', { ...page, systems: [...page.systems] });
      }
      TestBed.tick();
      clock.advance(TUNABLES.saving.autosaveIdleMs);
      await settle();
      expect(files.write).toHaveBeenCalledTimes(1);
      const written = JSON.parse(writer.apply.mock.calls.at(-1)?.[1].embeddedJson ?? '{}') as { schemaVersion: number; marks: { jumps: unknown[] } };
      expect(written.schemaVersion).toBe(3);
      expect(written.marks.jumps).toEqual([MIGRATED_JUMP]);
    });

    it('SAV-005 closing a tab while its data is read starts no detection', async () => {
      const ports = setup();
      let release: (value: ReturnType<typeof ok<null>>) => void = () => undefined;
      ports.writer.readEmbeddedJson.mockImplementation(() => new Promise((resolve) => (release = resolve as typeof release)));
      const start = vi.spyOn(ports.detection, 'start').mockImplementation(() => undefined);
      await ports.session.openFiles([file('a.pdf')]);
      await settle();
      await ports.session.closeTab(ports.session.activeTabId() ?? '');
      release(ok(null));
      await settle();
      expect(start).not.toHaveBeenCalled();
    });
  });
});

describe('SessionStore: rendered data of inactive files (V2-M6 S3)', () => {
  it('NFR-020 switching, opening and closing release the file that stops being current, once, and never the current one', async () => {
    const { session } = setup();
    await session.openFiles([file('a.pdf')]);
    await settle();
    TestBed.tick();
    const documents = () => session.sessionEntries().map((entry) => entry.document);
    const a = documents()[0]!;
    const released = vi.spyOn(a, 'releaseRendered');
    expect(a.shown).toBe(true);
    await session.openFiles([file('b.pdf')]); // opening
    await settle();
    TestBed.tick();
    expect(a.shown).toBe(false);
    expect(released).toHaveBeenCalledTimes(1);
    const b = documents()[1]!;
    const releasedB = vi.spyOn(b, 'releaseRendered');
    session.setActive(session.tabs()[0]!.id); // switching
    TestBed.tick();
    expect([a.shown, b.shown]).toEqual([true, false]);
    expect(releasedB).toHaveBeenCalledTimes(1);
    expect(released).toHaveBeenCalledTimes(1);
    await session.closeTab(session.activeTabId()!); // closing: the neighbor is current
    TestBed.tick();
    expect(b.shown).toBe(true);
    expect(releasedB).toHaveBeenCalledTimes(1);
  });

  it('FIL-031 NFR-020 thirty open files all stay open, in order, and only the current one keeps rendered data', async () => {
    const { session, bitmaps } = setup();
    const names = Array.from({ length: 30 }, (_, i) => `score-${i}.pdf`);
    for (const name of names) {
      await session.openFiles([file(name)]);
      await settle();
      bitmaps.set(`${session.activeTabId()}|page`, fakeBitmap());
      TestBed.tick();
    }
    expect(session.tabs().map((tab) => tab.name)).toEqual(names);
    const rendered = session.renderedBytes();
    expect(rendered.filter((entry) => !entry.active).every((entry) => entry.cacheBytes === 0)).toBe(true);
    expect(rendered.find((entry) => entry.active)!.cacheBytes).toBeGreaterThan(0);
  });

  it('SAV-018 ANN-041 a pause confirms a typed text and saves it; stamps of the file are loaded as saved ones', async () => {
    const lifecycle = pausableLifecycle();
    const { session, writer } = setup(lifecycle);
    const stamp = { id: 'st', pageIndex: 0, at: { x: 1, y: 2 }, symbol: 'p', sizePt: 20, color: '#000000', rotate: 0 as const };
    writer.listAnnotations.mockResolvedValue(ok({ ink: [], texts: [], stamps: [{ annotationRef: 'nm:st', note: stamp }] }));
    await session.openFiles([file('a.pdf')]);
    await settle();
    const doc = session.activeDocument()!;
    expect(doc.stamps()).toEqual([stamp]);
    expect(doc.canUndo()).toBe(false);
    const edit = TestBed.inject(TextEditStore);
    edit.open(doc, { pageIndex: 0, dx: 0, dy: 0 }, newDraft({ pageIndex: 0, at: { x: 1, y: 2 }, sizePt: 14, color: '#000000', rotate: 0 }));
    edit.type('poco');
    lifecycle.pause();
    expect(edit.editing()).toBe(false);
    await settle();
    expect(writer.apply.mock.calls.at(-1)?.[1].addText?.map((t) => t.text)).toEqual(['poco']);
    expect(writer.apply.mock.calls.at(-1)?.[1].addStamp).toEqual([]);
  });
});
