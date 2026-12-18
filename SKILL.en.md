---
name: shadowbox-sim
description: Design and edit layered cards in ShadowBox Sim. Build a JSON recipe and an editable .SB from a built-in design or local PNG. Use the workshop for shelf assemblies, embossing, freeform tucks, cutting plans and exports.
---

# Make a layered shadow box

[한국어](SKILL.md) · **[English](SKILL.en.md)** · [Workshop guide](README.en.md)

This guide covers ShadowBox Sim v1.9.12 and project format v1.

Identify the requested deliverables. Briefly describe the layout and piece count in the user's language.

- **Start a new card** from the repository root with Python 3.9 or newer. The bundled `tools/make_project.py` uses the standard library to create an editable `.SB`.
- **Edit an existing project or insert an actual tuck** in the [workshop](https://cgw0331.github.io/shadowbox-sim/) or in `ShadowBoxSim.html` after extracting the local ZIP. Rebuilding an existing project from a recipe loses assemblies, brushwork and tucks. Preserve the original file and active draft, save under a new name and keep the user's artwork and project files local.
- **Practice the gesture** from **Tutorial** at the top right. Leaving practice restores the original project. Practice pieces are temporary.

## Start with a recipe

See the [recipe schema and part IDs](tools/README.md), [nine-piece fox example](examples/fox.json) and [rendered example](examples/fox.png). To try a small project, save this UTF-8 JSON as a new file named `scarf.json`.

```json
{
  "title": "Fox scarf",
  "design": "fox",
  "layers": [
    {"part": "fox", "bond": "black", "gap_mm": 0.6, "edge_ink": "#241915"},
    {"part": "scarf", "bond": "paste", "gap_mm": 0, "edge": 0.2,
     "bends": [{"x": 355, "y": 836, "radius_mm": 2.5, "height_mm": 0.4}]}
  ]
}
```

```sh
python3 tools/make_project.py scarf.json --check
python3 tools/make_project.py scarf.json -o scarf.SB
```

Use separate paths for each project. If a check fails, correct the indicated layer and check again. The example places the fox over the base and the scarf on top for a total of three layers. Tuck the scarf tip in the workshop using the steps below.

### Adapt the artwork and layers

1. Set `design` to `fox`, `bunny` or `whale`. For personal artwork, omit `design` and use a relative path inside the recipe folder such as `"image": "art/card.png"`. If artwork is missing, ask for the file or use a built-in design agreed on with the user.
2. The PNG must be 1–1536 px on each side, with a width-to-height ratio of 0.19–5.1, under 15 MiB and under 20 MiB as an encoded data URL. The project embeds the PNG with its metadata. Check it before sharing. If resizing, make a copy and scale the outlines to match.
3. Put at most 32 pieces in `layers`, back to front. The compiler adds the base. Start with the body silhouette, then the face, hair and smaller details. Choose exactly one of `part` (built-in designs only), `polygon` or `frame` per layer. Add a window mat with `frame` last if needed.
4. Trace custom outlines yourself. For example, `{"name":"Tip","polygon":[[40,30],[120,40],[105,90],[60,80]]}` uses integer pixel coordinates from the original top left. Supply 3–8192 points without crossing the outline. The compiler closes it. `offset_px` moves the placed piece. Measure bends on opaque paper before applying any offset.
5. Choose `paste`, `tape`, `black` or `foam` for `bond`. Set `gap_mm` from 0 to 5 in 0.1 mm steps. Start with a 0.3–0.8 mm dark spacer, or paste and 0 mm for no gap. Apply physical links and fit the edges to the support in the workshop.
6. Use `edge` for edge pressure (0–1) and `edge_ink` for edge color (`#rrggbb`). The `bends` array takes up to 128 points with a radius of 0.3–34 mm and a height of −5 to 5 mm. Build broad curves first. Pick `none`, `clear` or `pearl` for `resin`.

The compiler rejects unknown keys. Keep `tuck`, `spring`, `rubs`, `ops`, `region`, `attached` and `conform` out of recipes. Save the workshop's final state as a new `.SB`.

## Tuck a freeform tip in the workshop

Click the design name at the top and choose **Open Project**. Use a fresh or backed-up workbench because opening a project may replace the workbench and shelf for that design.

1. Select the **upper piece** in **Layers**. The receiving piece must be visible below it on the same card or in the same open shelf assembly. The background card and hidden pieces cannot receive a tuck.
2. Choose **Interlock (X)** to start a freeform lasso. The workshop finds the receiving piece automatically. If several pieces could receive the tip, choose one from **Lower piece** before drawing.
3. Outline the upper tip and release. For the scarf example, trace around the hanging end near source pixel `(381, 938)`. If the pieces just touch, include the **cut edge of the upper piece**. Where the original print continues past that edge, the workshop restores a short tab and slips it underneath.
4. Check the front view. Only the part of the selection that **overlaps the receiving piece at the same print coordinates** should go behind it. The nearby paper bends in a gentle slope using a local approximation of its elasticity. The workshop saves the settled shape between edits so rotating the card keeps the tuck in place. If the wrong part goes behind, check the layer order and receiver. For a wide gap, move the pieces closer and try again.
5. Choose **Edit selection** to change an existing tuck or **Select all** to start with the entire upper piece. Refine with **Add / Subtract** and choose **Tuck selection** or press Enter. Esc cancels the draft. **Release** removes that tuck and its restored tab.

After tucking, choose **Side view** and drag the yellow handle up or down. The tip can pass through the other piece while you hold it. Release it to see the paper spring back and stop against the receiving piece. This test leaves the saved fold and undo history unchanged. Choose **Front view** to continue.

### Soften the printed seam

- For a crisp edge, leave the tuck as it is. To blend the colors, select the tuck on the front face and choose **Smudge**. Adjust brush size and strength. Start with a short stroke along the seam. The original artwork stays intact.
- Press Ctrl+Z to undo the last stroke. **Reset smudging** removes the color edits for this tuck while keeping the fold. Save a new `.SB` and reopen it to check the fold and brushwork.

### Practice in two steps

Open **Tutorial → Tool practice → Freeform tuck** at the top right. In step 1, tuck only the middle violet lock behind the face. Click **Next step**, trace the teal tip up to its cut edge and check that a small tab slips behind the orange paper. **Try example** runs either step for you. Click **My project** to return.

Click the desktop tool palette header to **Hide tool names** or **Show tool names**. Hover over an icon to read its name. Keyboard shortcuts still work in compact mode.

## Other workshop tasks

| Goal | Steps |
| --- | --- |
| Cut and restore | Use **Free Cut** with **Magnetic Lasso** or **Line cut**. Hold Shift for a vertical line. In the **Cut** preview choose the side to keep or **Keep both**, then **Apply cut**. To **Restore**, brush outward from remaining paper into the cut. |
| Assemble on the shelf | Open the large piece and use **Attach piece** to add another piece or existing group. Rename with F2, then move the group onto the card. Use **Import piece** for extra artwork. |
| Set paper thickness | **Paper thickness** applies 0.01–3 mm per sheet in 0.01 mm steps, independently of tape spacing. |
| Set height and links | Choose a reference piece in **Placement → Same layer** to match heights. Use **Glue** to connect a piece to its support and **Detach** to separate them. **Conform** uses 0 mm paste along supported edges, preserving the raised interior. |
| Shape and color | Use **Bend → Pull** to move connected paper or **Hinge** to drag from pivot to tip. **Emboss → Raise entire interior** smooths existing raised marks while holding the rim in place. Alt/Option erases embossing. **Paint → Paint Edges** offers **Black**, **Match Art** and **My Color**. |
| Borders and frames | **Border** cuts the original edge. **Frame** adds a separate decorative sheet outside the card. The display frame and holder in the finish preview appear in PNG and GIF only. |
| View and sound | Right-drag to tilt, Shift + right-drag sideways to roll, R to reset the angle and F to flip. Scroll to zoom and middle-drag to pan. Use the sound controls at the top for music and effects. |

## Verify and deliver

- After conversion, check the JSON for `format` equal to `ShadowBox Sim`, numeric `version` equal to `1` and a `state.layers` length of recipe layers plus one. After assembly, groups can hold more pieces, so the count rule only applies immediately after conversion.
- Use **Finish → Save Project** to export the edited version. Reopen it, inspect flat and oblique views, and check the back and shelf. If you only validated the file, say so and describe the remaining workshop steps.
- For a physical build, use **Finish → Cutting plan**. Set print width and clearance. Check **Card map** and **Layer order**. Parts and a border can share a sheet when there is enough clearance. External art uses separate sheets. Enable **Include shelf** only if needed. Save a summary PDF or PNG.
- For presentation, export the current view as PNG, a 360° GIF with the chosen frame count or a single assembled GLB containing paper and black tape. Pieces left on the shelf stay out of the finished image.
- Return the final `.SB`, the recipe you used, any PNG needed to rebuild it and the requested exports. Report the piece count, how to open it and which workshop edits were added after conversion.
