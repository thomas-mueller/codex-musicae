# Privacy policy

The policy is the page `public/privacy.html`, deployed with the web app as `<web app address>/privacy.html` (STO-015). It is
generated from the privacy text of the app's Info area (`help.info.privacy` in `en.json` and `de.json`), so app and policy say the
same. Do not edit the page by hand: change the translation files or `scripts/lib/privacy-page.mjs`, then run `npm run build:privacy`.

## Owner steps

1. Set `SUPPORT_CONTACT` in `scripts/lib/privacy-page.mjs` to a public address and run `npm run build:privacy`.
2. Deploy the web app and open the page, also in a browser where the web app is installed.
3. Enter the address in Play Console (App content → Privacy policy) and App Store Connect (App Privacy → Privacy Policy URL), for
   all four listings.

## To check

Google Play asks a policy to say how long data is kept and how it is deleted. The text has no sentence on this: the publisher
receives no data, and what the app stores is removed with the app (settings) or stays in the user's own PDF files. Adding a
sentence changes the app's text too and is the owner's decision.
