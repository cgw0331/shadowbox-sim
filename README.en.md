# ShadowBox Sim

[한국어](README.md) · **[English](README.en.md)**

**[Play in your browser](https://cgw0331.github.io/shadowbox-sim/)** · **[Download the offline ZIP](https://cgw0331.github.io/shadowbox-sim/ShadowBoxSim.zip)** · [Assemble the Starry Fox](https://cgw0331.github.io/shadowbox-sim/?card=foxlab) · [Creator @cgw0331](https://github.com/cgw0331)

Build a 3D paper card by cutting out shapes, curving the paper and stacking the pieces. Start with a fox, bunny or whale, or choose **My art** to import your own illustration. The workshop is free. Select **ENG** in the upper right to switch the controls to English.

<p align="center"><a href="https://cgw0331.github.io/shadowbox-sim/?card=foxshow"><img src="examples/StarryFox.png" width="320" alt="The assembled Starry Fox with rounded cheeks, a curled tail and a star pin on its scarf."></a></p>

## Assemble the Starry Fox

[Practice shelf](https://cgw0331.github.io/shadowbox-sim/?card=foxlab) · [Rotate the finished example](https://cgw0331.github.io/shadowbox-sim/?card=foxshow) · [Editable StarryFox.SB](examples/StarryFox.SB)

1. Choose **Tutorial → Assemble the Starry Fox** to build a 25-piece card in seven steps. For a shorter introduction to cutting and embossing, try **Your First Card**.
2. Choose **Place One** to take the next piece from the shelf. Press `T` to tape it to the paper below. **Full Step** places all the remaining pieces in the current step.
3. Open **Tutorial → Bend the Face** and drag a point on the fox’s forehead or cheeks up or down to change the height. There are five points on the face and 75 on the entire card. The practice card and finished example save separately.

## Plan a physical card · v1.3.0

[Open the Starry Fox cutting plan](https://cgw0331.github.io/shadowbox-sim/?card=foxshow&plan=1)

Choose **Finish → Cutting plan** for a built-in design or your own artwork. Parts can share a card when their cut outlines fit side by side at their original positions on the print. The 25 parts in [Starry Fox](https://cgw0331.github.io/shadowbox-sim/?card=foxshow) need **six identical cards**. Keep one intact for the background and cut the parts from the other five.

1. The plan starts with visible pieces on the workbench. Select **Include shelf** to add stored pieces. Set aside separate stock for decorative frames.
2. Enter the printed image width in millimeters, excluding the virtual border. The height adjusts automatically. The short edge defaults to 63 mm. Choose a gap of 0, 0.3, 0.5 or 1 mm between cuts. The default is 0.5 mm. The plan labels a count as the **minimum** only when verified. Otherwise it suggests a quantity.
3. Save the current page as a **PNG** or get all the templates and assembly steps in an **A4 PDF**. To use the full-size outlines, print at 100% and check that the reference line measures 50 mm.
4. Choose **Print originals** for clean copies of the artwork, laid out on A4 sheets with exterior crop marks. The number of copies matches the plan, including the intact backing.

## Color the cut edges

Choose **Paint → Paint Edges → Side view** to tilt the card. If several pieces are visible, choose **Selected** or **All Visible** before applying a fill.

| Color | Effect |
| --- | --- |
| **Black** | Darken the sides of the paper and spacers to deepen the shadows between layers. |
| **Match Art** | Sample nearby colors from the print. The orange fur and white tip of the tail continue around the edges. |
| **My Color** | Fill the entire edge with one color from your palette. |

To color a single section, pick a color and brush along the edge of the selected piece. A new fill replaces previous brushwork, so apply the fill first if you plan to use both. Use **Reset Color** to restore the original paper edges, or press `Ctrl/⌘ + Z` to undo just the last change.

## Controls

| Action | Control |
| --- | --- |
| Rotate the card / return to a flat view | Right-drag / `0` |
| Zoom / pan while zoomed in | Scroll / hold the wheel and drag |
| Flip the card / bend the selected piece | `F` / `B` |
| Duplicate a piece / apply black tape | `Ctrl/⌘ + D` / `T` |
| Undo / redo | `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z` |

## Save and export

The workshop automatically saves each design in your **browser’s site storage** using `IndexedDB` and `localStorage`. Return to the same address with the same browser profile on the same device to resume. Clearing site data or closing a private browsing session can erase your work.

Choose **Finish** and drag the preview to rotate the card. Scroll to zoom, then hold the wheel and drag to frame the shot.

| Menu | What you get |
| --- | --- |
| **Save PNG** | A still image from the preview angle, including the display frame you chose. |
| **Save GIF** | A looping animation that starts at your preview angle and turns the card one full revolution to the right. |
| **Cutting plan** | Cut outlines for each card and assembly order. Save one page as PNG or the full set as an A4 PDF. |
| **Save 3D Model** | One assembled GLB with the visible paper, painted edges and black tape. Import it into Blender as glTF 2.0. |
| **Save Project** | An editable `.SB` file containing the workbench and the pieces on your shelf. |

The web and offline editions have separate storage. To move between them or to a different browser or device, use **Save Project** first. In the other workshop, click the design name at the top and choose **Open Project**. Imported artwork travels with the file, so check what it contains before sharing.

Use **GIF frames** to choose 24, 48, 72, 96, 120, 144 or 180 frames per turn. The default is 96 and the app remembers the last choice. Each turn lasts 5.76 seconds. Try 48 frames for a quick test or 144 frames (25 fps) for smoother motion.

## Play offline and try GPU acceleration

[Download the offline ZIP](https://cgw0331.github.io/shadowbox-sim/ShadowBoxSim.zip), extract it and double-click **ShadowBoxSim.html**. The file includes the artwork and the code that finds outlines. No installation or internet connection is required.

The workshop and Finish preview skip detailed overlap checks while the camera moves. Fine edges can shift briefly. Release the mouse or pause automatic rotation to restore the precise overlap of bent pieces. PNG and GIF exports always use the detailed calculation.

If the card slows down when you turn it nearly edge-on, try **GPU** in the upper right. This option is available when opening the local file or running a server on your own computer. The public web version shows an explanation when you press the button. WebGL 2 support and performance depend on your graphics hardware and browser settings.

## Make a card with an AI agent

Give an agent that can run Python the [project guide](SKILL.en.md), [recipe reference](tools/README.md) and [fox recipe](examples/fox.json). The workshop needs no model setup or API key. To try the nine-piece example without Python, open [fox.SB](examples/fox.SB) in the workshop.

> Read SKILL.en.md and examples/fox.json. Set the gap under the scarf to 0.4 mm and the gap under the tail to 0.8 mm. Give the star pin a clear resin finish. Save the new JSON and .SB under fresh filenames.

Run these commands from the repository root with Python 3.9 or newer. The tools use the standard library.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
python3 tools/test_make_project.py
```

For custom artwork, supply a PNG and trace the outline of each piece. The recipe sets the tape material and spacing. To move pieces as a group, attach them with **Glue** in the workshop.

## Development and deployment

Run the following command from the repository root, then open the [local workshop](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

To build a self-contained offline HTML file, run this command.

```sh
python3 tools/build_offline.py --output ShadowBoxSim.html
```

The public game is a static site served from `/docs` on `main`. To publish a fork, open [GitHub Pages settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and choose **Settings → Pages → Deploy from a branch → main → /docs**. Before publishing, review the files and make sure you can distribute the artwork and code.
