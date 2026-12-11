#!/usr/bin/env python3
"""What to write next, with proof that people search it.
   topics.py [ideas.txt] [--work yummyseo] [--country us]     ideas: one search per line, things the product really does"""
import argparse, json, os, re
import blog, links, research
from common import overlap
from demand import signal

ASK = re.compile(r"\b(best|alternative|vs|free app|open source|app for|software|recommend)", re.I)


def build(work, ideas=(), country="us"):
    R, C = research.load(work), links._j(os.path.join(work, "fixes-claude.json"), {})
    old = {t["phrase"]: t for t in links._j(os.path.join(work, "topics.json"), [])}
    no = {x.lower() for x in C.get("not_for_us", [])}
    mine = [x["phrase"] for x in (R["you"] or {}).get("list", []) if x["phrase"]]
    out = {}
    for g in R["gap"]:
        if not g["have"] and g["demand"] in ("strong", "some"):
            out[g["phrase"]] = {"phrase": g["phrase"], "demand": g["demand"], "ways": len(g["related"])}
    for p in [x.strip().lower() for x in ideas if x.strip()]:
        if p in out or p in old:
            continue
        d = signal(p, country)
        out[p] = {"phrase": p, "demand": d["suggest"], "ways": len(d.get("related", []))}
    out = {**old, **out}
    keep = []
    for t in out.values():
        if t["phrase"] in no or t["demand"] not in ("strong", "some") or any(overlap(t["phrase"], m) >= 0.99 for m in mine):
            continue
        t["kind"] = "ai" if ASK.search(t["phrase"]) else "google"
        keep.append(t)
    keep.sort(key=lambda t: (t["demand"] != "strong", -t["ways"]))
    links.save(os.path.join(work, "topics.json"), keep)
    return keep


def view(work, posts):
    """Not written yet."""
    taken = [p.get("search", "").lower() for p in posts] + [p["title"].lower() for p in posts]
    return [t for t in links._j(os.path.join(work, "topics.json"), []) if not any(overlap(t["phrase"], x) >= 0.99 and overlap(x, t["phrase"]) >= 0.7 for x in taken if x)]


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("ideas", nargs="?"); ap.add_argument("--work", default="yummyseo"); ap.add_argument("--country", default="us"); a = ap.parse_args()
    T = build(a.work, open(a.ideas, encoding="utf-8") if a.ideas else (), a.country)
    print("%d searches to write for, %d strong, %d asked to AI" % (len(T), sum(t["demand"] == "strong" for t in T), sum(t["kind"] == "ai" for t in T)))
