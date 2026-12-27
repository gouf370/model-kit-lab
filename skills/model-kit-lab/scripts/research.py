#!/usr/bin/env python3
"""生成检索提示或检查人工填写的建模依据。plan 不上网，check 不替人看图。"""
import argparse
import ipaddress
import json
import math
from pathlib import Path
import re
from urllib.parse import urlsplit, parse_qsl, unquote

KINDS = ("同版官方", "同版实拍", "同模共用", "设定", "实测", "作例", "其他")
KEYS = {"product": ["版本", "装配"], "photo": ["局部", "另一角度"],
        "full": ["正面", "侧面", "背面", "尺寸"], "motion": ["展开", "收起", "接口"],
        "effects": ["生长方向", "疏密", "透光", "高光"]}


def subjects(scope, motion, effects):
    return (KEYS["product"] + KEYS["photo"] + (KEYS["full"] if scope == "full" else [])
            + (KEYS["motion"] if motion else []) + (KEYS["effects"] if effects else []))


def plan(args):
    scope = "detail" if args.focus else "full"
    kit = args.kit.strip()
    part = args.focus or ""
    stem = f"{kit} {part}".strip()
    queries = [f"{kit} 公式 品番 取扱説明書 ランナー", f"{stem} 素組み レビュー 背面",
               f"{stem} 素组 实拍 侧面 特写", f"{stem} straight build side rear close up"]
    if not part:
        queries += [f"{kit} 全高 実測 サイズ 全長", f"{kit} 实测 尺寸 比例"]
    if args.motion:
        queries += [f"{stem} 可動 展開 収納 軸 裏側", f"{stem} closed open hinge pin underside"]
    if args.effects:
        queries += [f"{stem} クリアパーツ 接写 透過", f"{stem} clear parts reflection close up"]
    queries += [f"{stem} 分件线 倒角 开口 素组 侧光 特写",
                f"{stem} 裏側 ダクト 段差 エッジ パーツ 接写"]
    marking_scope = "none" if args.no_markings else ("present" if args.markings else "pending")
    if marking_scope != "none":
        queries += [f"{kit} 付属 デカール マーキングシール 転写シール 台紙 ランナー",
                    f"{stem} 贴纸原纸 字体 编号 标志 贴好 实拍",
                    f"{stem} kit decal sheet lettering applied markings close up"]
    review = {"markings": marking_scope, "reason": args.no_markings or "",
              "views": [{"part": part, "camera": "", "before": "", "after": "", "cross_check": ""}],
              "items": []}
    if args.markings:
        review["items"].append({"number": "", "kind": "", "owners": [], "manual": "", "sheet": "",
                                "applied": "", "art": "", "text": "", "lettering": "",
                                "placement": "", "check": "", "uncertainty": ""})
    return {"kit": kit, "scope": scope, "focus": part, "motion": args.motion, "effects": args.effects,
            "mode": "online", "reason": "", "topics": subjects(scope, args.motion, args.effects),
            "suggestions_only": queries, "searches": [], "sources": [], "changes": [], "gaps": [],
            "review": review}


def present(o, key):
    v = o.get(key)
    return (isinstance(v, str) and bool(v.strip())
            and v.strip().lower() not in {"tbd", "todo", "待填", "待定", "…", "...", "?", "无", "未核实"})


def public_link(url):
    if not isinstance(url, str) or re.search(r"[\s\\\x00-\x1f]", url):
        return False
    try:
        p = urlsplit(url)
        host = (p.hostname or "").lower().rstrip(".")
        if p.scheme not in {"http", "https"} or p.username is not None or p.password is not None or "." not in host:
            return False
        if p.port is not None and p.port not in (80, 443):
            return False
        if host.endswith((".local", ".internal", ".test", ".localhost", ".invalid")) or host in ("example.com", "example.net", "example.org"):
            return False
        fields = [re.sub("[^a-z0-9]", "", k.lower()) for raw in [p.query, p.fragment] for k, _ in parse_qsl(raw, keep_blank_values=True)]
        if any(re.search(r"(token|key|auth|password|secret|signature|signed|sig|session|credential|ticket|sessionid|accesscode|cookie)$", k) for k in fields):
            return False
        if re.search(r"(^|[/?&#=_-])(token|key|auth|password|secret|signature|signed|sig|session|credential|access_token|api_key)([=&_-]|$)",unquote(url),re.I):
            return False
        try:
            return ipaddress.ip_address(host).is_global
        except ValueError:
            return not re.fullmatch(r"[\d.]+", host)
    except ValueError:
        return False


def length_pair(pair):
    if not isinstance(pair, list) or len(pair) != 2:
        return False
    try:
        return (all(type(x) in (int, float) and x > 0 and math.isfinite(x) for x in pair)
                and math.isfinite(pair[0] / pair[1]))
    except OverflowError:
        return False


