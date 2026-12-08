import { TUNABLES } from '../../../config/tunables';

const COLORS = TUNABLES.colors.slideHighlight.colors;

/** ORG-061: the highlight colors of a system, alternating in print order; its index counts through the whole file, from 1. */
export const systemColor = (index: number) => COLORS[(index - 1) % COLORS.length]!;
