#!/usr/bin/env python3
"""Compile a JSON shadow box recipe to ShadowBox Sim's editable v1 format."""
import argparse
import base64
import json
from pathlib import Path
import re
import struct
import zlib

# Source rectangles in the bundled 1024 x 1536 illustrations (x, y, w, h).
# The editor resolves the actual outlines by part ID in data.js.
CUTS = {
    "fox": {
        "moon": (44, 14, 232, 255), "star": (221, 19, 770, 354),
        "tail": (585, 519, 431, 674), "fox": (185, 274, 575, 958),
        "scarf": (232, 739, 316, 238), "mushroom": (0, 1140, 333, 312),
        "flowers": (620, 1150, 404, 345),
    },
    "bunny": {
        "butterfly": (644, 23, 342, 317), "tulips": (0, 658, 245, 878),
        "bunny": (100, 133, 716, 1157), "bow": (458, 721, 254, 189),
        "strawberries": (651, 1187, 348, 349), "flowers": (295, 1063, 708, 336),
        "ladybug": (213, 1344, 94, 93),
    },
    "whale": {
        "sun": (0, 3, 363, 356), "gulls": (696, 29, 302, 240),
        "stars": (572, 51, 333, 413), "whale": (16, 357, 1008, 677),
        "fin": (304, 653, 311, 381), "boat": (689, 1199, 280, 171),
        "wave": (0, 1240, 1024, 296),
    },
}
BONDS = {"paste": 0, "tape": 0.5, "black": 1, "foam": 2.5}
RESIN = {"none": 0, "clear": 1, "pearl": 2}
UNITS_PER_MM = 15


def require(condition, message):
    if not condition:
        raise ValueError(message)


def fields(obj, known, required=""):
    require(isinstance(obj, dict), "expected an object")
    extra = obj.keys() - set(known.split())
    missing = set(required.split()) - obj.keys()
    require(not extra, f"unknown keys: {sorted(extra)}")
    require(not missing, f"missing keys: {sorted(missing)}")


def choice(value, options, key):
    require(isinstance(value, str) and value in options, f"{key} must be one of: {', '.join(options)}")
    return value


def num(n, lo, hi, key, integer=False):
    require(type(n) in (int, float) and lo <= n <= hi, f"{key} must be in [{lo}, {hi}]")
    require(not integer or int(n) == n, f"{key} must be an integer")
    return int(n) if integer else n


def label(value, limit):
    require(isinstance(value, str) and value.strip() and
            len(value.encode("utf-16-le")) <= 2 * limit and
            not re.search(r'[<>"&\x00-\x1f\x7f]', value), f"invalid name or title (limit {limit})")
    return value.strip()


