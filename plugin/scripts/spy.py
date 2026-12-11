#!/usr/bin/env python3
"""List every page a site publishes (from its own sitemap), read them, guess the search each page targets.
   spy.py competitor.com [--read 150] [--only /blog/] -o competitor.json"""
import argparse, collections, concurrent.futures as cf, html, json, re, sys, time, urllib.parse
from common import allowed, fetch, host, robots_text, strip


def sitemap(url, seen, log):
    if url in seen or len(seen) > 150:
        return []
    seen.add(url)
    s, _, t = fetch(url, gap=0.15)
    if s != 200 or "<loc>" not in t:
        log.append((url, s)); return []
    if "<sitemapindex" in t:
        out = []
        for u in re.findall(r"<loc>\s*(.*?)\s*</loc>", t, re.S):
            out += sitemap(clean(u), seen, log)
        return out
    out = []
    for b in re.findall(r"<url>.*?</url>", t, re.S):
        u = re.search(r"<loc>\s*(.*?)\s*</loc>", b, re.S)
        m = re.search(r"<lastmod>\s*(.*?)\s*</lastmod>", b, re.S)
        if u:
            out.append((clean(u.group(1)), m.group(1)[:10] if m else ""))
    return out


def clean(u):
    return html.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", u)).strip()


def phrase(url, title, h1, brand):
    """Best guess at the search a page wants. A 2-6 word page address is usually the keyword itself; else the title."""
    slug = urllib.parse.unquote(urllib.parse.urlsplit(url).path.rstrip("/").split("/")[-1])
    slug = re.sub(r"[-_+]+", " ", re.sub(r"\.\w+$", "", slug)).lower()
    slug = re.sub(r"\b20\d\d\b|^\d+\s", "", slug)
    slug = re.sub(r"\s+", " ", slug).strip()
    if 2 <= len(slug.split()) <= 6 and not re.search(r"[0-9a-f]{8}", slug):
        return slug
    parts = [p for p in re.split(r"\s[|\u2013\u2014\-\u00b7]\s|\s*:\s", title or h1) if p.strip()]
    parts = [p for p in parts if re.sub(r"[^a-z0-9]", "", p.lower()) != brand] or parts
    p = re.sub(r"\b(in )?20\d\d\b|[()\[\]]", "", parts[0] if parts else "")
    p = re.sub(r"\s+", " ", re.sub(r"^\s*\d+\+?\s+", "", p)).strip(" .,!?").lower()
    return p if p and len(p.split()) <= 9 else slug


def walk(root, limit):
    """No sitemap: follow the site's own links, politely, two levels deep."""
    seen, todo = {}, [root + "/"]
    for _ in range(2):
        nxt = []
        for u in todo:
            if len(seen) >= limit:
                break
            if u in seen or not allowed(u):
                continue
            s, f, t = fetch(u)
            seen[u] = ""
            if s == 200:
                for h in re.findall(r"<a\b[^>]*?href\s*=\s*[\"']([^\"'#?]+)", t, re.I):
                    v = urllib.parse.urljoin(f, html.unescape(h))
                    if host(v) == host(root) and v.startswith("http") and not re.search(r"\.(png|jpe?g|svg|webp|pdf|zip|css|js|xml|ico|mp4|dmg)$", v, re.I):
                        nxt.append(v.rstrip("/") + ("/" if urllib.parse.urlsplit(v).path in ("", "/") else ""))
        todo = list(dict.fromkeys(nxt))
    for u in todo:
        if len(seen) < limit:
            seen.setdefault(u, "")
    return seen


def read(page, brand):
    u, mod = page
    r = {"url": u, "lastmod": mod}
    if not allowed(u):
        r["status"] = "robots.txt says no"; return r
    s, final, t = fetch(u)
    r["status"] = s
    if s != 200:
        return r
    g = lambda rx: strip((re.search(rx, t, re.I | re.S) or [0, ""])[1])
    r["title"], r["h1"] = g(r"<title[^>]*>(.*?)</title>"), g(r"<h1[^>]*>(.*?)</h1>")
    r["h2"] = [strip(x) for x in re.findall(r"<h2[^>]*>(.*?)</h2>", t, re.I | re.S)][:20]
    body = re.sub(r"<(script|style|nav|footer|header|svg)\b.*?</\1>", " ", t, flags=re.I | re.S)
    r["words"] = len(strip(body).split())
    r["phrase"] = phrase(u, r["title"], r["h1"], brand)
    return r


def main():
    a = argparse.ArgumentParser()
    a.add_argument("domain"); a.add_argument("--read", type=int, default=150)
    a.add_argument("--only", default="", help="regex: read only addresses that match"); a.add_argument("-o", default="")
    a = a.parse_args()
    dom = re.sub(r"^https?://", "", a.domain).strip("/")
    root = "https://" + dom
    t0, log = time.time(), []
    roots = re.findall(r"(?im)^\s*sitemap:\s*(\S+)", robots_text(root)) or [root + "/sitemap.xml", root + "/sitemap_index.xml"]
    pages, seen = {}, set()
    for r in roots:
        for u, m in sitemap(r, seen, log):
            if host(u).endswith(host(root)):
                pages[u] = m
    no_map = not pages
    if no_map:
        pages = walk(root, a.read)
    if not pages:
        sys.exit("Could not open %s" % dom)
    dates = collections.Counter(m for m in pages.values() if m)
    dated = sum(dates.values())
    section = collections.Counter("/" + urllib.parse.urlsplit(u).path.strip("/").split("/")[0] for u in pages)
    out = {"domain": dom, "from": "its own links (no sitemap)" if no_map else "sitemap", "pages": len(pages), "sections": section.most_common(12), "no_date": len(pages) - dated}
    if dated:
        d, n = dates.most_common(1)[0]
        out["dates_trustworthy"] = n / dated < 0.3
        out["most_common_date"] = [d, n]
    pick = [p for p in sorted(pages.items(), key=lambda p: p[1], reverse=True) if re.search(a.only, p[0], re.I)][: a.read]
    brand = re.sub(r"[^a-z0-9]", "", dom.split(".")[0 if dom.count(".") == 1 else -2])
    with cf.ThreadPoolExecutor(4) as ex:
        out["read"] = list(ex.map(lambda p: read(p, brand), pick))
    out["urls"] = sorted(pages)
    out["seconds"] = round(time.time() - t0, 1)
    if a.o:
        json.dump(out, open(a.o, "w"), indent=1, ensure_ascii=False)
    ok = [r for r in out["read"] if r["status"] == 200]
    print("%s: %d pages from %s, %d read in %.1fs" % (dom, len(pages), out["from"], len(ok), out["seconds"]))
    print("sections:", ", ".join("%s %d" % s for s in out["sections"]))
    print("no date: %d of %d" % (out["no_date"], len(pages)) + ("" if out.get("dates_trustworthy", True) else
          " | WARNING %d pages share %s, so the dates can't be trusted" % (out["most_common_date"][1], out["most_common_date"][0])))
    bad = collections.Counter(str(r["status"]) for r in out["read"] if r["status"] != 200)
    if bad:
        print("not read:", dict(bad))


main()
