#!/usr/bin/env python3
"""查询ガンプラ父ちゃん公开的高达拼装评测。仅作补充，不能取代广泛检索与读图。"""
import argparse
from html.parser import HTMLParser
import json
import re
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler

BASE = "https://ganpura-t.com/"


def valid(url):
    u = urlsplit(url)
    return (u.scheme == "https" and u.netloc == "ganpura-t.com"
            and bool(re.fullmatch(r"/(?:[a-zA-Z0-9_-]+/)?", u.path))
            and not u.fragment and (not u.query or (u.path == "/" and u.query.startswith("s="))))


class SameSite(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not valid(newurl):
            raise ValueError("跳转超出这份公开评测目录")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.results = {}
        self.images = {}
        self.title = []
        self.heading = None

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        if tag == "h1":
            self.heading = []
        if tag == "a" and "post-list__link" in a.get("class", "").split():
            url = urljoin(BASE, a.get("href", ""))
            if valid(url) and url != BASE:
                self.results[url] = a.get("title", "")
        if tag == "img" and "wp-image-" in a.get("class", ""):
            url = urljoin(BASE, a.get("data-src") or a.get("src", ""))
            if re.fullmatch(r"https://ganpura-t\.com/wp-content/uploads/[\w./%-]+\.(?:jpe?g|png|webp|avif)", url, re.I):
                self.images[url] = a.get("alt", "")

    def handle_data(self, data):
        if self.heading is not None:
            self.heading.append(data.strip())

    def handle_endtag(self, tag):
        if tag == "h1" and self.heading is not None:
            self.title.extend(self.heading)
            self.heading = None


def lookup(term, article):
    if article:
        url = term
        if not valid(url) or url == BASE or urlsplit(url).query:
            raise ValueError("请给出返回列表中该站文章的完整公开网址")
    else:
        term = term.strip()
        if not term or len(term) > 120 or re.search(r"://|[?#@]|[\r\n]", term):
            raise ValueError("只使用公开套件名或日文关键词")
        url = BASE + "?" + urlencode({"s": term})
    req = Request(url, headers={"User-Agent": "ModelKitLab/1.0 (+public kit review)"})
    with build_opener(SameSite()).open(req, timeout=24) as res:
        if not valid(res.url) or res.headers.get_content_type() != "text/html":
            raise ValueError("非预期页面，请改查其他来源")
        data = res.read(4_000_001)
    if len(data) > 4_000_000:
        raise ValueError("页面过大，未分析")
    page = Links()
    page.feed(data.decode("utf-8-sig"))
    if article:
        if not page.title or not page.images:
            raise ValueError("未识别出正文图，需核实原文")
        return {"article": url, "title": " ".join(page.title), "images_reviewed": False,
                "images": [{"image": loc, "alt": alt} for loc, alt in page.images.items()]}
    return {"action": "review_search", "query": term, "url": url, "first_page_only": True,
            "results": [{"article": loc, "title": title} for loc, title in page.results.items()],
            "next": "逐条核对版本。空列表也可能是网站结构变化，继续跨站检索。索引中的图片尚未审阅。"}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("mode", choices=["search", "images"])
    cli.add_argument("value", help="search 用公开套件词，images 用检索结果中的评测网址")
    a = cli.parse_args()
    try:
        print(json.dumps(lookup(a.value, a.mode == "images"), ensure_ascii=False, indent=2))
    except (ValueError, OSError) as e:
        cli.exit(2, f"评测检索未完成。{e}\n")


if __name__ == "__main__":
    main()
