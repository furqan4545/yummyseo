#!/usr/bin/env python3
"""What they cover that you don't.
   gap.py --them them.json [them-2.json ...] --you you.json [--gsc export.zip|Queries.csv] [--demand demand.json] -o gap.csv
   Search Console only lists searches where you already appear. So 'missing' = they have a page, you have no page
   AND Search Console shows no impression for it."""
import argparse, csv, io, json, re, zipfile
from common import overlap, words


def gsc(path):
    if path.endswith(".zip"):
        z = zipfile.ZipFile(path)
        n = next(x for x in z.namelist() if x.lower().endswith("queries.csv"))
        t = z.read(n).decode("utf-8-sig")
    else:
        t = open(path, encoding="utf-8-sig").read()
    R = list(csv.reader(io.StringIO(t)))
    H = [h.lower() for h in R[0]]
    ii, ip = next(i for i, h in enumerate(H) if "impression" in h), next(i for i, h in enumerate(H) if "position" in h)
    return [(r[0].lower(), int(r[ii].replace(",", "")), float(r[ip].replace(",", "."))) for r in R[1:] if len(r) > ip]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--them", required=True, nargs="+", help="one file per competitor"); a.add_argument("--you", required=True)
    a.add_argument("--gsc"); a.add_argument("--demand"); a.add_argument("-o", default="gap.csv")
    a = a.parse_args()
    them = {"read": [r for f in a.them for r in json.load(open(f))["read"]]}
    you = json.load(open(a.you))
    mine = [(r["url"], " ".join([r.get("phrase", ""), r.get("title", ""), r.get("h1", "")])) for r in you["read"] if r["status"] == 200]
    Q, D = gsc(a.gsc) if a.gsc else [], json.load(open(a.demand)) if a.demand else {}
    rows = []
    for r in them["read"]:
        p = r.get("phrase")
        if not p or r["status"] != 200:
            continue
        best = max(((overlap(p, t), u) for u, t in mine), default=(0, ""))
        q = max((x for x in Q if overlap(p, x[0]) >= 0.8), key=lambda x: x[1], default=None)
        if q and q[2] <= 10:
            st = "covered"
        elif q:
            st = "weak (you are #%.0f)" % q[2]
        elif best[0] >= 0.75:
            st = "you have a page, no impressions" if Q else "covered by a page"
        else:
            st = "missing"
        d = D.get(p, {})
        rows.append({"phrase": p, "status": st, "demand": d.get("suggest", "not checked"), "google_monthly": d.get("google_monthly", ""),
                     "their_page": r["url"], "their_words": r.get("words", ""), "your_page": best[1] if best[0] >= 0.75 else ""})
    uniq = {}  # "create next js app" and "next js create app" are one search
    for r in rows:
        k = frozenset(words(re.sub(r"\bnext\s?js\b", "nextjs", r["phrase"])))
        if k in uniq:
            uniq[k]["also"] += 1
        else:
            uniq[k] = dict(r, also=0)
    rows = list(uniq.values())
    o = {"strong": 0, "some": 1}
    s = lambda r: 0 if r["status"] == "missing" else 1 if r["status"].startswith("weak") else 2
    rows.sort(key=lambda r: (s(r), o.get(r["demand"], 2)))
    w = csv.DictWriter(open(a.o, "w", newline=""), fieldnames=list(rows[0]) if rows else ["phrase"])
    w.writeheader(); w.writerows(rows)
    print(len(rows), "searches |", sum(r["status"] == "missing" for r in rows), "missing |",
          sum(r["status"].startswith("weak") for r in rows), "weak |", "Search Console used" if Q else "no Search Console export given")


main()
