# Molitor Digitalis: brand icon and contour relief

| File | What it is |
|---|---|
| `molitor-digitalis.svg` | The coloured brand icon (windmill in a landscape). |
| `molitor-digitalis-relief.svg` | The owner's translucent white/black relief version of the brand icon. |
| `molitor-digitalis-contour-relief.svg` | The windmill as a *contour relief*: outlines only, no colours, slightly 3D. Transparent 512×512 layer in the colours for a dark tile (navy `#14213D`). |
| `relief.py` | Makes such a relief from any icon, for any tile (see below). |

## What a contour relief is

Only the contours of the icon are kept. Fills and colours are removed. Each outline is drawn three times: a shadow line
offset down-right, a highlight line offset up-left, and the main line on top. The three lines are in colours close to the
tile colour, so the relief reads as an impression in the tile and does not compete with the foreground (C, M, clef).

## Make one for another icon or tile

Python 3, standard library only. Run from this folder (or give paths):

```bash
python3 relief.py ICON.svg TILE.svg OUT.svg --preset dark
```

- `ICON.svg`: the icon whose outlines are used. Only shapes that have a `stroke` show up; a shape with a fill and no stroke disappears (give it a stroke first).
- `TILE.svg`: the draft the relief goes into. Its first `<rect>` must be the tile background; the relief is inserted right after it, so the foreground stays on top. Size is read from its `viewBox`.
- `--preset dark` for a navy tile, `light` for a gold tile. They hold the colours of the approved drafts. Other tile colours: start from the nearer preset and set `--main`, `--shadow`, `--light` (hex) and `--shadow-opacity`, `--light-opacity`; keep all three close to the tile colour.
- `--from TEXT` / `--to TEXT`: use only the part of the icon between these two texts, to skip a background or foreground. For the Molitor icon (windmill only, no sky and hills):

```bash
python3 relief.py molitor-digitalis.svg ../icon-drafts/22-staff-c-m-clef-mouth.svg out.svg --preset dark \
  --from '<g transform="translate(43.2' --to '<path d="M-10 546'
```

- `--layer-only`: write a transparent layer without a tile (`python3 relief.py ICON.svg OUT.svg --layer-only`); this is how `molitor-digitalis-contour-relief.svg` was made.
- Other knobs: `--offset` (3D depth, default 1.6), `--opacity` (strength of the whole relief), `--corner` (tile corner radius, default 112, 0 = square).

The approved drafts are `../icon-drafts/29-staff-c-m-clef-mouth-contour.svg` (dark) and
`../icon-drafts/30-staff-c-m-clef-mouth-inverted-white-clef-contour.svg` (light); the commands above recreate them. They are
the app icon sources `../app-icon-free.svg` and `../app-icon-paid.svg` (see `../README.md`).

## Notes

- The relief only shows at about 64 px and larger; leave it out for favicons.
- The icon files carry an embedded C2PA provenance block; the relief files do not.
