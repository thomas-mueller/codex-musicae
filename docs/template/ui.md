# The UI layer as a template

`src/app/ui/` holds Angular Material pieces that know nothing about music (UIX-046, DEC-222). Lint keeps it that way: it may import itself, Angular, Angular Material and CDK, Transloco and `config/`. This page says what is there and what another app has to bring.

## What is in it

| Path | What it gives | Use |
|---|---|---|
| `theme/theme.scss` | The one Material 3 theme, with component and token overrides, safe areas for sheets and notices | listed in `styles` of `angular.json` |
| `app-frame/` | Top bar, content, bottom bar with fixed heights and safe areas | `<app-frame>` with `appFrameTop`, `appFrameBottom` |
| `button/label.directive.ts` | Name and tooltip of an icon-only control from one translation key; blocks the click after a long press and on a disabled control | `appLabel="key"` |
| `button/controlled-toggle.directive.ts` | A toggle that only shows what the state says | `mat-button-toggle[appPressed]` |
| `menu/` | A `mat-menu` opened and closed by state | `[appMenuOpen]` |
| `popover/` | A panel of mixed content at a control (CDK overlay) | `<app-popover>` |
| `sheet/` | A bottom sheet opened by state | `ng-template[appSheet]` |
| `confirm-dialog/` | A question dialog opened by state | `ng-template[appDialog]` |
| `notice/` | A snackbar without time limit, opened by state | `ng-template[appNotice]` |
| `number-stepper/` | A number between minus and plus | `<app-number-stepper>` |
| `settings-page/` | A settings page from a description of sections and rows | `<app-settings-page>` |
| `icons/` | Registers the icons of a sprite for `mat-icon svgIcon`, by key | `provideSvgIcons(sprite, names)` |
| `long-press.directive.ts` | Long press, which Material does not have | `appLongPress` |
| `tooltip-defaults.ts` | Delays of all tooltips | `provideTooltipDefaults()` |

## The rule behind the overlays

State owns, overlay renders. Menu, popover, sheet, dialog and notice open and close as an input says and only *report* a dismissal; the app then changes its state. So one Back/Esc order can exist, and nothing opens or closes behind the state's back. No overlay focuses a control or gives the focus back, because a foot pedal sends keys and must not press anything. An app without this need can let Material restore the focus.

## What another app has to provide

- **Packages:** `@angular/material`, `@angular/cdk`, `@angular/forms` (peer of Material), `@jsverse/transloco`.
- **Tunables:** the values the layer reads from `config/tunables.ts` (find them with `grep -rn "TUNABLES\." src/app/ui`): long-press and tooltip delays, the tap move limit, the icon names.
- **CSS variables** used by the theme, set on the document by the app (here `state/css-vars.ts`): `--cm-font`, `--cm-accent`, `--cm-on-accent`, `--cm-bar-bg`, `--cm-bar-height`, `--cm-icon`, `--cm-icon-size`, `--cm-gap`, `--cm-touch-target`, `--cm-toggled-bg`, `--cm-toggled-fg`, `--cm-progress-line`, `--cm-progress-line-height`, and for the settings page `--cm-settings-gap`, `--cm-settings-max-width`, `--cm-settings-select-width`.
- **Translations:** `a11y.<key>` and `tooltip.<key>` for every `appLabel` key.
- **Icons:** a sprite with one `<symbol>` per icon name (here built by `scripts/build-icons.mjs` from `T:icons`, see `docs/icons.md` in this project).

## Taking it over

1. Copy `src/app/ui/` and the theme entry of `angular.json`.
2. Provide the items above; rename the `cm-` prefix of variables and classes if wanted.
3. Copy `scripts/check-material.mjs` with an empty list of exceptions to keep "Material first" enforced, and the boundary rule for `ui/` from `eslint.config.mjs`.
