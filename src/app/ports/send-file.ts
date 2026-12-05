/**
 * Port SendFile (V2-M15, EXP-008, EXP-009): hands the document to the system share sheet, which also offers saving it as a
 * local file. There is no web implementation: the web build does not provide the token and features inject it as optional.
 */
import { InjectionToken } from '@angular/core';
import type { Result } from './result';

export type SendError = 'send-failed';

export interface SendFile {
  /** Opens the share sheet with `bytes` under `name`; `saveLabel` names the app's own save entry. A closed sheet is no error. */
  send(name: string, bytes: Uint8Array, saveLabel: string): Promise<Result<void, SendError>>;
  /** `listener` runs when saving the file from the sheet failed, which happens after `send` has answered. */
  onFailure(listener: () => void): void;
}

export const SEND_FILE = new InjectionToken<SendFile>('SendFile');
