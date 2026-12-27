#!/usr/bin/env python3
"""按 PDF 文件页序导出图片。输出只用于读图，保存在网站发布目录外。"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess


def selection(words, count):
    if not words:
        return list(range(1, count + 1))
    result = []
    for token in ",".join(words).split(","):
        if not re.fullmatch(r"\d+(?:-\d+)?", token):
            raise ValueError("页码示例为 2 4 7-10 或 2,4")
        n = [int(x) for x in token.split("-")]
        if not 1 <= n[0] <= n[-1] <= count:
            raise ValueError(f"页序 {token} 超出 1–{count} 或顺序有误")
        result.extend(range(n[0], n[-1] + 1))
    return list(dict.fromkeys(result))


def render(pdf, out, pages, size, rotate):
    pdf = pdf.resolve()
    with pdf.open("rb") as f:
        if b"%PDF-" not in f.read(1024):
            raise ValueError("文件缺少 PDF 头标识")
    try:
        import pymupdf as fitz
    except ImportError:
        try:
            import fitz
        except ImportError:
            fitz = None
    doc = None
    if fitz and hasattr(fitz, "open") and hasattr(fitz, "Matrix"):
        doc = fitz.open(pdf)
        if doc.needs_pass:
            doc.close()
            raise ValueError("文件需要密码，请使用有权读取的版本")
        count = len(doc)
    else:
        env = dict(os.environ, LC_ALL="C")
        output = subprocess.check_output(["pdfinfo", str(pdf)], env=env)
        count = int(re.search(rb'Pages:\s*(\d+)', output)[1])
        if rotate:
            raise ValueError("额外旋转需使用 PyMuPDF，或在读图工具中旋转")
    try:
        numbers = selection(pages, count)
        out = out.resolve()
        out.mkdir(parents=True, exist_ok=True)
        rows = []
        paths = [out / f"p{n:03d}-{size}-r{rotate}.png" for n in numbers]
        if any(path.exists() for path in paths):
            raise ValueError("已有同名页图，请使用其他目录或另一种分辨率")
        for n, path in zip(numbers, paths):
            if doc is not None:
                page = doc[n - 1]
                zoom = size / max(page.rect.width, page.rect.height)
                matrix = fitz.Matrix(zoom, zoom).prerotate(rotate)
                page.get_pixmap(matrix=matrix, alpha=False, colorspace=fitz.csRGB).save(path)
            else:
                subprocess.run(["pdftoppm", "-png", "-singlefile", "-f", str(n), "-l", str(n),
                                "-scale-to", str(size), str(pdf), str(path.with_suffix(""))], check=True)
            rows.append({"pdf_page": n, "file": path.name})
        return {"total_pdf_pages": count, "exported": rows, "reviewed": False}
    finally:
        if doc is not None:
            doc.close()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("pdf", type=Path)
    cli.add_argument("workdir", type=Path)
    cli.add_argument("numbers", nargs="*", help="从 1 开始的文件页序")
    cli.add_argument("--pages", nargs="+", help="也可用 2 4 7-10")
    cli.add_argument("--size", type=int, default=950, help="长边像素，范围 128 至 6000")
    cli.add_argument("--rotate", type=int, choices=[0, 90, 180, 270], default=0)
    a = cli.parse_args()
    if not 128 <= a.size <= 6000:
        cli.error("长边应为 128 至 6000 像素")
    try:
        print(json.dumps(render(a.pdf, a.workdir, a.pages or a.numbers, a.size, a.rotate),
                         ensure_ascii=False, indent=2))
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as e:
        cli.exit(2, f"无法导出页图。请检查 PDF、页序、PyMuPDF 或 Poppler。{e}\n")


if __name__ == "__main__":
    main()
