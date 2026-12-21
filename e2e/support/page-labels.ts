import { readFileSync } from 'node:fs';

import { generatePlayingOrder } from '../../src/app/core/playing-order';
import type { PositionInput } from '../../src/app/core/mark-positions';
import { TUNABLES } from '../../src/config/tunables';
import { SCORE_SYSTEMS, SCORE_SYSTEMS_PER_PAGE } from './score';

const en = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8')) as { mark: { page: string } };

/** MRK-051: the text of a page number in a mark label ("p. 3"), from the translation file. */
export const pageText = (page: number): string => `${en.mark.page} ${page}`;

/** The page (1-based) of the system with this print index; pages without systems count. */
export function pageOfSystem(system: number): number {
  let before = 0;
  for (const [index, count] of SCORE_SYSTEMS_PER_PAGE.entries()) {
    before += count;
    if (system <= before) {
      return index + 1;
    }
  }
  throw new Error(`system ${system} is not in the score`);
}

/**
 * MRK-051: the text a label gives for a playing-order number (as `markPositions` returns it): the page of the system played
 * at that position of the order the marks make, or the placeholder for none.
 */
export function pageLabels(input: PositionInput, startJunction = 0): (position: number | null) => string {
  const order = generatePlayingOrder({
    systemCount: SCORE_SYSTEMS,
    startJunction,
    jumps: input.jumps.map(({ origin, target, pass, exit }) => ({ origin, target, pass, ...(exit ? { exit: { jumpId: 0, to: { file: '', pageIndex: 0, system: 1 } } } : {}) })),
    stops: input.stops,
    breaks: input.breaks,
    maxLength: TUNABLES.playingOrder.maxLength,
  });
  return (position) => {
    const system = position === null ? undefined : order.entries[position - 1];
    return system === undefined ? TUNABLES.layout.unknownNumber : pageText(pageOfSystem(system));
  };
}
