---
name: shadowbox-sim
description: Create editable ShadowBox Sim shadow box cards from layered artwork, built-in animal designs or a PNG. Use this repository guide to design a JSON recipe, validate it and produce an .SB workshop project.
---

# Make a layered shadow box

Work from the root of the ShadowBox Sim repository with Python 3.9 or newer. Use the bundled standard-library tool. Do not send images or project data to a remote service.

## Choose the artwork

- Read `tools/README.md` for the current recipe schema and part IDs. Inspect `examples/fox.json` for a complete nine-piece card. Keep examples intact and use new output names.
- For built-in designs use `fox`, `bunny` or `whale`. The workshop supplies a base print. Do not add a duplicate base layer.
- For supplied artwork use `image` with a local PNG inside the recipe directory. Check its size and inspect the artwork before tracing polygons. The project embeds the full PNG, including metadata. If an input is missing, request only that input or use an agreed built-in design.
- This tool accepts polygons and prepared cuts. An unfamiliar image needs traced outlines. Do not claim that the compiler segments images automatically.

## Plan and build

1. Describe the composition in the user's language. Order layers back to front. Use a broad silhouette, middle shapes, then small accents. Keep the foreground frame last. Limit the recipe to 32 added layers.
2. Save a UTF-8 JSON recipe. Each layer uses exactly one of `part`, `polygon` or `frame`. Use original top-left pixel coordinates, before offsets. Trace closed non-crossing contours. Put bend centers on opaque paper.
3. Choose `gap_mm` in 0.1 mm increments. Start with shallow 0.3–0.8 mm gaps and apply `bond: "black"` where a dark spacer helps. Paste sits flush. A spacer describes appearance and height. Use Glue in the editor for a mechanical attachment.
4. Use a few broad bends followed by smaller ones. Keep edge embossing light. Reserve clear or pearl resin for accents. Review `examples/fox.png` for a rendered example.
5. Run both commands with the actual filenames. Fix any validation errors and rerun. Never overwrite the user's only project.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
```

## Verify and hand off

Check that the output parses as JSON, has `format` equal to `ShadowBox Sim`, version 1 and one more layer than the recipe. With browser access, open a fresh workbench, choose **Designs → Open Project** (도안 선택 → 작업 파일 열기), import the file and inspect it flat and rotated. Avoid replacing existing drafts. Otherwise report compiler validation only.

Return both the new recipe and the editable project, along with any separately required image for rebuilding. Mention layer count and the import path. For PNG or a single assembled GLB use the editor's **Finish** menu. The compiler writes editable projects only.
