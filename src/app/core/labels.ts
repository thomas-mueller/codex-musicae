/**
 * core/labels — the automatic label of a mark, with the page numbers of the systems it names, and the user text after it.
 * Requirements: MRK-011, MRK-012, MRK-051, MRK-052.
 */

/** The separators; the caller passes them in (they live in tunables). */
export interface LabelFormat {
  /** Between the number before and the number after a jump. */
  readonly jumpArrow: string;
  /** Directly before a pass number. */
  readonly passPrefix: string;
  /** Between the number before and the number after a slide break. */
  readonly breakSeparator: string;
  /** Before a page number ("p." in English); the translation layer gives it, as the core has no language. */
  readonly pagePrefix: string;
  /** Where there is no page: start or end of the order, or a mark that is never reached. */
  readonly unknown: string;
}

/** A place in another file: its name and the page there; null = a system there that is never played (a jump seen where it arrives). */
export interface OtherPlace {
  readonly file: string;
  readonly page: number | null;
}

/** The pages (1-based) of the systems played before and after a mark; null = there is none. */
interface Around {
  readonly previous: number | null;
  readonly next: number | null;
}

export type LabelInput = { readonly text?: string } & (
  | ({ readonly kind: 'jump'; readonly pass: number; readonly target?: OtherPlace } & Around)
  /** A jump of another file, seen where it arrives: its file, the page before it there, the page here. */
  | { readonly kind: 'incoming'; readonly source: OtherPlace; readonly page: number; readonly pass: number }
  | ({ readonly kind: 'break' } & Around)
  | { readonly kind: 'stop'; readonly previous: number | null }
  | { readonly kind: 'start'; readonly page: number }
  | { readonly kind: 'bookmark'; readonly page: number; readonly target?: OtherPlace }
);

/**
 * Every number is a page: "<prefix> <page>", "p. 3" in English.
 * jump      "<previous> → <next> ×<pass>"; with a target in another file the place stands instead of <next>
 * incoming  "<file name> <previous there> → <page here> ×<pass>"
 * break     "<previous> | <next>"
 * stop      "<previous>"
 * start     the page of its system; bookmark: the same, and the place it points to if any
 * place     "<file name> <page>" ("–" for a system that is never played)
 * The user text follows the automatic part, unchanged; blank text adds nothing.
 */
export function formatLabel(input: LabelInput, format: LabelFormat): string {
  const number = (value: number | null): string => (value === null ? format.unknown : `${format.pagePrefix} ${value}`);
  const place = ({ file, page }: OtherPlace): string => `${file} ${number(page)}`;
  const automatic = (): string[] => {
    switch (input.kind) {
      case 'jump': {
        const after = input.target === undefined ? number(input.next) : place(input.target);
        return [number(input.previous), format.jumpArrow, after, `${format.passPrefix}${input.pass}`];
      }
      case 'incoming':
        return [place(input.source), format.jumpArrow, number(input.page), `${format.passPrefix}${input.pass}`];
      case 'break':
        return [number(input.previous), format.breakSeparator, number(input.next)];
      case 'stop':
        return [number(input.previous)];
      case 'start':
        return [number(input.page)];
      case 'bookmark':
        return [number(input.page), ...(input.target === undefined ? [] : [place(input.target)])];
    }
  };
  const { text } = input;
  return [...automatic(), ...(text === undefined || text.trim() === '' ? [] : [text])].join(' ');
}
