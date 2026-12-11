"""Puts every research file in yummyseo/ together for the Research tab. Reads only; invents nothing."""
import csv, datetime as dt, glob, json, os, re


def _j(p, d=None):
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return d


def stamp(work):
    return [(os.path.basename(f), os.path.getmtime(f)) for f in sorted(glob.glob(os.path.join(work, "*.json")) + glob.glob(os.path.join(work, "*.csv")))]


def load(work):
    f = lambda n: os.path.join(work, n)
    out = {"competitors": [], "gap": [], "questions": _j(f("questions.json"), {}), "geo": _j(f("geo.json")), "notes": _j(f("research.json"), {}), "you": None}
    demand = _j(f("demand.json"), {})
    for p in sorted(glob.glob(f("them*.json"))):
        d = _j(p)
        if not d or "read" not in d:
            continue
        ok = [r for r in d["read"] if r.get("status") == 200]
        sec = [s for s in d.get("sections", []) if not re.fullmatch(r"/[a-z]{2}(-[a-z]{2})?", s[0])][:5]
        out["competitors"].append({"domain": d["domain"], "pages": d["pages"], "from": d.get("from", ""), "read": len(ok), "sections": sec,
                                   "words": round(sum(r.get("words", 0) for r in ok) / len(ok)) if ok else 0, "date": dt.date.fromtimestamp(os.path.getmtime(p)).isoformat(),
                                   "list": [{"phrase": r.get("phrase", ""), "title": r.get("title", ""), "url": r["url"], "words": r.get("words", 0)} for r in ok]})
    y = _j(f("you.json"))
    if y:
        out["you"] = {"domain": y["domain"], "pages": y["pages"], "list": [{"phrase": r.get("phrase", ""), "url": r["url"]} for r in y["read"] if r.get("status") == 200]}
    if os.path.exists(f("gap.csv")):
        for r in csv.DictReader(open(f("gap.csv"), encoding="utf-8")):
            d = demand.get(r["phrase"], {})
            out["gap"].append({**r, "have": not (r["status"] == "missing" or r["status"].startswith("weak")), "related": d.get("related", [])})
    out["exact"] = any(r.get("google_monthly") for r in out["gap"])
    out["gsc"] = bool(out["notes"].get("search_console"))
    return out
