#!/usr/bin/env python3
"""Contour relief for an icon: outlines only, no colours, slightly 3D.

Takes the artwork of an icon (fills removed, strokes kept), draws it three times
(shadow, highlight, main line) in colours close to the tile colour and puts the
result behind the foreground of a tile SVG, clipped to the rounded tile.

  python3 relief.py ICON.svg TILE.svg OUT.svg [options]
  python3 relief.py ICON.svg OUT.svg --layer-only [options]   # transparent layer, no tile

Python standard library only. See README.md.
"""
import argparse, re, sys

PRESETS = {  # colours used for the approved Molitor Digitalis drafts
    "dark":  dict(main="#1B2B4D", shadow="#0A1224", shadow_op=.8, light="#FFFFFF", light_op=.16),
    "light": dict(main="#EBAA2A", shadow="#B97F0B", shadow_op=.6, light="#FFFFFF", light_op=.40),
}

def artwork(icon, start, end):
    s = re.sub(r"<metadata>.*?</metadata>", "", icon, flags=re.S)
    body = s[s.index(">", s.index("<svg")) + 1 : s.rindex("</svg>")]
    if start: body = body[body.index(start):]
    if end:   body = body[:body.index(end)]
    return body

def view_w(svg):
    m = re.search(r'viewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"', svg)
    if not m: sys.exit("no viewBox in " + svg[:40])
    return float(m.group(1))

def contour(art, color):
    a = re.sub(r'fill="[^"]*"', 'fill="none"', art)
    return re.sub(r'stroke="(?!none)[^"]*"', f'stroke="{color}"', a)

def relief(art, scale, o):
    def copy(color, dx, dy, op):
        return (f'<g transform="translate({dx} {dy}) scale({scale:.5f})" opacity="{op}">'
                f'{contour(art, color)}</g>')
    return (copy(o["shadow"], o["offset"], o["offset"], o["shadow_op"])
            + copy(o["light"], -o["offset"] * .75, -o["offset"] * .75, o["light_op"])
            + copy(o["main"], 0, 0, 1))

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("paths", nargs="+", metavar="PATH", help="ICON.svg TILE.svg OUT.svg (with --layer-only: ICON.svg OUT.svg)")
    p.add_argument("--layer-only", action="store_true", help="write the relief as a transparent 512x512 layer; no TILE")
    p.add_argument("--preset", choices=PRESETS, default="dark", help="colours for a dark or a light tile")
    for k in ("main", "shadow", "light"): p.add_argument("--" + k, help="override colour, e.g. #1B2B4D")
    p.add_argument("--shadow-opacity", type=float); p.add_argument("--light-opacity", type=float)
    p.add_argument("--offset", type=float, default=1.6, help="shadow offset in tile units (highlight: 75%%)")
    p.add_argument("--opacity", type=float, default=1, help="opacity of the whole relief")
    p.add_argument("--from", dest="start", help="start artwork at this text (skips e.g. a background)")
    p.add_argument("--to", dest="end", help="end artwork before this text (skips e.g. foreground)")
    p.add_argument("--corner", type=float, default=112, help="corner radius of the tile (0 = square)")
    a = p.parse_args()
    if len(a.paths) != (2 if a.layer_only else 3):
        p.error("expected ICON.svg OUT.svg with --layer-only, otherwise ICON.svg TILE.svg OUT.svg")
    a.icon, a.out = a.paths[0], a.paths[-1]
    a.tile = None if a.layer_only else a.paths[1]
    o = dict(PRESETS[a.preset], offset=a.offset)
    for k in ("main", "shadow", "light"):
        if getattr(a, k): o[k] = getattr(a, k)
    if a.shadow_opacity is not None: o["shadow_op"] = a.shadow_opacity
    if a.light_opacity is not None:  o["light_op"] = a.light_opacity
    icon = open(a.icon).read()
    art = artwork(icon, a.start, a.end)
    if a.layer_only:
        size = 512
        out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
               f'<g opacity="{a.opacity}">{relief(art, size / view_w(icon), o)}</g></svg>\n')
    else:
        tile = open(a.tile).read()
        size = view_w(tile)
        rect = re.search(r"<rect [^>]*/>", tile).group(0)       # the tile background
        layer = (f'<clipPath id="tile"><rect width="{size:g}" height="{size:g}" rx="{a.corner:g}"/></clipPath>'
                 f'<g clip-path="url(#tile)" opacity="{a.opacity}">{relief(art, size / view_w(icon), o)}</g>')
        out = tile.replace(rect, rect + layer, 1)
    open(a.out, "w").write(out)

main()
