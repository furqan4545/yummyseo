#!/usr/bin/env python3
"""GEO: can AI assistants read and quote this site? Measured, not scored.
   geo.py example.com [--you you.json] [--max 30] -o geo.json
Google says AI Overviews need no special optimization, only a page that is indexed and may show a snippet.
OpenAI says a site that blocks OAI-SearchBot is left out of ChatGPT search answers. So access comes first; the rest only makes a page easy to quote."""
import argparse, datetime as dt, json, re, urllib.robotparser
from common import allowed, fetch, robots_text, strip, words

BOTS = [("Googlebot", "Google Search, AI Overviews and AI Mode", True), ("OAI-SearchBot", "ChatGPT search answers", True), ("Bingbot", "Bing and Copilot", True),
        ("PerplexityBot", "Perplexity answers", True), ("Claude-SearchBot", "Claude's web search", True), ("ChatGPT-User", "ChatGPT opening a page for someone", True),
        ("Claude-User", "Claude opening a page for someone", True), ("GPTBot", "OpenAI training", False), ("ClaudeBot", "Anthropic training", False), ("Google-Extended", "Gemini training", False)]


def quotable(t, title=""):
    """What an assistant would find in this page's HTML, before any JavaScript runs."""
    m = re.search(r"<(main|article)\b.*?</\1>", t, re.S | re.I)
    b = re.sub(r"<(script|style|nav|footer|header|svg|noscript)\b.*?</\1>", " ", m.group(0) if m else t, flags=re.S | re.I)
    paras = [strip(x) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", b, re.S | re.I)]
    first = next((p for p in paras if len(p.split()) >= 8), "")
    h = [strip(x) for x in re.findall(r"<h[23]\b[^>]*>(.*?)</h[23]>", b, re.S | re.I)]
    W = set(words(title or strip((re.search(r"<h1\b[^>]*>(.*?)</h1>", t, re.S | re.I) or ["", ""])[1])))
    n = len(first.split())
    own = re.search(r'rel="canonical" href="https?://([^/"]+)', t)
    host = own.group(1) if own else "-"
    return {"words": len(strip(b).split()), "first_words": n, "answer_first": bool(first) and n <= 60 and (not W or len(W & set(words(first))) >= max(1, round(len(W) * 0.5))),
            "questions": sum(bool(x.endswith("?") or re.match(r"(how|what|why|when|can|is|does|which|where|should)\b", x, re.I)) for x in h), "lists": len(re.findall(r"<(ul|ol)\b", b, re.I)),
            "tables": len(re.findall(r"<table\b", b, re.I)), "numbers": len(re.findall(r"(?<![\w.])\d[\d,.]*\s?(%|KB|MB|GB|ms|s|px|€|\$)?", strip(b))),
            "data": sorted(set(re.findall(r'"@type"\s*:\s*"([A-Za-z]+)"', t))), "date": bool(re.search(r"<time\b|datePublished|dateModified", t)),
            "sources": len({u for u in re.findall(r'href="https?://([^/"]+)', b) if u.replace("www.", "") != host.replace("www.", "")}),
            "noindex": bool(re.search(r'<meta[^>]+name=["\'](robots|googlebot)["\'][^>]*noindex', t, re.I))}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("domain"); ap.add_argument("--you"); ap.add_argument("--max", type=int, default=30); ap.add_argument("-o", default="geo.json"); a = ap.parse_args()
    dom = re.sub(r"^https?://", "", a.domain).strip("/")
    root = "https://" + dom
    txt = robots_text(root)
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(txt.splitlines())
    out = {"domain": dom, "date": dt.date.today().isoformat(), "robots": bool(txt), "bots": [{"name": n, "for": w, "search": s, "allowed": rp.can_fetch(n, root + "/")} for n, w, s in BOTS],
           "llms": fetch(root + "/llms.txt")[0] == 200, "sitemap": bool(re.search(r"(?im)^\s*sitemap:", txt)) or fetch(root + "/sitemap.xml")[0] == 200, "pages": []}
    urls = [r["url"] for r in json.load(open(a.you, encoding="utf-8"))["read"] if r.get("status") == 200] if a.you else [root + "/"]
    for u in urls[: a.max]:
        if allowed(u):
            s, f, t = fetch(u)
            if s == 200:
                out["pages"].append({"url": f, **quotable(t)})
    json.dump(out, open(a.o, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    n = len(out["pages"])
    print("%s: %d of %d search and AI crawlers allowed | %d pages read, %d answer in the first paragraph, %d show almost no text without JavaScript" % (
        dom, sum(b["allowed"] for b in out["bots"] if b["search"]), sum(b["search"] for b in out["bots"]), n, sum(p["answer_first"] for p in out["pages"]), sum(p["words"] < 25 for p in out["pages"])))


if __name__ == "__main__":
    main()
