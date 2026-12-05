import { TUNABLES } from '../../../config/tunables';
import { err, ok } from '../../ports/result';
import type { Result } from '../../ports/result';
import type { SendError, SendFile } from '../../ports/send-file';
import { encodeBase64 } from './base64';
import { DocumentAccess } from './document-access-plugin';
import type { DocumentAccessApi } from './document-access-plugin';

/**
 * EXP-008, EXP-009 on Android: the native `DocumentAccessPlugin` collects the chunks in its cache folder and opens the share
 * sheet with the app's "Save to device" entry.
 * UNVERIFIED(device): the native side can only be tested on a device (docs/device-checklist.md).
 */
export class CapSendFile implements SendFile {
  constructor(
    private readonly plugin: DocumentAccessApi = DocumentAccess,
    private readonly chunkBytes: number = TUNABLES.resources.fileChunkBytes,
  ) {}

  async send(name: string, bytes: Uint8Array, saveLabel: string): Promise<Result<void, SendError>> {
    let handle: string | null = null;
    try {
      handle = (await this.plugin.openShare({ name })).handle;
      for (let offset = 0; offset < bytes.length; offset += this.chunkBytes) {
        await this.plugin.writeChunk({ handle, data: encodeBase64(bytes.subarray(offset, offset + this.chunkBytes)) });
      }
      await this.plugin.commitShare({ handle, saveLabel });
      return ok(undefined);
    } catch {
      if (handle !== null) {
        await this.plugin.abortWrite({ handle }).catch(() => undefined);
      }
      return err('send-failed');
    }
  }

  onFailure(listener: () => void): void {
    void this.plugin.addListener('sendFailed', listener);
  }
}
