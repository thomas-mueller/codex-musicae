# Branding

| File | What it is |
|---|---|
| `app-icon-free.svg` | Source of the app icon of the web and the free app (indigo tile). Vector, 512 unit viewBox. |
| `app-icon-paid.svg` | Source of the app icon of the paid app (gold tile). |
| `palette-options.html` | The five color schemes compared in round 2 (DEC-265); D was chosen. Swatches, mock-up, icons and the contrast table. |
| `icon-drafts/` | The drafts the icons were chosen from (history; `preview.html` shows them). |
| `molitor-digitalis/` | The brand icon, its relief and the tool for contour reliefs (`README.md` there). |

## Generate the app icons

All icon files come from the two sources above; nothing else is edited by hand.

```bash
npm run build:app-icons
```

It renders the sources in Chromium (Playwright) and writes, from the sizes in `T:appIcon` (`src/config/tunables.ts`):

- web, free: `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icons/icon-*.png` (any and maskable) and the sidenav icon `src/config/app-icon.png`;
- Android, per edition: `android/app/src/<free|paid>/res/` (launcher, round and adaptive icons, background color) and the Play store icon `android/app/src/<edition>/ic_launcher-playstore.png`;
- iOS, per edition: `ios/App/App/Assets.xcassets/AppIcon.appiconset` (free) and `AppIconPaid.appiconset`, 1024 px, without alpha;
- the paid sidenav icon `src/config/app-icon-paid.png`.

`npm run lint` runs `scripts/check-app-icons.mjs` (STO-009): every file exists with the right size and alpha rule. Commit the generated
files together with a changed source. The list of files is `scripts/lib/app-icons.mjs`; the choices are in DEC-264.
