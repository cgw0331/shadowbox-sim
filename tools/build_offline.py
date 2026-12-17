#!/usr/bin/env python3
"""Pack ShadowBox Sim's static site as a single, double-clickable HTML file."""

import argparse
import base64
import json
import re
from pathlib import Path


# ShadowBox Sim uses classic scripts, links in <head>, and literal artwork paths.
# Match only local dependencies, leaving data URLs and user-file logic alone.
STYLESHEET = re.compile(r"""<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["']\s*/?>""", re.I)
SCRIPT = re.compile(r"""<script\s+src=["']([^"']+)["']\s*>\s*</script>""", re.I)
MIME = {"png": "image/png", "webp": "image/webp", "jpeg": "image/jpeg",
        "jpg": "image/jpeg", "svg": "image/svg+xml"}
IMAGE = r"(?:\./)?(?:art/[\w.-]+|mark)\.(?:" + "|".join(MIME) + ")"
HTML_IMAGE = re.compile(rf"""(\b(?:href|src)=["'])({IMAGE})(["'])""")
CSS_IMAGE = re.compile(rf"""url\(\s*['"]?({IMAGE})['"]?\s*\)""")
JS_IMAGE = re.compile(
    rf"""(?:(?P<outer>['"\x60])(?P<tag><img\b[^<>]*?\bsrc\s*=\s*))?"""
    rf"""(?P<q>['"\x60])(?P<asset>{IMAGE})(?P=q)"""
)
WORKER = re.compile(r"""new\s+Worker\(\s*['"](?:\./)?subject-worker\.js['"]\s*\)""")
IMPORT = re.compile(r"""importScripts\(\s*['"]([^'"]+)['"]\s*\)\s*;?""")


def inline_script(code):
    # Raw-text elements close even when the closing tag is inside a JS string.
    safe = re.sub(r"</(?=script\b)", r"<\\/", code, flags=re.I)
    return f"<script>\n{safe}\n</script>\n"


def build(source):
    root = source.resolve()

    def local(name):
        path = (root / name.partition("?")[0]).resolve()
        path.relative_to(root)  # Reject links outside the site.
        return path

    def read(name):
        return local(name).read_text(encoding="utf-8")

    def data_uri(name):
        mime = MIME[name.rsplit(".", 1)[1]]
        data = base64.b64encode(local(name).read_bytes()).decode("ascii")
        return f"data:{mime};base64,{data}"

    def stylesheet(match):
        css = CSS_IMAGE.sub(lambda m: 'url("' + data_uri(m[1]) + '")', read(match[1]))
        return f"<style>\n{css}\n</style>"

    # The same full-resolution image may be used by a design, its tutorial
    # and the picker. Store it once, with a short reference at each use.
    assets = {}

    def image_reference(match):
        key = local(match["asset"]).relative_to(root).as_posix()
        index = assets.setdefault(key, len(assets))
        ref = f"sbOfflineImages[{index}]"
        if match["outer"]:
            # Preserve both JS quoting and the src quotes inside HTML strings.
            outer, q = match["outer"], match["q"]
            return f'{outer}{match["tag"]}{q}{outer}+{ref}+{outer}{q}'
        return ref

    helpers = []

    def worker_reference(match):
        if not helpers:
            worker = IMPORT.sub(lambda m: "\n" + read(m[1]) + "\n", read("subject-worker.js"))
            if re.search(r"\bimportScripts\s*\(", worker):
                raise ValueError("Unsupported worker import")
            # Keep initialization inside the existing try/catch in finder.js.
            # Reuse the object URL across retries until the document closes.
            helpers.append(
                "function sbOfflineWorker() {\n"
                "  const source = " + json.dumps(worker, ensure_ascii=False) + ";\n"
                "  sbOfflineWorker.url ||= URL.createObjectURL(new Blob([source],"
                " {type:'text/javascript'}));\n"
                "  return new Worker(sbOfflineWorker.url);\n}"
            )
        return "sbOfflineWorker()"

    def script(match):
        code = JS_IMAGE.sub(image_reference, read(match[1]))
        return inline_script(WORKER.sub(worker_reference, code))

    html = read("index.html")
    if "</head>" not in html:
        raise ValueError("Missing </head> in index.html")
    html = HTML_IMAGE.sub(lambda m: m[1] + data_uri(m[2]) + m[3], html)
    html = STYLESHEET.sub(stylesheet, html)
    html = SCRIPT.sub(script, html)
    if re.search(r"<script\b[^>]*\bsrc=|<link\b[^>]*\bstylesheet|\bart/[\w.-]+\.png", html, re.I):
        raise ValueError("Found an unbundled dependency. Check script, style or artwork paths.")
    images = json.dumps([data_uri(name) for name in assets], separators=(",", ":"))
    bootstrap = inline_script(f"const sbOfflineImages = {images};\n" + "\n".join(helpers))
    return html.replace("</head>", bootstrap + "</head>", 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path(__file__).resolve().parents[1] / "docs",
                        help="directory containing index.html (default: ../docs relative to this tool)")
    parser.add_argument("--output", type=Path, default=Path("ShadowBoxSim.html"),
                        help="output file (default: ShadowBoxSim.html in the current directory)")
    args = parser.parse_args()
    if args.output.resolve() == (args.source / "index.html").resolve():
        parser.error("Choose an output other than the source index.html")
    try:
        html = build(args.source)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(html.encode("utf-8"))
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f"{args.output} ({args.output.stat().st_size / 1024**2:.1f} MiB)")


if __name__ == "__main__":
    main()
