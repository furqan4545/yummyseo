#!/usr/bin/env python3
"""Free Google exports, dropped on the page or given here. Reads them on this computer, sends nothing.
   progress.py FILE [--work yummyseo]
   Search Console > Performance > Export > Download zip      clicks and impressions over time, searches, pages
   Search Console > Links > Export                           who links to you
   Keyword Planner > Download keyword ideas                  searches a month, for every chart"""
import argparse, csv, datetime as dt, io, json, os, re, sys, zipfile
import demand, links

F = "progress.json"


def num(s):
    s = re.sub(r"[%\s ]", "", s or "")
    s = s.replace(",", ".") if re.fullmatch(r"\d+,\d{1,2}", s) else s.replace(",", "")
    try:
        return float(s)
    except ValueError:
        return None


def rows(raw):
    t = raw.decode("utf-16") if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else raw.decode("utf-8-sig", "ignore")
    return [r for r in csv.reader(io.StringIO(t)) if r]


def performance(files):
    """Told apart by what is in them, so an export in any language works."""
    d, others = {}, []
    for name, R in files:
        body = [r for r in R[1:] if len(r) >= 5 and num(r[1]) is not None and num(r[2]) is not None]
        if not body:
            continue
        T = [[r[0], int(num(r[1])), int(num(r[2])), num(r[4]) or 0] for r in body]
        if all(re.fullmatch(r"\d{4}-\d\d-\d\d", r[0]) for r in T):
            d["days"] = sorted(T)
        elif all(re.match(r"https?://", r[0]) for r in T):
            d["pages"] = T
        else:
            others.append((name.lower(), T))
    q = next((T for n, T in others if "quer" in n), others[0][1] if others else [])  # Google writes the searches first
    if "days" not in d and not q:
        raise ValueError("no search numbers in this file")
    d["queries"] = q
    days = d.get("days", [])
    d["from"], d["to"] = (days[0][0], days[-1][0]) if days else ("", "")
    return d


def planner(work, path):
    P, n = demand.planner(path), 0
    dj, gp = os.path.join(work, "demand.json"), os.path.join(work, "gap.csv")
    D = links._j(dj, {})
    for k in D:
        if k in P:
            D[k]["google_monthly"] = P[k]
    if D:
        links.save(dj, D)
    if os.path.exists(gp):
        R = list(csv.DictReader(open(gp, encoding="utf-8")))
        for r in R:
            if r["phrase"] in P:
                r["google_monthly"], n = P[r["phrase"]], n + 1
        if R:
            with open(gp, "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=list(R[0])); w.writeheader(); w.writerows(R)
    return n


def take(work, raw):
    """-> (what it is, one line for the user). Raises ValueError with a sentence the user can act on."""
    out = os.path.join(work, "exports")
    os.makedirs(out, exist_ok=True)

    def keep(name):
        p = os.path.join(out, name)
        open(p, "wb").write(raw)
        return p
    if raw[:2] == b"PK":
        try:
            z = zipfile.ZipFile(io.BytesIO(raw))
            files = [(i.filename, rows(z.read(i))) for i in z.infolist() if i.filename.lower().endswith(".csv") and i.file_size < 20_000_000]
        except (zipfile.BadZipFile, UnicodeError):
            raise ValueError("That zip could not be opened")
        ext = "zip"
    else:
        try:
            files = [("file.csv", rows(raw))]
        except (UnicodeError, csv.Error):
            raise ValueError("That is not a file from Search Console or Keyword Planner")
        ext = "csv"
    head = " ".join(" ".join(r) for _, R in files for r in R[:6]).lower()
    if "monthly searches" in head:
        n = planner(work, keep("keyword-planner.csv"))
        return "planner", "%d of your searches now have Google’s monthly number" % n if n else "None of your searches are in this file"
    try:
        d = performance(files)
    except ValueError:
        d = None
    if d:
        keep("search-console." + ext)
        d["added"] = dt.date.today().isoformat()
        links.save(os.path.join(work, F), d)
        return "performance", "Search Console added, %d days" % len(d.get("days", []))
    if re.search(r"link", head):
        try:
            n = links.export(work, raw)
        except ValueError:
            raise ValueError("This file lists your own pages. Export Top linking sites instead")
        keep("links." + ext)
        return "links", "%d websites link to you" % n
    raise ValueError("That is not a file from Search Console or Keyword Planner")


def load(work):
    d = links._j(os.path.join(work, F), None)
    if not d:
        return None
    # close to the first page: Google already shows you, people just don't get that far
    d["near"] = sorted([q for q in d["queries"] if 8 <= q[3] <= 20 and q[2] >= 10], key=lambda q: -q[2])[:20]
    days = d.get("days", [])
    if len(days) >= 56:
        for k, L in (("last", days[-28:]), ("before", days[-56:-28])):
            i = sum(x[2] for x in L)
            d[k] = {"clicks": sum(x[1] for x in L), "shown": i, "position": round(sum(x[3] * x[2] for x in L) / i, 1) if i else 0}
    return d


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("file"); ap.add_argument("--work", default="yummyseo"); a = ap.parse_args()
    try:
        print(take(a.work, open(a.file, "rb").read())[1])
    except ValueError as e:
        sys.exit(str(e))
