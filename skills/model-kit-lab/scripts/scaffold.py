#!/usr/bin/env python3
"""从 skill 的模板创建三维拆解台。遇到已有文件整批停止。"""
import argparse
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from research import public_link

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "viewer"


def create(args):
    if args.manual and not public_link(args.manual):
        raise ValueError("manual 仅接受无账号、无密钥的公开 HTTP(S) 手册链接")
    owner = args.copyright_owner.strip()
    if not owner:
        owner = "万代" if urlsplit(args.manual).hostname == "manual.bandai-hobby.net" else "原权利人"
    target = args.target.expanduser().resolve()
    if target == TEMPLATE or TEMPLATE in target.parents:
        raise ValueError("请在技能模板外建立新项目")
    if not all((TEMPLATE/f).is_file() for f in ["kit.js", "model.json", "package.json", "public/index.html"]):
        raise ValueError("模板未完整导出，按 SKILL.md 直接实现或使用完整 ZIP")
    files = sorted(p.relative_to(TEMPLATE) for p in TEMPLATE.rglob("*") if p.is_file() and
                   not any(s in {".git", "node_modules", "dist", "__pycache__", ".DS_Store"} for s in p.parts))
    for rel in files:
        dest = target / rel
        if dest.is_symlink() or dest.exists():
            raise ValueError(f"发现已有路径 {rel}，未写入任何文件")
        for parent in rel.parents:
            path = target / parent
            if path.is_symlink() or (path.exists() and not path.is_dir()):
                raise ValueError(f"父目录不安全或不可用 {parent}")
    data = json.loads((TEMPLATE/"model.json").read_text(encoding="utf-8"))
    if any([args.name, args.id, args.grade, args.scale, args.edition, args.manual]):
        data.update(id=args.id, name=args.name or args.id or "待核实套件", grade=args.grade,
                    scale=args.scale, edition=args.edition, manual=args.manual,
                    note=args.note or "基于说明书与实拍的结构示意，尺寸待核实")
    data["copyrightOwner"] = owner
    for rel in files:
        dest = target/rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("xb") as dst:
            if str(rel) == "model.json":
                dst.write((json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode("utf-8"))
            else:
                with (TEMPLATE/rel).open("rb") as src:
                    shutil.copyfileobj(src,dst)
    print(f"已创建 {target}，共 {len(files)} 个文件。请核实资料，重写 kit.js 并替换练习件，勿发布样例。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target",type=Path)
    for name in ["id","name","grade","scale","edition","manual","note","copyright-owner"]:
        parser.add_argument("--"+name,default="")
    try:
        create(parser.parse_args())
    except (OSError,ValueError) as e:
        parser.exit(2, f"未能初始化。{e}\n")


if __name__ == "__main__":
    main()
