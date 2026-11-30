#!/usr/bin/env python3
"""Calendar from a gap list: plan.py gap.csv --start 2026-12-07 --per-week 3 -o calendar.csv   (also writes calendar.ics)"""
import argparse, csv, datetime as dt, re, sys

p = argparse.ArgumentParser(); p.add_argument("file"); p.add_argument("--start", required=True); p.add_argument("-o", default="calendar.csv")
p.add_argument("--per-week", type=int, default=3, choices=[1, 2, 3, 4, 5]); p.add_argument("--max", type=int, default=30); a = p.parse_args()
rows = [r for r in csv.DictReader(open(a.file)) if r["status"] == "missing" or r["status"].startswith("weak")][: a.max]
days = {1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4]}[a.per_week]
d, n, out = dt.date.fromisoformat(a.start), 0, []
while n < len(rows):
    if d.weekday() in days:
        out.append({"date": d.isoformat(), **rows[n]}); n += 1
    d += dt.timedelta(1)
if not out:
    sys.exit("nothing missing or weak in " + a.file)
w = csv.DictWriter(open(a.o, "w", newline=""), fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//yummyseo//EN"]
for i, r in enumerate(out):
    s = dt.date.fromisoformat(r["date"]); e = s + dt.timedelta(1)
    ics += ["BEGIN:VEVENT", "UID:yummyseo-%d-%s" % (i, r["date"]), "DTSTAMP:%sT000000Z" % s.strftime("%Y%m%d"),
            "DTSTART;VALUE=DATE:" + s.strftime("%Y%m%d"), "DTEND;VALUE=DATE:" + e.strftime("%Y%m%d"),
            "SUMMARY:Publish - " + re.sub(r"([,;\\])", r"\\\1", r["phrase"]), "END:VEVENT"]
open(re.sub(r"\.csv$", "", a.o) + ".ics", "w", newline="").write("\r\n".join(ics + ["END:VCALENDAR", ""]))
print("%d articles from %s to %s" % (len(out), out[0]["date"], out[-1]["date"]))
