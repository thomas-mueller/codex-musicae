import { TUNABLES } from '../../../config/tunables';
import type { LabelFormat } from '../../core';

const { listArrow, passPrefix, breakSeparator, numberSeparator, unknownNumber } = TUNABLES.layout;

/** The separators of the mark labels (`core/labels`), for the markers and the marks list. MRK-051 */
export const LABEL_FORMAT: LabelFormat = {
  jumpArrow: listArrow,
  passPrefix,
  breakSeparator,
  numberSeparator,
  unknown: unknownNumber,
};
