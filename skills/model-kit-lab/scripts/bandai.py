#!/usr/bin/env python3
"""只检索万代公开取说目录。搜索结果是候选，不代替读图或查询实拍。"""
import argparse
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

BASE = "https://manual.bandai-hobby.net"
MB = 1024 * 1024


def allowed(url):
    p = urlsplit(url)
    if (p.scheme != "https" or p.netloc != "manual.bandai-hobby.net"
            or not re.fullmatch(r"/(?:menus/detail/\d+|pdf/\d+\.pdf)?", p.path)):
        raise ValueError("仅可请求万代公开目录、单品页与官方 PDF")


class CatalogRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        allowed(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, limit=5*MB):
    allowed(url)
    req = Request(url, headers={"User-Agent": "ModelKitLab/1.0 (+manual research)"})
    with build_opener(CatalogRedirect()).open(req, timeout=35) as response:
        allowed(response.url)
        data = response.read(limit + 1)
    if len(data) > limit or not data:
        raise ValueError("官方响应为空或过大，请检查原链接")
    return data


def strip_tags(fragment):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", fragment)).split())


class Results(HTMLParser):
    def __init__(self):
        super().__init__()
        self.items = {}
        self.item = None

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            link = urljoin(BASE, dict(attrs).get('href') or "")
            m = re.fullmatch(re.escape(BASE) + r"/menus/detail/([0-9]+)(?:[?#].*)?", link)
            self.item = m.group(1) if m else None
            if self.item:
                self.items.setdefault(self.item, [])

    def handle_data(self, data):
        if self.item and data.strip():
            self.items[self.item].append(" ".join(data.split()))

    def handle_endtag(self, tag):
        if tag == "a":
            self.item = None


def search(term):
    term = term.strip()
    if not term or len(term) > 180 or re.search(r"://|[?#@]|[\r\n]", term):
        raise ValueError("请输入公开商品名、品番或 JAN，勿传网址、账号或私人资料")
    url = BASE + "/?" + urlencode({"freeword": term})
    page = fetch(url).decode("utf-8-sig")
    parser = Results()
    parser.feed(page)
    items = [{"manual_id": key, "label": " · ".join(label),
              "detail": f"{BASE}/menus/detail/{key}"} for key, label in parser.items.items() if label]
    if not items and not re.search(r"(?<!\d)0\s*件|見つかりません|該当.*ありません|一致する.*ありません", strip_tags(page)):
        raise ValueError("未识别出目录结构，不能据此判断该产品不存在")
    return {"action": "catalog_search", "query": term, "url": url,
            "candidates_first_page": items, "next": "核对完整品名、品番和比例后，再用 detail 查看。另搜同版实拍。"}


def detail(number, output=None):
    if not re.fullmatch("[0-9]{1,12}", number):
        raise ValueError("detail 参数应为核实过的说明书库编号")
    if output and output.exists():
        raise ValueError("PDF 已存在，不覆盖")
    url = f"{BASE}/menus/detail/{number}"
    page = fetch(url).decode("utf-8-sig")
    title = re.search(r"<h2\b[^>]*\bel_title\b[^>]*>(.*?)</h2>", page, re.I | re.S)
    rows = re.findall(r"<dt\b[^>]*>(.*?)</dt>\s*<dd\b[^>]*>(.*?)</dd>", page, re.I | re.S)
    fields = {strip_tags(k): strip_tags(v) for k, v in rows if strip_tags(k)}
    if not title or not fields:
        raise ValueError("未读到产品名称与信息，核对官方页面或改用其他公开来源")
    advertised = re.findall(r'/pdf/([0-9]+)\.pdf\b', unescape(page))
    pdf = f"{BASE}/pdf/{number}.pdf" if number in advertised else None
    info = {"action": "detail", "manual_id": number, "title": strip_tags(title[1]), "fields": fields,
            "detail": url, "pdf": pdf, "cover_reviewed": False}
    if output:
        if not pdf:
            raise ValueError("该页未列出相同编号的公开 PDF，请重新核对")
        data = fetch(pdf, 100*MB)
        if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-4096:]:
            raise ValueError("返回的内容不是完整的 PDF，未保存")
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as f:
            f.write(data)
        info["saved_bytes"] = len(data)
    info["next"] = "实际打开封面、板件表及关键装配页核对。目录不证明装配方式、尺寸或实拍外观。"
    return info


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cmd = cli.add_subparsers(dest="command", required=True)
    cmd.add_parser("search", help="用公开商品名、品番或 JAN 检索第一页").add_argument("term")
    p = cmd.add_parser("detail", help="核对说明书库编号与商品信息")
    p.add_argument("number")
    p.add_argument("--save-pdf", type=Path, help="仅保存同页列出的官方 PDF，目标须位于发布目录外")
    a = cli.parse_args()
    try:
        result = search(a.term) if a.command == "search" else detail(a.number, a.save_pdf)
    except (ValueError, OSError, UnicodeError) as e:
        cli.exit(2, f"官方目录查询未完成。{e}\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
