import { registerPlugin } from '@capacitor/core';

/** A file reference as the native plugin describes it. */
export interface NativeFile {
  readonly id: string;
  readonly name: string;
  readonly size?: number;
  readonly lastModified?: number;
  readonly writable: boolean;
}

/**
 * The native `DocumentAccessPlugin` (android/app/src/main/java/app/web/codexmusicae/DocumentAccessPlugin.java, ios/App/App/DocumentAccessPlugin.swift).
 * Rejections carry a `code` equal to a `FileAccessError` value.
 */
export interface DocumentAccessApi {
  /** An empty list means the user cancelled. */
  pickDocuments(options: { multiple: boolean }): Promise<{ files: NativeFile[] }>;
  openRead(options: { id: string }): Promise<{ handle: string; size: number; writable: boolean }>;
  /** `data` is base64 and may be shorter than `length` at the end of the file. */
  readChunk(options: { handle: string; offset: number; length: number }): Promise<{ data: string }>;
  closeRead(options: { handle: string }): Promise<void>;
  openWrite(options: { id: string }): Promise<{ handle: string }>;
  writeChunk(options: { handle: string; data: string }): Promise<void>;
  /** Copies the temp file over the target in one native loop (LIM-011). */
  commitWrite(options: { handle: string }): Promise<void>;
  abortWrite(options: { handle: string }): Promise<void>;
  /** A new file in the cache folder for sharing, filled with `writeChunk`; older ones are removed (EXP-008). */
  openShare(options: { name: string }): Promise<{ handle: string }>;
  /** Opens the share sheet with that file; `saveLabel` names the "save to device" entry (EXP-009). */
  commitShare(options: { handle: string; saveLabel: string }): Promise<void>;
  /** No `id` means the user cancelled. Read and write access to the new document is kept; `name` is its file name. */
  createDocument(options: { name: string }): Promise<{ id?: string; name?: string }>;
  isPersisted(options: { id: string }): Promise<{ persisted: boolean }>;
  forget(options: { id: string }): Promise<void>;
  /** EDN-005: forgets every stored reference, except those of files still queued by an intent. */
  forgetStored(): Promise<void>;
  /** Files queued by VIEW and SEND intents (iOS: opened URLs); the queue is emptied. */
  getPendingIncoming(): Promise<{ files: NativeFile[] }>;
  /** Fires when an intent queued a file; the listener answers with `getPendingIncoming`. */
  addListener(event: 'incomingFile', listener: () => void): Promise<{ remove(): Promise<void> }>;
  /** Fires when saving a shared file to the device failed. */
  addListener(event: 'sendFailed', listener: () => void): Promise<{ remove(): Promise<void> }>;
}

export const DocumentAccess = registerPlugin<DocumentAccessApi>('DocumentAccess');
