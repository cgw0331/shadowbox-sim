# ShadowBox Sim recipes · 작업 파일 만들기

Python 3.9+ 표준 라이브러리만 사용합니다. 먼저 `examples/fox.json`을 복사해 수정하고, 아래 예제처럼 검사하고 변환하세요. 편집기에서 결과물인 `.SB`을 열면 각 조각을 다듬을 수 있습니다. `layers`는 배경 위에 놓는 순서입니다. 구부리기 위치와 다각형 꼭짓점은 원본 이미지 좌측 상단을 기준으로 한 픽셀 좌표입니다. 직접 불러온 PNG 전체가 결과물에 포함됩니다.

Use Python 3.9+ with no extra dependencies. Run from the repository root, or pass paths from any working directory. Open the resulting **.SB** in ShadowBox Sim to inspect and edit each piece. Use a new output name to preserve previous versions.

```sh
python3 tools/make_project.py examples/fox.json --check
python3 tools/make_project.py examples/fox.json -o my-fox.SB
python3 tools/test_make_project.py
```

## Recipe

Specify an optional `title` (up to 64 characters), a `design` or `image`, and `layers`. The editor supplies the full background. List up to 32 extra pieces from back to front. The last piece starts selected. Each piece needs exactly one of these keys.

- `part` selects a bundled cut. The three built-in designs are 1024 × 1536 px.
- `polygon` cuts a closed outline from any image. Supply 3–8192 integer points in order along a simple outline. Closure is automatic.
- `frame` adds a border. For example, `{"frame":{"style":"night","shape":"round","width":42}}`. Styles include `night`, `print`, `ivory` and `wood`. Shapes include `round`, `arch` and `oval`. Width uses the editor's 0–100 slider.

| design | Available part IDs |
| --- | --- |
| fox | moon, star, tail, fox, scarf, mushroom, flowers |
| bunny | butterfly, tulips, bunny, bow, strawberries, flowers, ladybug |
| whale | sun, gulls, stars, whale, fin, boat, wave |

For custom art, set `image` to a PNG path inside the recipe folder, relative to the JSON file. Use at most 1536 px per side, width/height 0.19–5.1, and under 20 MiB after base64 encoding. The entire original PNG is embedded, including metadata. The following sample assumes a 600 × 800 px picture.

```json
{
  "title": "Blue kite",
  "image": "kite.png",
  "layers": [
    {
      "name": "Kite",
      "polygon": [[300, 80], [475, 250], [300, 525], [125, 250]],
      "bond": "black",
      "gap_mm": 0.7,
      "edge": 0.55,
      "bends": [{"x": 300, "y": 250, "radius_mm": 8, "height_mm": 1.2}]
    }
  ]
}
```

## Optional layer settings

| Key | Meaning |
| --- | --- |
| name | Editable label up to 160 characters. Avoid angle brackets, double quotes, ampersands and control characters in labels and titles. |
| offset_px | Placement shift `[right, down]` in pixels. Defaults to `[0, 0]`. |
| bond | `paste`, `tape`, `black` or `foam` add a visual spacer of 0, 0.5, 1 or 2.5 mm respectively. To lock pieces together, attach them in the editor. |
| gap_mm | Overrides spacing in 0.1 mm steps from 0 to 5. Defaults to zero if no bond is set. |
| edge | Edge embossing from 0 (off) to 1. Try 0.55 first. |
| edge_ink | Sidewall color in `#rrggbb` form. |
| resin | Whole-piece finish of `none`, `clear` or `pearl`. |
| bends | Up to 128 points. Each needs `x`, `y`, `radius_mm` (0.3–34), and `height_mm` (−5 to 5). Positive height raises the front. |

All polygon points and bend centers use the original image coordinates, measured right and down from the top left **before** any placement shift. Keep centers on opaque paper. Validation checks bounding boxes, field ranges and PNG headers and checksums. Open the file to confirm image decoding, alignment and the depth effect. Save further edits from the editor under a different filename to preserve them when recompiling.
