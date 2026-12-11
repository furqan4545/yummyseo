#!/usr/bin/env python3
"""Is anyone searching for this? Free signals, honest labels.
   demand.py phrases.txt|spy.json [--planner export.csv] [--country us] -o demand.json
   1. Google's public search suggestions: does Google itself complete to this phrase (strong / some / none)
   2. --planner: a Google Keyword Planner export (free Google Ads account) -> Google's own monthly searches
   3. BING_WEBMASTER_KEY set -> Bing Webmaster Tools keyword impressions (free account)
   Never estimates a number: no source, no number."""
import argparse, csv, io, json, os, re, urllib.parse
from common import fetch, words


def suggest(q, country):
    s, _, t = fetch("https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=%s&q=%s"
                    % (country, urllib.parse.quote(q)), gap=0.5)
    try:
        return [x.lower() for x in json.loads(t)[1]] if s == 200 else None
    except Exception:
        return None


def signal(p, country):
    own = suggest(p, country)
    if own is None:
        return {"suggest": "unavailable"}
    W = words(p)
    head = " ".join(p.split()[: max(1, len(p.split()) - 1)])
    early = suggest(head, country) if len(p.split()) > 1 else own
    hit = lambda L: any(set(W) <= set(words(x)) for x in (L or []))
    level = "strong" if hit(early) else "some" if hit(own) else "none"
    return {"suggest": level, "related": [x for x in own if x != p][:6]}


def planner(path):
    raw = open(path, "rb").read()
    t = raw.decode("utf-16") if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else raw.decode("utf-8-sig", "ignore")
    L = t.splitlines()
    i = next((i for i, x in enumerate(L) if x.lower().lstrip('"').startswith("keyword") and "monthly" in x.lower()), None)
    if i is None:
        raise SystemExit("No 'Keyword' + 'Avg. monthly searches' row in " + path)
    out = {}
    for r in csv.DictReader(io.StringIO("\n".join(L[i:])), delimiter="\t" if "\t" in L[i] else ","):
        k = next(c for c in r if c.lower().startswith("keyword")); v = next(c for c in r if "monthly" in c.lower())
        if r[k]:
            out[r[k].strip().lower()] = (r[v] or "").strip()
    return out


def bing(p, key, country):
    s, _, t = fetch("https://ssl.bing.com/webmaster/api.svc/json/GetKeywordStats?" + urllib.parse.urlencode(
        {"q": p, "country": country, "language": "en-US", "apikey": key}), gap=0.5)
    try:
        d = json.loads(t)["d"]
        return sum(x.get("Impressions", 0) for x in d[-4:]) if d else None
    except Exception:
        return None


def main():
    a = argparse.ArgumentParser()
    a.add_argument("src"); a.add_argument("--planner"); a.add_argument("--country", default="us")
    a.add_argument("--max", type=int, default=120); a.add_argument("-o", default="demand.json")
    a = a.parse_args()
    if a.src.endswith(".json"):
        ph = [r["phrase"] for r in json.load(open(a.src))["read"] if r.get("phrase")]
    else:
        ph = [x.strip().lower() for x in open(a.src) if x.strip()]
    ph = list(dict.fromkeys(ph))[: a.max]
    P = planner(a.planner) if a.planner else {}
    key, out = os.environ.get("BING_WEBMASTER_KEY"), {}
    for p in ph:
        r = signal(p, a.country)
        if p in P:
            r["google_monthly"] = P[p]
        if key:
            b = bing(p, key, a.country)
            if b is not None:
                r["bing_impressions_recent"] = b
        out[p] = r
    json.dump(out, open(a.o, "w"), indent=1, ensure_ascii=False)
    n = {k: sum(1 for r in out.values() if r["suggest"] == k) for k in ("strong", "some", "none", "unavailable")}
    print(len(out), "phrases |", n, "| exact numbers:", sum("google_monthly" in r for r in out.values()))


if __name__ == "__main__":
    main()
