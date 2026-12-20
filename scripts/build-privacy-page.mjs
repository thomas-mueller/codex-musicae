// STO-015: writes the privacy policy page of the web app (`npm run build:privacy`); the content is in lib/privacy-page.mjs.
import { writeFileSync } from 'node:fs';
import { PRIVACY_PAGE, privacyPage } from './lib/privacy-page.mjs';

writeFileSync(PRIVACY_PAGE, privacyPage());
console.log(`Wrote ${PRIVACY_PAGE}`);
