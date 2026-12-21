import { TUNABLES } from '../../../config/tunables';
import type { LabelFormat } from '../../core';

const { listArrow, passPrefix, breakSeparator, unknownNumber } = TUNABLES.layout;

/** The separators of the mark labels (`core/labels`), for the markers and the marks list; the page prefix is the language's (`label.page`). MRK-051 */
export const LABEL_FORMAT: Omit<LabelFormat, 'pagePrefix'> = {
  jumpArrow: listArrow,
  passPrefix,
  breakSeparator,
  unknown: unknownNumber,
};
