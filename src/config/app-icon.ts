/**
 * UIX-068: the app icon beside the name in the sidenav title, built into the code: there is no file to fetch, so no
 * platform's file server can fail to deliver it (the Android app showed a broken image). Apart from the tunables,
 * which Node tools read as well. STO-008: the paid app shows its own icon; the web build has no EDITION and shows the free one.
 */
import appIcon from './app-icon.png' with { loader: 'dataurl' };
import appIconPaid from './app-icon-paid.png' with { loader: 'dataurl' };
import type { Edition } from './edition';

declare const EDITION: Edition;

export const APP_ICON: string = typeof EDITION !== 'undefined' && EDITION === 'paid' ? appIconPaid : appIcon;
