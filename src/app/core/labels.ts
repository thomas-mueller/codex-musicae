/**
 * core/labels — the automatic label of a mark, with playing-order numbers as shown on the systems, and the user text after it.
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
  /** Between the numbers of a system that is played more than once. */
  readonly numberSeparator: string;
  /** Where there is no number: start or end of the order, or a mark that is never reached. */
  readonly unknown: string;
}

/** A place in another file: its name and, while that file is open, the playing-order numbers of the system there. */
export interface OtherPlace {
  readonly file: string;
  readonly numbers: readonly number[] | null;
}

/** The numbers of the systems played before and after a mark; null = there is none. */
interface Around {
  readonly previous: number | null;
  readonly next: number | null;
}

export type LabelInput = { readonly text?: string } & (
  | ({ readonly kind: 'jump'; readonly pass: number; readonly target?: OtherPlace } & Around)
  /** A jump of another file, seen where it arrives: its file, the number before it there, the numbers here. */
  | { readonly kind: 'incoming'; readonly source: OtherPlace; readonly numbers: readonly number[]; readonly pass: number }
  | ({ readonly kind: 'break' } & Around)
  | { readonly kind: 'stop'; readonly previous: number | null }
  | { readonly kind: 'start'; readonly numbers: readonly number[] }
  | { readonly kind: 'bookmark'; readonly numbers: readonly number[]; readonly target?: OtherPlace }
);

/**
 * jump      "<previous> → <next> ×<pass>"; with a target in another file the place stands instead of <next>
 * incoming  "<file name> <previous there> → <numbers here> ×<pass>"
 * break     "<previous> | <next>"
 * stop      "<previous>"
 * start     the numbers of its system, "–" if it is never played; bookmark: the same, and the place it points to if any
 * place     "<file name>", followed by its numbers while the file is open ("–" for a system that is never played)
 * The user text follows the automatic part, unchanged; blank text adds nothing.
 */
export function formatLabel(input: LabelInput, format: LabelFormat): string {
  const number = (value: number | null): string => (value === null ? format.unknown : String(value));
  const all = (numbers: readonly number[]): string => (numbers.length === 0 ? format.unknown : numbers.join(format.numberSeparator));
  const place = ({ file, numbers }: OtherPlace): string => (numbers === null ? file : `${file} ${all(numbers)}`);
  const automatic = (): string[] => {
    switch (input.kind) {
      case 'jump': {
        const after = input.target === undefined ? number(input.next) : place(input.target);
        return [number(input.previous), format.jumpArrow, after, `${format.passPrefix}${input.pass}`];
      }
      case 'incoming':
        return [place(input.source), format.jumpArrow, all(input.numbers), `${format.passPrefix}${input.pass}`];
      case 'break':
        return [number(input.previous), format.breakSeparator, number(input.next)];
      case 'stop':
        return [number(input.previous)];
      case 'start':
        return [all(input.numbers)];
      case 'bookmark':
        return [all(input.numbers), ...(input.target === undefined ? [] : [place(input.target)])];
    }
  };
  const { text } = input;
  return [...automatic(), ...(text === undefined || text.trim() === '' ? [] : [text])].join(' ');
}
