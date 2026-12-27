"""Offline regression tests for the evidence records and importable skill."""
import contextlib
import io
from importlib.util import find_spec
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "model-kit-lab"
sys.path.insert(0, str(SKILL / "scripts"))
sys.path.insert(0, str(ROOT / "tools"))
import ink
import package_skill
import research


def read_example(name="example-840.json"):
    return json.loads((SKILL / "references" / name).read_text(encoding="utf-8"))


def draft(*args):
    result = subprocess.run([sys.executable, "-B", str(SKILL/"scripts/research.py"), "plan",
                             "Test 1/24", *args], check=True, capture_output=True, encoding="utf-8")
    return json.loads(result.stdout)


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.data = read_example()
        self.review = self.data["review"]
        self.mark = self.review["items"][0]

    def status(self, expected):
        actual, messages = research.check(self.data, require_review=True)
        self.assertEqual(actual, expected, messages)

    def test_examples_and_backwards_compatibility(self):
        self.status(0)
        old = read_example("example.json")
        code, messages = research.check(old)
        self.assertEqual(code, 1)
        self.assertEqual(len(messages), 1)
        self.assertIn("已披露缺口", messages[0])
        del self.data["review"]
        self.assertEqual(research.check(self.data), (0, []))
        self.status(1)

    def test_plan_is_not_evidence(self):
        plan = draft("--focus", "车门")
        self.assertEqual(plan["review"]["markings"], "pending")
        self.assertTrue(any("decal sheet" in q for q in plan["suggestions_only"]))
        self.assertFalse(plan["sources"] or plan["searches"])
        self.assertEqual(research.check(plan)[0], 1)
        plan = draft("--markings", "--motion", "--effects")
        self.assertIn("lettering", plan["review"]["items"][0])
        self.assertEqual(research.check(plan)[0], 1)
        other = draft("--no-markings", "只改底盘轴套")
        self.assertEqual(other["review"]["markings"], "none")
        self.assertFalse(any("decal sheet" in q for q in other["suggestions_only"]))

    def test_none_requires_reason_but_no_invented_markings(self):
        self.review["markings"] = "none"
        self.status(2)
        self.review["items"] = []
        self.status(1)
        self.review["reason"] = "本轮只复核未贴素组开口"
        self.status(0)

    def test_source_roles_and_gaps(self):
        for field in ["manual", "sheet", "applied"]:
            with self.subTest(role=field):
                original = self.mark[field]
                self.mark[field] = ""
                self.status(1)
                self.mark[field] = "kit"
                self.status(1)
                self.mark[field] = "missing"
                self.status(2)
                self.mark[field] = original
        paper = next(s for s in self.data["sources"] if s["id"] == "paper")
        paper["kind"] = "作例"
        self.status(1)
        paper["kind"] = "同版实拍"
        self.data["gaps"].append({"topic": "微小警告字", "attempt": "原纸与贴后近照", "impact": "不可读"})
        self.status(1)

    def test_missing_words_differ_from_no_words(self):
        del self.mark["lettering"]
        self.status(1)
        self.mark["text"] = ""
        self.status(1)
        self.mark["text"] = None
        self.mark["number"] = None
        self.status(0)

    def test_owners_and_matching_view(self):
        self.mark["owners"] = ["door-l", "door-r"]
        self.status(0)
        self.mark["owners"] = ["door-l", "door-l"]
        self.status(2)
        self.mark["owners"] = []
        self.status(1)
        self.mark["owners"] = ["door-l"]
        self.review["views"][0]["cross_check"] = ""
        self.status(1)

    def test_lengths_are_positive_finite_pairs(self):
        for bad in ([1, 0], [True, 117], [1], [1, float("nan")], [1, float("inf")], {}, None):
            with self.subTest(lengths=bad):
                self.mark["ratios"][0]["reference"] = bad
                self.status(2)
        self.mark["ratios"][0]["reference"] = [1, 200]
        self.status(0)  # A large deviation is not a malformed record.
        self.mark["ratios"][0]["source"] = "not-found"
        self.status(2)

    def test_malformed_review_does_not_crash(self):
        for value in (None, [], {"markings": "present", "items": [1], "views": []}):
            self.data["review"] = value
            self.status(2)
        self.data["review"] = self.review
        self.mark["sheet"] = ["paper"]
        self.status(2)


