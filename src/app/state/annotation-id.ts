let idCounter = 0;

/** The id of a new stroke or text; it becomes the annotation's name in the file (/NM). */
export function newAnnotationId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${++idCounter}-${Math.random()}`;
}
