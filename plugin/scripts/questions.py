#!/usr/bin/env python3
"""The real questions people type into Google around a topic, from Google's public search suggestions. No key.
   questions.py "convert png to jpg" "combine images into pdf" -o questions.json      (or a file with one topic per line)"""
import argparse, json, os, re
from common import words
from demand import suggest

BEFORE = ["", "how to ", "can you ", "why ", "what is the best way to ", "is it safe to "]
AFTER = [" free", " without", " vs", " app", " online"]


def around(topic, country):
    core = re.sub(r"^(how to|how do i|best|what is)\s+", "", topic.lower()).strip()
    W, out = set(words(core)), []
    for q in [b + core for b in BEFORE] + [core + a for a in AFTER]:
        for s in suggest(q, country) or []:
            if s != core and len(W & set(words(s))) >= max(1, round(len(W) * 0.6)) and s not in out:
                out.append(s)
    asks = [s for s in out if re.match(r"(how|can|why|what|is|does|do|which|where|should)\b", s)]
    return {"questions": asks, "also": [s for s in out if s not in asks]}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("topics", nargs="*"); ap.add_argument("--gap", help="gap.csv: take every search in it"); ap.add_argument("--max", type=int, default=40); ap.add_argument("--country", default="us"); ap.add_argument("-o", default="questions.json"); a = ap.parse_args()
    import csv
    T = [r["phrase"] for r in csv.DictReader(open(a.gap, encoding="utf-8"))] if a.gap else []
    for t in a.topics:
        T += [x.strip() for x in open(t, encoding="utf-8") if x.strip()] if os.path.isfile(t) else [t]
    out = {t.lower(): around(t, a.country) for t in dict.fromkeys(T[: a.max])}
    json.dump(out, open(a.o, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    for t, r in out.items():
        print("%s: %d questions, %d other searches" % (t, len(r["questions"]), len(r["also"])))
