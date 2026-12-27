#!/usr/bin/env python3
"""只读测量局部图案的可见宽高、色块与封闭留白。需要 Pillow，不做识字或图像修改。"""
import argparse
from collections import deque
import json
from pathlib import Path


def measure(mask, w, h, min_area=1):
    """Raw ink bounds, 4-connected ink and 8-connected negative space."""
    if w <= 0 or h <= 0 or len(mask) != w*h or min_area < 1:
        raise ValueError("掩码尺寸或面积无效")
    if mask.count(0) + mask.count(1) != len(mask):
        raise ValueError("掩码只允许 0 或 1")
    # Add a one-pixel sentinel to avoid wrapping between adjacent rows.
    stride = w + 2
    grid = bytearray(stride * (h + 2))
    left, top, right, bottom = w, h, 0, 0
    for y in range(h):
        row = mask[y*w:(y+1)*w]
        if 1 in row:
            left = min(left, row.index(1))
            right = max(right, row.rindex(1)+1)
            top = min(top, y)
            bottom = y + 1
        start = (y + 1)*stride + 1
        grid[start:start+w] = row.translate(_CODES)
    if not right:
        raise ValueError("未选中任何油墨像素，请检查范围、颜色和透明度")
    direct = (-1, 1, -stride, stride)
    all_sides = direct + (-stride-1, -stride+1, stride-1, stride+1)
    components = holes = 0
    for i in range(len(grid)):
        code = grid[i]
        if not code:
            continue
        grid[i] = 0
        queue = deque([i])
        count, edge = 0, False
        steps = direct if code == 1 else all_sides
        while queue:
            j = queue.popleft()
            count += 1
            if code == 2 and not edge:
                y, x = divmod(j, stride)
                edge = x in (1, w) or y in (1, h)
            for step in steps:
                n = j + step
                if grid[n] == code:
                    grid[n] = 0
                    queue.append(n)
        if count >= min_area:
            if code == 1:
                components += 1
            elif not edge:
                holes += 1
    return {"bounds": [left, top, right, bottom], "width": right-left, "height": bottom-top,
            "touches_edge": left == 0 or top == 0 or right == w or bottom == h,
            "ink_pixels": mask.count(1), "components": components, "holes": holes}


# Zero marks padding or already visited pixels in the flood fill.
_CODES = bytes.maketrans(b"\x00\x01", b"\x02\x01")


def inspect(file, box, low, high, alpha, min_area):
    from PIL import Image
    if not 1 <= alpha <= 255 or any(not 0 <= a <= b <= 255 for a, b in zip(low, high)):
        raise ValueError("请使用 0 至 255 的 RGB 范围及 1 至 255 的可见透明度下限")
    with Image.open(file) as image:
        width, height = image.size
        x0, y0, x1, y1 = box or (0, 0, width, height)
        if not (0 <= x0 < x1 <= width and 0 <= y0 < y1 <= height):
            raise ValueError("坐标超出原图，或右下端点小于等于左上端点")
        w, h = x1-x0, y1-y0
        if w*h > 16_777_216:
            raise ValueError("请用 --box 圈出不超过 16777216 像素的局部")
        rgba = image.convert("RGBA")
        read = rgba.load()
        r0, g0, b0 = low
        r1, g1, b1 = high
        mask = bytearray()
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = read[x, y]
                mask.append(a >= alpha and r0 <= r <= r1 and g0 <= g <= g1 and b0 <= b <= b1)
    result = measure(mask, w, h, min_area)
    result["bounds"] = [a+b for a, b in zip(result["bounds"], (x0, y0, x0, y0))]
    return {"image_size": [width, height], "box": [x0, y0, x1, y1],
            "rgb_min": low, "rgb_max": high, "alpha_min": alpha, "min_area": min_area, **result}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("image", type=Path)
    cli.add_argument("--box", type=int, nargs=4, metavar=("X0", "Y0", "X1", "Y1"),
                     help="原图左上角为原点，右下界不含。默认全图")
    cli.add_argument("--rgb-min", type=int, nargs=3, required=True, metavar=("R", "G", "B"))
    cli.add_argument("--rgb-max", type=int, nargs=3, required=True, metavar=("R", "G", "B"))
    cli.add_argument("--alpha-min", type=int, default=128)
    cli.add_argument("--min-area", type=int, default=1, help="计数的最小像素面积。宽高仍用全部匹配像素")
    args = cli.parse_args()
    try:
        from PIL import Image
    except ImportError:
        cli.exit(2, "此可选工具需要 Pillow。也可以直接读图并记录测量端点。\n")
    try:
        report = inspect(args.image, args.box, args.rgb_min, args.rgb_max, args.alpha_min, args.min_area)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        cli.exit(2, f"未能测量。{exc}\n")
    print(json.dumps(report, ensure_ascii=False))
