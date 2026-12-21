# Store material

Drafts for the four listings (Codex Musicae Free and Codex Musicae Pro on Google Play and the App Store). The legal assessment is the
owner's or a lawyer's (R-8c).

| File | What it is |
|---|---|
| `google-play/<lang>.md`, `app-store/<lang>.md` | listing texts of both editions and the screenshot captions; limits in `scripts/lib/store-texts.mjs` |
| `privacy-policy.md` | where the privacy policy page comes from and where its URL goes |
| `privacy-answers.md` | Google Play data safety and Apple privacy answers |
| `age-rating.md` | answers to both age rating questionnaires |
| `review-notes.md` | notes for the store reviewers |
| `export-compliance.md` | encryption answers |
| `support.md` | support text (EN, DE) |
| `eula.md` | license text of the listings (STO-007) |
| `screenshots.md` | what to photograph |
| `../../public/codex-musicae-<lang>.pdf`, `.jpg` | the one-page flyer in the seven languages (STO-013), served by the web app next to `privacy.html` (`<web app address>/codex-musicae-<lang>.pdf`); they are not in this folder: find them in `public/`; text from `google-play/<lang>.md`; rebuild with `npm run build:flyer` after changing the texts |
| `flyer-organization.png`, `flyer-full-screen.png` | the two pictures of the flyer, taken by `npm run build:flyer-screenshot -- <score.pdf>` from the pro build (`dist/native-pro/browser`); the score is Handel, Messiah, violin I, Kalmus, IMSLP450642 (public domain; not in the repository), page 34, with a sheet break on the last system of page 33 |

In the listing files, `## pro` is the listing of Codex Musicae Pro. The headings are read by `src/testing/store-texts.spec.ts`.
The descriptions follow the Overview of the Help area (STO-014); when the Overview changes, change them too.

Before publishing, fill in every `[SUPPORT CONTACT …]` (`support.md`, `eula.md`, and `SUPPORT_CONTACT` in
`scripts/lib/privacy-page.mjs`, then `npm run build:privacy`).
