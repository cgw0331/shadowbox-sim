---
name: shadowbox-sim
description: Create editable ShadowBox Sim cards from a built-in design or a local PNG. Plan the layers, validate a JSON recipe and produce an .SB project for the workshop.
---

# Make a layered shadow box

[한국어](SKILL.md) · **[English](SKILL.en.md)** · [Workshop guide](README.en.md)

Use Python 3.9 or newer from the repository root. The bundled tools use the standard library. Keep the user's artwork and project data local.

## Choose the artwork

- Read the [recipe reference](tools/README.md) for the current schema and part IDs. Inspect [examples/fox.json](examples/fox.json) and its [rendered preview](examples/fox.png) for a complete nine-piece card. Keep the examples intact and choose fresh output names.
- For a built-in design, use `fox`, `bunny` or `whale`. The workshop supplies a base print. Add only the layers that sit above it.
- For custom artwork, set `image` to a local PNG path relative to the recipe. Keep the file within the recipe directory. The project embeds the full PNG, including metadata. If the image is missing, ask for it or use a built-in design agreed on with the user.
- Inspect the image dimensions and trace the pieces before compiling. The compiler accepts prepared polygons, frames and bundled part IDs. It does not split an unfamiliar image into pieces automatically.

## Plan and build

1. Describe the composition in the user's language. Arrange up to 32 added layers from back to front. Start with a broad silhouette, then add smaller shapes and details. Place a foreground frame last.
2. Save a UTF-8 JSON recipe. Each layer uses exactly one of `part`, `polygon` or `frame`. Measure coordinates from the top left of the original image before placement offsets. Trace simple outlines without crossings. The compiler closes each polygon.
3. Set `gap_mm` in 0.1 mm increments. Start with 0.3–0.8 mm gaps. Use `"bond": "black"` for a dark spacer or `"bond": "paste"` with zero gap for a flush fit. These settings define appearance and height. Use **Glue** in the editor to attach pieces so they move together.
4. Place a few broad bends on opaque paper before adding smaller bends. Keep edge embossing light. To color the cut edge, use `edge_ink` with a six-digit hex color such as `#000000`. Use **Paint → Paint Edges** in the workshop for color matching or brushwork. Reserve clear or pearl resin for accents.
5. Replace the example paths below with the actual filenames. Validate the recipe before compiling. If validation fails, fix the recipe and check it again. Choose a new output filename to preserve the user's existing work.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
```

## Verify and deliver

Check that the output parses as JSON, that `format` is `ShadowBox Sim`, that `version` is `1`, and that `state.layers` contains one more layer than the recipe.

When a browser is available, use a fresh workbench to avoid replacing a draft. Click the design name at the top, choose **Open Project**, then inspect the card flat and rotated. If you only validated the file, say so.

Return the recipe, the editable `.SB` project and any separate PNG needed to rebuild it. Mention the piece count and how to open the project. For a still PNG, a looping GIF or one assembled GLB, use **Finish** in the workshop. The compiler produces editable projects only.