def png_front(folder, name):
    require(isinstance(name, str) and name.lower().endswith(".png"), "image must be a PNG path")
    path = (folder / name).resolve()
    require(not Path(name).is_absolute() and folder in path.parents,
            "image must be relative to the recipe folder and inside it")
    require(path.is_file() and path.stat().st_size < 15 * 1024**2, "missing or oversized PNG")
    data = path.read_bytes()
    require(len(data) >= 45 and data.startswith(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"), "invalid PNG header")
    w, h = struct.unpack_from(">II", data, 16)
    require(0 < w <= 1536 and 0 < h <= 1536 and 0.19 <= w/h <= 5.1,
            "PNG sides must be 1–1536 px and width/height must be 0.19–5.1")
    pos = 8
    pixels = False
    while pos + 12 <= len(data):
        length, kind = struct.unpack_from(">I4s", data, pos)
        end = pos + 8 + length
        require(end + 4 <= len(data) and zlib.crc32(data[pos+4:end]) == struct.unpack_from(">I", data, end)[0],
                "corrupt PNG chunk")
        pixels |= kind == b"IDAT" and length > 0
        pos = end + 4
        if kind == b"IEND":
            break
    require(pixels and data.endswith(b"\0\0\0\0IEND\xaeB\x60\x82") and pos == len(data), "incomplete PNG")
    url = "data:image/png;base64," + base64.b64encode(data).decode("ascii")
    require(len(url) < 20 * 1024**2, "encoded PNG must be under 20 MiB")
    return {"png": url, "w": w, "h": h}


def cut_polygon(points, w, h):
    require(isinstance(points, list) and 3 <= len(points) <= 8192, "polygon requires 3–8192 points")
    pts = []
    for p in points:
        require(isinstance(p, list) and len(p) == 2, "expected polygon point [x, y]")
        pts.append((num(p[0], 0, w, "polygon x", True), num(p[1], 0, h, "polygon y", True)))
    area = sum(x*v - y*u for (x, y), (u, v) in zip(pts, pts[1:] + pts[:1]))
    require(area, "polygon has zero signed area")
    xs, ys = zip(*pts)
    path = "M" + "L".join(f"{x} {y}" for x, y in pts) + "Z"
    return {"x": min(xs), "y": min(ys), "w": max(xs)-min(xs), "h": max(ys)-min(ys), "d": path}


def relief(spec, x, y, w, h):
    ops = []
    force = num(spec.get("edge", 0), 0, 1, "edge")
    if force:
        radius = max(6, min(33, int(min(w, h) * .11 + .5)))
        ops.append(dict(mode="edge", instant=True, sculpt=True, all=True, force=force, radius=radius, points=[]))
    bends = spec.get("bends", [])
    require(isinstance(bends, list) and len(bends) <= 128, "bends must be an array of up to 128 points")
    for b in bends:
        keys = "x y radius_mm height_mm"
        fields(b, keys, keys)
        # Recipe coordinates refer to the original image, app strokes to the cut's local origin.
        point = [num(b["x"], x, x+w, "bend x") - x, num(b["y"], y, y+h, "bend y") - y]
        ops.append(dict(mode="bend", points=[point],
                        radius=num(b["radius_mm"], .3, 34, "radius_mm") * UNITS_PER_MM,
                        height=num(b["height_mm"], -5, 5, "height_mm") * UNITS_PER_MM))
    return ops


def make_layer(spec, index, cuts, w, h):
    fields(spec, "name part frame polygon offset_px bond gap_mm edge edge_ink resin bends")
    require(len(spec.keys() & {"part", "polygon", "frame"}) == 1, "choose exactly one of part, polygon, frame")
    uid = f"piece{index}"
    offset = spec.get("offset_px", [0, 0])
    require(isinstance(offset, list) and len(offset) == 2, "offset_px must be [x, y]")
    dx, dy = (num(n, -16384, 16384, "offset_px") for n in offset)
    layer = dict(id=uid, x=dx, y=dy, hidden=False)
    if "bond" in spec:
        layer["bond"] = choice(spec["bond"], BONDS, "bond")
    gap = num(spec.get("gap_mm", BONDS.get(layer.get("bond"), 0)), 0, 5, "gap_mm")
    require(round(gap * 10) / 10 == gap, "gap_mm uses 0.1 mm steps")
    layer["gap"] = gap
    layer["resin"] = RESIN[choice(spec.get("resin", "none"), RESIN, "resin")]
    if "edge_ink" in spec:
        ink = spec["edge_ink"]
        require(isinstance(ink, str) and re.fullmatch("#[a-fA-F0-9]{6}", ink), "edge_ink must be #rrggbb")
        layer["edgeInk"] = ink
    if "part" in spec:
        require(cuts, "use polygon or frame with a custom image")
        part = choice(spec["part"], cuts, "part")
        layer.update(part=part, name=label(spec.get("name", part.title()), 160))
        box = cuts[part]
    elif "polygon" in spec:
        mask = cut_polygon(spec["polygon"], w, h)
        name = label(spec.get("name", f"Cut {index}"), 160)
        layer.update(part=uid, name=name, custom=dict(mask, id=uid, name=name))
        box = (mask["x"], mask["y"], mask["w"], mask["h"])
    else:
        f = spec["frame"]
        fields(f, "style shape width")
        frame = dict(style=choice(f.get("style", "ivory"), ("print", "ivory", "night", "wood"), "style"),
                     shape=choice(f.get("shape", "round"), ("round", "arch", "oval"), "shape"),
                     tight=num(f.get("width", 26), 0, 100, "width", True))
        layer.update(part="frame-"+uid, name=label(spec.get("name", "Frame"), 160), frame=frame)
        pad = int(min(w, h) * .047 + .5)
        box = (-pad, -pad, w+pad*2, h+pad*2)
    ops = relief(spec, *box)
    if ops:
        layer["ops"] = ops
    return layer


def compile_recipe(path):
    spec = json.loads(path.read_text(encoding="utf-8-sig"))
    fields(spec, "title design image layers", "layers")
    require(("design" in spec) != ("image" in spec), "choose either design or image")
    if "design" in spec:
        front = {"builtin": choice(spec["design"], CUTS, "design")}
    else:
        front = png_front(path.resolve().parent, spec["image"])
    items = spec["layers"]
    require(isinstance(items, list) and len(items) <= 32, "layers must be an array with up to 32 pieces")
    layers = [dict(id="base", part="base", name="Background", x=0, y=0, gap=0, resin=0, hidden=False)]
    for i, item in enumerate(items, 1):
        try:
            layers.append(make_layer(item, i, CUTS.get(spec.get("design")), front.get("w", 1024), front.get("h", 1536)))
        except ValueError as exc:
            raise ValueError(f"layer {i}: {exc}") from exc
    state = dict(layers=layers, selected=layers[-1]["id"], tray=[], backStyle="default")
    return dict(format="ShadowBox Sim", version=1, title=label(spec.get("title", path.stem), 64), front=front, state=state)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recipe", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("-o", "--output", type=Path, help="write an editable .SB file")
    mode.add_argument("--check", action="store_true", help="validate without writing")
    args = parser.parse_args()
    try:
        project = compile_recipe(args.recipe)
        if args.output:
            require(args.output.suffix == ".SB", "output must end in .SB")
            require(args.output.resolve() != args.recipe.resolve(), "choose a separate output path")
            args.output.write_text(json.dumps(project, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (ValueError, OSError, RecursionError) as exc:
        parser.error(str(exc))
    print(f"OK: {len(project['state']['layers']) - 1} pieces + base" +
          (f" -> {args.output}" if args.output else " (validation only)"))


if __name__ == "__main__":
    main()
