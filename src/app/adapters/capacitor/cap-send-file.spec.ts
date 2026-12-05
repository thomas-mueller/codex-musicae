import { vi } from 'vitest';

import { CapSendFile } from './cap-send-file';
import { fakeDocumentAccess } from './fake-document-access';

const CHUNK = 4;
const bytes = Uint8Array.from({ length: 10 }, (_, i) => i + 1);

function setup() {
  const plugin = fakeDocumentAccess();
  return { plugin, sender: new CapSendFile(plugin, CHUNK) };
}

describe('CapSendFile', () => {
  it('EXP-008 EXP-009 writes the bytes in chunks and opens the sheet under the given name with the save entry', async () => {
    const { plugin, sender } = setup();
    expect(await sender.send('score.pdf', bytes, 'Save to device')).toEqual({ ok: true, value: undefined });
    expect(plugin.calls).toEqual(['openShare', 'writeChunk', 'writeChunk', 'writeChunk', 'commitShare']);
    expect(plugin.shared).toEqual({ name: 'score.pdf', bytes, saveLabel: 'Save to device' });
    expect(plugin.files.size).toBe(0);
  });

  it('EXP-009 a failure is a typed error and the half-written file is dropped', async () => {
    const { plugin, sender } = setup();
    plugin.fail.set('commitShare', 'write-failed');
    expect(await sender.send('score.pdf', bytes, 'Save')).toEqual({ ok: false, error: 'send-failed' });
    expect(plugin.calls.at(-1)).toBe('abortWrite');
  });

  it('EXP-009 a sheet that cannot be started at all is a typed error', async () => {
    const { plugin, sender } = setup();
    plugin.fail.set('openShare', 'write-failed');
    expect(await sender.send('score.pdf', bytes, 'Save')).toEqual({ ok: false, error: 'send-failed' });
    expect(plugin.calls).toEqual(['openShare']);
  });

  it('EXP-009 a failed save to the device reaches the listener', () => {
    const { plugin, sender } = setup();
    const listener = vi.fn();
    sender.onFailure(listener);
    plugin.emitSendFailed();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
