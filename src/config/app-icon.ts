/**
 * UIX-068: the app icon beside the name in the sidenav title, built into the code: there is no file to fetch, so no
 * platform's file server can fail to deliver it (the Android app showed a broken image). Apart from the tunables,
 * which Node tools read as well.
 */
import appIcon from './app-icon.png' with { loader: 'dataurl' };

export const APP_ICON: string = appIcon;
