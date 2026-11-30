#!/usr/bin/env python3
"""Checks the user's own pages for real SEO problems. Reads only.
   audit.py example.com --you you.json [--max 40] -o audit.json"""
import argparse, collections, datetime as dt, html, json, re, urllib.parse
from common import allowed, fetch, host, strip
from connection import body


def first(rx, t):
    m = re.search(rx, t, re.I | re.S)
    return html.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else ""


def status(u):
    import urllib.request, urllib.error

    class Stay(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a):
            return None
    try:
        with urllib.request.build_opener(Stay).open(urllib.request.Request(u, method="HEAD", headers={"User-Agent": "Mozilla/5.0 (compatible; yummyseo)"}), timeout=15) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Location", "")
    except Exception:
        return 0, ""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("domain"); ap.add_argument("--you", required=True); ap.add_argument("--max", type=int, default=40); ap.add_argument("-o", default="audit.json"); a = ap.parse_args()
    dom = re.sub(r"^https?://", "", a.domain).strip("/")
    root = "https://" + dom
    you = json.load(open(a.you, encoding="utf-8"))
    pages, links, linked = [], collections.defaultdict(set), set()
    for r in you["read"][: a.max]:
        u = r["url"]
        if not allowed(u):
            continue
        s, f, t = fetch(u)
        if s != 200:
            pages.append({"url": u, "status": s})
            continue
        m = re.search(r"<main\b.*?</main>", t, re.S | re.I)
        txt = strip(re.sub(r"<(script|style|svg|nav|header|footer)\b.*?</\1>", " ", m.group(0) if m else t, flags=re.S | re.I))
        imgs = re.findall(r"<img\b[^>]*>", t, re.I)
        pages.append({"url": f, "status": 200, "title": first(r"<title[^>]*>(.*?)</title>", t), "description": first(r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']\s*/?>', t),
                      "h1": len(re.findall(r"<h1\b", t, re.I)), "words": len(txt.split()), "images": len(imgs), "no_alt": sum(not re.search(r"\balt\s*=", i) for i in imgs),
                      "canonical": first(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\'](.*?)["\']', t), "data": bool(re.search(r"application/ld\+json", t)), "noindex": bool(re.search(r'name=["\'](robots|googlebot)["\'][^>]*noindex', t, re.I))})
        for h in re.findall(r'<a\b[^>]*\bhref=["\']([^"\'#]+)', t, re.I):
            v = urllib.parse.urljoin(f, html.unescape(h)).split("#")[0]
            if host(v) == host(root) and v.startswith("http") and not re.search(r"\.(dmg|zip|pdf|png|jpe?g|webp|svg|mp4|txt|xml|json|ico)$", v, re.I):
                links[v].add(f)
                linked.add(v.rstrip("/"))
    P = [p for p in pages if p["status"] == 200]
    moved, broken = [], []
    for v in sorted(links)[:120]:
        s, loc = status(v)
        if s in (301, 302, 307, 308):
            moved.append({"link": v, "to": urllib.parse.urljoin(v, loc), "pages": len(links[v])})
        elif s in (404, 410):
            broken.append({"link": v, "pages": sorted(links[v])[:5]})
    short = lambda u: urllib.parse.urlsplit(u).path or "/"
    titles = collections.Counter(p["title"] for p in P if p["title"])
    legal = re.compile(r"/(privacy|terms|legal|licen[sc]es?|imprint|cookies?)\b", re.I)
    out = {"domain": dom, "date": dt.date.today().isoformat(), "pages": len(P), "checks": [
        ["Pages that do not open", [short(p["url"]) for p in pages if p["status"] != 200]],
        ["Links to a missing page", [short(b["link"]) for b in broken]],
        ["Links that go through a redirect", [short(m["link"]) for m in moved]],
        ["Hidden from Google (noindex)", [short(p["url"]) for p in P if p["noindex"]]],
        ["No title", [short(p["url"]) for p in P if not p["title"]]],
        ["Title too long for Google", [short(p["url"]) for p in P if len(p["title"]) > 62]],
        ["Same title twice", [short(p["url"]) for p in P if titles[p["title"]] > 1]],
        ["No description", [short(p["url"]) for p in P if not p["description"]]],
        ["Description too long", [short(p["url"]) for p in P if len(p["description"]) > 165]],
        ["Not exactly one main heading", [short(p["url"]) for p in P if p["h1"] != 1]],
        ["Almost empty page", [short(p["url"]) for p in P if p["words"] < 100 and not legal.search(p["url"])]],
        ["Pictures without a text", [short(p["url"]) for p in P if p["no_alt"]]],
        ["No structured data", [short(p["url"]) for p in P if not p["data"] and not legal.search(p["url"])]],
        ["No page links to it", [short(p["url"]) for p in P if p["url"].rstrip("/") not in linked and short(p["url"]) != "/"]]],
        "detail": {"moved": moved, "broken": broken, "long_titles": {short(p["url"]): p["title"] for p in P if len(p["title"]) > 62}, "long_descriptions": {short(p["url"]): len(p["description"]) for p in P if len(p["description"]) > 165}, "thin": {short(p["url"]): p["words"] for p in P if p["words"] < 100}},
        "site": {"www": status("https://www." + dom + "/"), "http": status("http://" + dom + "/"), "missing_page": status(root + "/yummyseo-no-such-page")[0]}}
    json.dump(out, open(a.o, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    bad = [(n, x) for n, x in out["checks"] if x]
    print("%s: %d pages checked, %d of %d checks found something" % (dom, len(P), len(bad), len(out["checks"])))
    for n, x in bad:
        print("  %s: %d (%s)" % (n, len(x), ", ".join(x[:4])))
    print("  www:", out["site"]["www"], "| http:", out["site"]["http"], "| missing page gives:", out["site"]["missing_page"])


if __name__ == "__main__":
    main()
