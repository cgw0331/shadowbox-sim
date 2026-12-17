"""Run with python3 tools/test_make_project.py from the repository root."""
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "tools" / "make_project.py"


def sample_png():
    def chunk(kind, payload):
        return (struct.pack(">I", len(payload)) + kind + payload
                + struct.pack(">I", zlib.crc32(kind + payload)))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", 32, 32, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress((b"\0" + b"\x1b\x77\xaa" * 32) * 32))
            + chunk(b"IEND", b""))


class RecipeTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.output = self.work / "test.SB"

    def cli(self, *args, success=True):
        result = subprocess.run([sys.executable, CLI, *args], cwd=self.work,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0 if success else 2, result.stderr)
        return result

    def test_example(self):
        path = ROOT / "examples" / "fox.json"
        self.cli(path, "--check")
        self.assertFalse(self.output.exists())
        self.cli(path, "-o", self.output)
        self.assertEqual(json.loads(self.output.read_text(encoding="utf-8")),
                         json.loads(path.with_suffix(".SB").read_text(encoding="utf-8")))

    def test_polygon_and_units(self):
        folder = self.work / "art"
        folder.mkdir()
        (folder / "test.png").write_bytes(sample_png())
        path = folder / "card.json"
        item = {"polygon": [[4, 6], [30, 6], [4, 28]], "bond": "black",
                "bends": [{"x": 11, "y": 10, "radius_mm": 1, "height_mm": -0.2}]}
        recipe = {"image": "test.png", "layers": [item]}
        path.write_text(json.dumps(recipe), encoding="utf-8")
        self.cli(path, "-o", self.output)
        result = json.loads(self.output.read_text(encoding="utf-8"))
        piece = result["state"]["layers"][1]
        self.assertTrue(result["front"]["png"].startswith("data:image/png;base64,"))
        self.assertEqual(piece["custom"]["d"], "M4 6L30 6L4 28Z")
        self.assertEqual(piece["gap"], 1)
        self.assertEqual(piece["ops"], [{"mode": "bend", "points": [[7, 4]], "height": -3, "radius": 15}])
        item["gap_mm"] = 0.55
        path.write_text(json.dumps(recipe), encoding="utf-8")
        self.assertIn("layer 1", self.cli(path, "--check", success=False).stderr)


if __name__ == "__main__":
    unittest.main()