class InkTests(unittest.TestCase):
    def test_independent_holes_and_open_inner_edge(self):
        # A synthetic 2x2 grid of openings. Removing one corner lets the
        # upper left negative space reach the outside on a diagonal.
        rows = ["0000000", "0111110", "0101010", "0111110", "0101010", "0111110", "0000000"]
        mask = bytearray(map(int, "".join(rows)))
        original = mask.copy()
        report = ink.measure(mask, 7, 7)
        self.assertEqual(report["bounds"], [1, 1, 6, 6])
        self.assertEqual((report["components"], report["holes"]), (1, 4))
        self.assertFalse(report["touches_edge"])
        self.assertEqual(mask, original)
        self.assertEqual(ink.measure(mask, 7, 7, 2)["holes"], 0)
        mask[8] = 0
        self.assertEqual(ink.measure(mask, 7, 7)["holes"], 3)

    def test_edge_pixels_do_not_wrap_or_fake_a_counter(self):
        result = ink.measure(bytearray([0, 0, 1, 1, 0, 0]), 3, 2)
        self.assertEqual((result["components"], result["holes"]), (2, 0))
        self.assertTrue(result["touches_edge"])
        self.assertEqual(result["width"], 3)
        with self.assertRaises(ValueError):
            ink.measure(bytearray([0]), 1, 1)
        with self.assertRaises(ValueError):
            ink.measure(bytearray([1]), 1, 3)

    @unittest.skipUnless(find_spec("PIL"), "Pillow is optional for local image measurements")
    def test_printed_example_measurement(self):
        path = SKILL/"assets"/"case"/"precision-face.png"
        args = ["--rgb-min", "130", "0", "0", "--rgb-max", "235", "115", "115", "--min-area", "20"]
        cmd = [sys.executable, "-B", str(SKILL/"scripts"/"ink.py"), str(path), *args, "--box"]
        def run(*rect):
            return subprocess.run(cmd + list(map(str, rect)), capture_output=True, encoding="utf-8")
        data = path.read_bytes()
        res = run(205, 115, 555, 335)
        self.assertEqual(res.returncode, 0, res.stderr)
        m = json.loads(res.stdout)
        self.assertEqual([m[k] for k in ("width", "height", "components", "holes")], [280, 163, 2, 1])
        self.assertEqual(m["bounds"], [239, 150, 519, 313])
        self.assertFalse(m["touches_edge"])
        self.assertEqual(run(-4, 115, 555, 335).returncode, 2)
        self.assertEqual(run(4, 115, 45, 335).returncode, 2)
        self.assertEqual(path.read_bytes(), data)


class PackageTests(unittest.TestCase):
    def test_references_and_package_members(self):
        files = package_skill.contents(SKILL)
        if (ROOT / ".git").exists():
            out = subprocess.check_output(
                ["git", "ls-files", "--", "skills/model-kit-lab"], cwd=ROOT, encoding="utf-8")
            self.assertEqual(set(files), {s.split("/", 1)[1] for s in out.splitlines()})
        for md in [ROOT/"README.md", SKILL/"SKILL.md", *(SKILL/"references").glob("*.md")]:
            for link in re.findall(r"\]\(([^)]+)\)", md.read_text(encoding="utf-8")):
                if not link.startswith(("http://", "https://", "#")):
                    dest = (md.parent/link.split("#")[0]).resolve()
                    self.assertTrue(dest.exists(), f"{md.name} → {link}")

    def test_importable_repeatable_archives(self):
        entries = package_skill.contents(SKILL)
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            target = Path(d)
            package_skill.package(target)
            zpath = target/"model-kit-lab.zip"
            tpath = target/"model-kit-lab.tar.gz"
            first = (zpath.read_bytes(), tpath.read_bytes())
            package_skill.package(target)
            self.assertEqual(first, (zpath.read_bytes(), tpath.read_bytes()))
            with zipfile.ZipFile(zpath) as z, tarfile.open(tpath) as t:
                self.assertIsNone(z.testzip())
                self.assertIn("model-kit-lab/SKILL.md", z.namelist())
                self.assertEqual(z.namelist(), t.getnames())
                self.assertEqual(z.namelist(), list(entries))
                script = "model-kit-lab/scripts/ink.py"
                self.assertEqual((z.getinfo(script).external_attr >> 16) & 0o777, 0o755)
                self.assertEqual(t.getmember(script).mode, 0o755)
                self.assertFalse(any("node_modules" in p or "/dist/" in p for p in z.namelist()))


if __name__ == "__main__":
    unittest.main()
