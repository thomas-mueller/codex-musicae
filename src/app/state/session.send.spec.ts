import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ALL_FEATURES_ON, provideTestPorts } from '../../testing/provide-test-ports';
import { FEATURE_FLAGS } from '../ports/feature-flags';
import type { FeatureFlags } from '../ports/feature-flags';
import { FILE_ACCESS } from '../ports/file-access';
import { PDF_WRITER } from '../ports/pdf-writer';
import { err, ok } from '../ports/result';
import type { Result } from '../ports/result';
import { SEND_FILE } from '../ports/send-file';
import type { SendError, SendFile } from '../ports/send-file';
import { SessionStore } from './session.store';
import type { FakePdfWriter, fakeFileAccess } from './testing/fake-ports';

const SENT = new Uint8Array([9, 9, 9]);
const STROKE = { id: 's', pageIndex: 0, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }], color: '#ff0000', widthPt: 2, opacity: 1, multiply: false };

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function fakeSender() {
  let failed: () => void = () => undefined;
  const send = vi.fn<SendFile['send']>(() => Promise.resolve(ok(undefined)));
  return { send, onFailure: (listener: () => void) => (failed = listener), failLater: () => failed() };
}

async function setup(options: { flags?: Partial<FeatureFlags>; sender?: boolean; writable?: boolean } = {}) {
  const sender = fakeSender();
  TestBed.configureTestingModule({
    providers: [
      provideTestPorts(),
      { provide: FEATURE_FLAGS, useValue: { ...ALL_FEATURES_ON, ...options.flags } },
      ...(options.sender === false ? [] : [{ provide: SEND_FILE, useValue: sender }]),
    ],
  });
  const writer = TestBed.inject(PDF_WRITER) as FakePdfWriter;
  writer.apply.mockImplementation(() => Promise.resolve(ok(SENT)));
  const files = TestBed.inject(FILE_ACCESS) as ReturnType<typeof fakeFileAccess>;
  const session = TestBed.inject(SessionStore);
  const open = async () => {
    await session.openFiles([{ ref: { id: 'a', name: 'My score.pdf' }, bytes: new Uint8Array([1]), writable: options.writable ?? true }]);
    await settle();
    TestBed.tick();
    return session.activeTabId()!;
  };
  return { session, sender, writer, files, open };
}

describe('SessionStore: send to (V2-M15)', () => {
  it('EXP-007 EXP-008 sends the current state under the file’s own name and neither writes nor marks it saved', async () => {
    const { session, sender, writer, files, open } = await setup();
    const id = await open();
    const doc = session.activeDocument()!;
    doc.addStroke(STROKE);
    TestBed.tick();
    expect(session.sendState(id)).toBe('ready');
    await session.send(id, 'Save to device');
    expect(writer.apply.mock.calls.at(-1)?.[1].addInk.map((ink) => ink.strokeId)).toEqual(['s']);
    expect(sender.send).toHaveBeenCalledWith('My score.pdf', SENT, 'Save to device');
    expect(doc.unsaved()).toBe(true);
    expect(files.write).not.toHaveBeenCalled();
    expect(files.createFile).not.toHaveBeenCalled();
    expect(files.saveCopy).not.toHaveBeenCalled();
    expect(session.sendState(id)).toBe('ready');
  });

  it('EXP-008 a file that cannot be written is sent with its notes too', async () => {
    const { session, sender, writer, open } = await setup({ writable: false });
    const id = await open();
    session.activeDocument()!.addStroke(STROKE);
    await session.send(id, 'Save');
    expect(writer.apply.mock.calls.at(-1)?.[1].addInk).toHaveLength(1);
    expect(sender.send).toHaveBeenCalledTimes(1);
  });

  it('EXP-008 nothing is sent before the file’s own data has been read', async () => {
    const { session, sender, writer, open } = await setup();
    let answer: (value: Result<null, never>) => void = () => undefined;
    writer.readEmbeddedJson.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const id = await open();
    expect(session.sendState(id)).toBe('unavailable');
    await session.send(id, 'Save');
    expect(sender.send).not.toHaveBeenCalled();
    answer(ok(null));
    await settle();
    expect(session.sendState(id)).toBe('ready');
  });

  it('EXP-004 EDN-001 without the switch nothing can be sent and the port is never called', async () => {
    const { session, sender, open } = await setup({ flags: { sendTo: false } });
    const id = await open();
    expect(session.sendState(id)).toBe('unavailable');
    await session.send(id, 'Save');
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('EXP-005 without a way to send, as in a browser, nothing happens and nothing is downloaded', async () => {
    const { session, files, open } = await setup({ sender: false });
    const id = await open();
    expect(session.sendState(id)).toBe('unavailable');
    await session.send(id, 'Save');
    expect(files.saveCopy).not.toHaveBeenCalled();
  });

  it('EXP-009 one send at a time; a failure, also a later one, shows until the next try', async () => {
    const { session, sender, open } = await setup();
    const id = await open();
    let answer: (value: Result<void, SendError>) => void = () => undefined;
    sender.send.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const first = session.send(id, 'Save');
    await settle();
    expect(session.sendState(id)).toBe('sending');
    await session.send(id, 'Save');
    expect(sender.send).toHaveBeenCalledTimes(1);
    answer(err('send-failed'));
    await first;
    expect(session.sendState(id)).toBe('failed');
    await session.send(id, 'Save');
    expect(session.sendState(id)).toBe('ready');
    sender.failLater();
    expect(session.sendState(id)).toBe('failed');
  });
});
