import type { TUNABLES } from '../../../config/tunables';

/** The name of an icon of the app, as `<mat-icon svgIcon="…">` takes it. UIX-029 */
export type IconKey = keyof typeof TUNABLES.icons;