def check_review(review, sources, errors, pending):
    """Separate unverified observations (1) from malformed data (2)."""
    if not isinstance(review, dict):
        errors.append("review 应为对象")
        return
    state = review.get("markings")
    if state not in ("pending", "present", "none"):
        errors.append("review.markings 应为 pending、present 或 none")
    elif state == "pending":
        pending.append("需查明是否涉及贴花。若没有，请在 review.reason 说明")
    elif state == "none" and not present(review, "reason"):
        pending.append("请说明无贴花的依据或本轮不涉及贴花的原因")
    for field in ("views", "items"):
        rows = review.get(field)
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            errors.append("review."+field+" 应为记录数组")
            return
    if not review["views"]:
        pending.append("缺少同机位精修记录")
    for i, row in enumerate(review["views"], 1):
        if not all(present(row, k) for k in ("part", "camera", "before", "after", "cross_check")):
            pending.append(f"机位 {i} 需写部位、固定取景、改前、改后及换角复核")
    if state == "none" and review["items"]:
        errors.append("标记范围为 none 时不应填写贴花条目")
    if state == "present" and not review["items"]:
        pending.append("缺少主要贴花的原纸、零件与贴后复核记录")
    roles = {"manual": ("贴标图", ("同版官方", "同版实拍")),
             "sheet": ("贴纸原纸", ("同版官方", "同版实拍")),
             "applied": ("贴后实拍", ("同版实拍",))}
    for i, row in enumerate(review["items"], 1):
        label = f"贴花 {i} "
        if "number" not in row or (row["number"] is not None and not present(row, "number")):
            pending.append(label+"请核对贴纸原编号。确实无编号时填 null")
        for field in ("kind", "art", "placement", "check", "uncertainty"):
            if not present(row, field):
                pending.append(label+"待补 "+field)
        owners = row.get("owners")
        if not isinstance(owners, list) or not all(isinstance(o, str) and o.strip() for o in owners):
            errors.append(label+"owners 应为零件实例键数组")
        elif not owners:
            pending.append(label+"未确认承载零件")
        elif len(set(owners)) != len(owners):
            errors.append(label+"零件实例键重复，跨件请分别记录")
        if "text" not in row or row["text"] is not None:
            if not present(row, "text"):
                pending.append(label+"文字未判读。纯图形的 text 填 null")
            elif not present(row, "lettering"):
                pending.append(label+"有可读文字，需说明字形、笔画和间距")
        for field, (topic, kinds) in roles.items():
            ref = row.get(field)
            if ref is None or ref == "":
                pending.append(label+"缺少"+topic)
            elif not isinstance(ref, str) or ref not in sources:
                errors.append(label+field+" 无法回查来源")
            else:
                src = sources[ref]
                tags = src.get("covers")
                if src["kind"] not in kinds or not isinstance(tags, list) or topic not in tags:
                    pending.append(label+ref+" 未提供同版"+topic+"依据")
        ratios = row.get("ratios", [])
        if not isinstance(ratios, list):
            errors.append(label+"ratios 应为数组")
            continue
        for ratio in ratios:
            if not isinstance(ratio, dict) or not all(present(ratio, k) for k in ("feature", "base", "source")):
                errors.append(label+"比例需标出观察项、基准和来源编号")
                continue
            if ratio["source"] not in sources:
                errors.append(label+"比例来源无法回查")
            for field in ("reference", "render"):
                pair = ratio.get(field)
                if not length_pair(pair):
                    errors.append(label+field+" 应为同图内的两项正长度 [观察值, 基准值]")


