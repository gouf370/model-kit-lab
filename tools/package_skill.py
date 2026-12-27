#!/usr/bin/env python3
"""Build importable skill archives from a checkout or an extracted source ZIP."""
import argparse
import gzip
import io
from pathlib import Path
import tarfile
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "model-kit-lab"
# Explicit allowlist. Adding a new runtime asset requires listing it here.
# The repository test compares this list against the tracked skill files.
FILES = {
    "": ("SKILL.md",),
    "agents": ("openai.yaml",),
    "references": ("research.md", "build.md", "precision.md", "case-4491.md", "case-840.md",
                   "cameras.json", "example.json", "example-840.json"),
    "scripts": ("bandai.py", "ganpura.py", "ink.py", "pages.py", "research.py", "scaffold.py"),
    "assets": ("icon.svg",),
    "assets/case": ("before.jpg", "after.jpg", "precision-rim.png", "precision-face.png",
                    "precision-angle.png"),
    "assets/viewer": ("build.mjs", "finish.js", "kit.js", "main.js", "markings.js",
                      "markings.test.js", "mechanics.js", "model.json", "package.json",
                      "package-lock.json", "proof.mjs", "raster.js", "rig.js", "stage.js", "verify.js"),
    "assets/viewer/public": ("index.html", "lab.css", "mark.svg", "three-license.txt"),
}


def contents(root):
    items = {}
    for directory, names in FILES.items():
        for name in names:
            rel = Path(directory) / name
            file = root / rel
            if not file.is_file() or file.is_symlink() or file.resolve() != root.resolve() / rel:
                raise ValueError(f"技能文件缺失或路径含链接 {rel}")
            items[rel.as_posix()] = file.read_bytes()
    return {"model-kit-lab/"+name: items[name] for name in sorted(items)}


def mode(name):
    return 0o755 if name.startswith("model-kit-lab/scripts/") and name.endswith(".py") else 0o644


def package(output):
    entries = contents(SKILL)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        zpath = Path(tmp) / "model-kit-lab.zip"
        tpath = Path(tmp) / "model-kit-lab.tar.gz"
        with zipfile.ZipFile(zpath, "w") as archive:
            for name, data in entries.items():
                entry = zipfile.ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = (0o100000 | mode(name)) << 16
                archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with gzip.GzipFile(str(tpath), "wb", mtime=0) as stream:
            with tarfile.open(mode="w", fileobj=stream) as archive:
                for name, data in entries.items():
                    entry = tarfile.TarInfo(name)
                    entry.size = len(data)
                    entry.mode = mode(name)
                    archive.addfile(entry, io.BytesIO(data))
        with zipfile.ZipFile(zpath) as z, tarfile.open(tpath, "r:gz") as t:
            if (z.namelist() != list(entries) or t.getnames() != list(entries) or
                    any(z.read(name) != data or t.extractfile(name).read() != data
                        for name, data in entries.items())):
                raise ValueError("打包后内容不一致")
        for file in (zpath, tpath):
            dest = output/file.name
            file.replace(dest)
            print(f"{dest}  {len(entries)} 个文件")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out", type=Path, default=ROOT/"dist", help="构建目录，更新其中的同名安装包")
    args = cli.parse_args()
    try:
        package(args.out)
    except (OSError, ValueError) as e:
        cli.exit(1, f"未能打包。{e}\n")