def check(d, require_review=False):
    if not isinstance(d, dict):
        return 2, ["根节点应为对象"]
    errors, pending = [], []
    mode, scope = d.get("mode"), d.get("scope")
    if not present(d, "kit") or scope not in ("full", "detail") or (scope == "detail" and not present(d, "focus")):
        errors.append("请填套件、范围 full/detail 及局部任务的 focus")
    if mode not in ("online", "blocked", "local"):
        errors.append("mode 应为 online、blocked 或 local")
    elif mode != "online":
        if not present(d, "reason"):
            errors.append("未联网时需说明限制")
        pending.append("本轮联网核对未完成，交付时标明依据范围")
    if any(type(d.get(k)) is not bool for k in ("motion", "effects")):
        errors.append("motion 和 effects 需填布尔值")
    for k in ("searches", "sources", "changes", "gaps"):
        if not isinstance(d.get(k), list) or not all(isinstance(i, dict) for i in d[k]):
            errors.append(k+" 应为记录数组")
    if errors:
        return 2, errors
    questions = subjects(scope, d["motion"], d["effects"])
    extra = d.get("topics", [])
    if not isinstance(extra, list) or not all(isinstance(t, str) and t.strip() for t in extra):
        return 2, ["topics 应为观察项目名称数组"]
    questions = list(dict.fromkeys(questions + extra))
    covered, source_map, found, gap_map = set(), {}, set(), set()
    for i, src in enumerate(d["sources"], 1):
        if not (all(present(src,k) for k in ("id", "locator", "observation"))
                and src.get("kind") in KINDS and src.get("reviewed") is True):
            errors.append(f"来源 {i} 缺少编号、类型、已查阅标记、原图/页码定位或具体观察")
            continue
        label = src["id"]
        if label in source_map:
            errors.append("来源编号重复 "+label)
        source_map[label] = src
        if src.get("url"):
            if not public_link(src["url"]):
                errors.append(label+" 请只记录无凭据的公开网址")
        elif not present(src, "local_ref"):
            errors.append(label+" 请填写公开来源或非敏感本地资料代号")
        if src["kind"] == "同模共用" and not present(src, "match"):
            errors.append(label+" 请说明板号、形状及接口为何属于同模共用")
        tags = src.get("covers")
        if not isinstance(tags, list) or not tags or not all(isinstance(k, str) for k in tags):
            errors.append(label+" 缺少 covers 观察项目")
        elif src["kind"] in ("同模共用", "作例", "设定") and "版本" in tags:
            errors.append(label+" 不能用旁证代替本套件身份核实")
        else:
            covered.update(tags)
    for i, row in enumerate(d["searches"], 1):
        if not all(present(row, key) for key in ("query","channel","result")):
            errors.append(f"检索 {i} 需实际查询词、渠道和结果")
        if row.get("purpose") not in ("版本", "实拍", "专题"):
            errors.append(f"检索 {i} 请区分版本、实拍或专题")
        else:
            found.add(row["purpose"])
    if mode == "online":
        for k in ("版本", "实拍"):
            if k not in found:
                pending.append("缺少实际检索记录 · "+k)
        if scope == "detail" and "专题" not in found:
            pending.append("还需按指定部位检索")
        if not any(public_link(s.get("url")) for s in source_map.values()):
            pending.append("没有可回溯的网络原文")
        if not any(s["kind"] == "同版实拍" for s in source_map.values()):
            pending.append("未确认同版实拍")
    if not d["changes"]:
        pending.append("没有记录对建模的影响或复查结果")
    for i, change in enumerate(d["changes"], 1):
        if not all(present(change,k) for k in ("part", "decision", "check", "uncertainty")):
            errors.append(f"修订 {i} 需说明部位、决定、复查与不确定处")
        refs = change.get("refs")
        if not isinstance(refs, list) or not refs or any(not isinstance(x,str) or x not in source_map for x in refs):
            errors.append(f"修订 {i} 的依据编号缺少或无法回查")
    for i, gap in enumerate(d["gaps"], 1):
        if not all(present(gap, k) for k in ("topic", "attempt", "impact")):
            errors.append(f"缺口 {i} 需写清主题、尝试及影响")
        else:
            gap_map.add(gap["topic"])
    if "review" in d:
        check_review(d["review"], source_map, errors, pending)
        if (isinstance(d["review"], dict) and d["review"].get("markings") == "present"
                and mode == "online" and "专题" not in found and scope != "detail"):
            pending.append("还需实际检索同版原纸和贴后实拍")
    elif require_review:
        pending.append("旧记录缺少 review，请补上同机位和贴花复核")
    if gap_map:
        pending.append("已披露缺口 · "+"、".join(sorted(gap_map)))
    missing = [k for k in questions if k not in covered and k not in gap_map]
    if missing:
        pending.append("待补查或注明缺口 · "+"、".join(missing))
    return (2 if errors else (1 if pending else 0)), errors+pending


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cmd = cli.add_subparsers(dest="command", required=True)
    p = cmd.add_parser("plan", help="输出检索草稿，不调用网络")
    p.add_argument("kit")
    p.add_argument("--focus", default="")
    p.add_argument("--motion", action="store_true")
    p.add_argument("--effects", action="store_true")
    marks = p.add_mutually_exclusive_group()
    marks.add_argument("--markings", action="store_true", help="列出贴花、图案和字形复核字段")
    marks.add_argument("--no-markings", metavar="原因", help="本轮无贴花或不涉及，说明依据")
    checker = cmd.add_parser("check", help="核查已填记录，返回 0 完整、1 有缺口、2 有误")
    checker.add_argument("file", type=Path)
    checker.add_argument("--require-review", action="store_true", help="同时核对旧记录有无本轮精修复核")
    a = cli.parse_args()
    if a.command == "plan":
        print(json.dumps(plan(a),ensure_ascii=False,indent=2))
        return
    try:
        data = json.loads(a.file.read_text(encoding="utf-8-sig"))
        status, issues = check(data, a.require_review)
    except (ValueError, OSError) as e:
        cli.exit(2, f"资料索引读取失败。{e}\n")
    print(["记录齐备", "仍有缺口", "记录有误"][status]+"。仅检查资料记录，不能证明查询事实、图像内容或模型精度。")
    for issue in issues:
        print("·",issue)
    if status != 2:
        for item in data.get("review", {}).get("items", []):
            for r in item.get("ratios", []):
                ref = r["reference"][0] / r["reference"][1]
                value = r["render"][0] / r["render"][1]
                print(f'· {item.get("number") or "无编号"} {r["feature"]} / {r["base"]}　'
                      f'参考 {ref:.1%}　渲染 {value:.1%}　相差 {(value-ref)*100:+.1f} 个百分点')
    raise SystemExit(status)


if __name__ == "__main__":
    main()
