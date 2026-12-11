#!/usr/bin/env python3
"""Find the links on a page that go nowhere, checked twice, with what used to be there.
   deadlinks.py URL [URL ...] [-o dead.json]
   deadlinks.py --html saved.html --base https://city.gov/links   (page saved from the browser when the site blocks scripts)"""
import argparse, concurrent.futures as cf, html, json, re, time, urllib.parse
from common import allowed, fetch, host, strip

DEAD = (404, 410, "DNS")


def links(t, base):
    out = {}
    for m in re.finditer(r"<a\b[^>]*?href\s*=\s*[\"']([^\"'#]+)[^>]*>(.*?)</a>", t, re.I | re.S):
        u = urllib.parse.urljoin(base, html.unescape(m.group(1)).strip())
        if u.startswith("http") and host(u) != host(base):
            out.setdefault(u, strip(m.group(2))[:90])
    return out


def check(u):
    s, final, _ = fetch(u, 20)
    if s == 200 and len(urllib.parse.urlsplit(u).path.strip("/")) > 3 and not urllib.parse.urlsplit(final).path.strip("/") \
            and not urllib.parse.urlsplit(final).query:
        return u, "REDIRECTS TO HOMEPAGE"
    return u, s


def gone(u):
    """A domain only counts as gone when Google's public DNS also says it does not exist (not just this network)."""
    h = urllib.parse.urlsplit(u).hostname or ""
    s, _, t = fetch("https://dns.google/resolve?type=A&name=" + h, 15, gap=0.2)
    try:
        return json.loads(t)["Status"] == 3
    except Exception:
        return False


def still_dead(u):
    s = check(u)[1]
    return s in (404, 410) or (s == "DNS" and gone(u))


def wayback(u):
    s, _, t = fetch("https://archive.org/wayback/available?url=" + urllib.parse.quote(u, safe=""), 25, gap=0.6)
    try:
        c = json.loads(t)["archived_snapshots"]["closest"]
        return {"url": c["url"], "date": c["timestamp"][:8]} if c["status"] == "200" else None
    except Exception:
        return None


def scan(t, base):
    L = links(t, base)
    with cf.ThreadPoolExecutor(10) as ex:
        R = dict(ex.map(check, L))
    first = [u for u, s in R.items() if s in DEAD]
    time.sleep(3 if first else 0)
    dead = [u for u in first if still_dead(u)]  # only dead twice counts
    soft = [u for u, s in R.items() if s == "REDIRECTS TO HOMEPAGE"]
    unsure = {u: s for u, s in R.items() if u not in dead and u not in soft and not (isinstance(s, int) and s < 400)}
    return {"page": base, "outbound": len(L), "dead": [{"url": u, "text": L[u], "why": R[u], "was": wayback(u),
            "government": host(u).endswith((".gov", ".mil"))} for u in dead],
            "gone_to_homepage": [{"url": u, "text": L[u]} for u in soft], "unsure": {u: str(s) for u, s in unsure.items()}}


def main():
    a = argparse.ArgumentParser()
    a.add_argument("urls", nargs="*"); a.add_argument("--html"); a.add_argument("--base"); a.add_argument("-o")
    a = a.parse_args()
    out = []
    if a.html:
        out.append(scan(open(a.html, errors="ignore").read(), a.base))
    for u in a.urls:
        if not allowed(u):
            out.append({"page": u, "blocked": "robots.txt says no"}); continue
        s, f, t = fetch(u)
        out.append(scan(t, f) if s == 200 and t else {"page": u, "blocked": str(s)})
    for r in out:
        if "blocked" in r:
            print("BLOCKED (%s) %s -> open it in your browser, save the page, rerun with --html" % (r["blocked"], r["page"])); continue
        print("%s\n  %d outside links, %d dead, %d now just a homepage, %d unsure" % (r["page"], r["outbound"], len(r["dead"]), len(r["gone_to_homepage"]), len(r["unsure"])))
        for d in r["dead"]:
            print("  DEAD %s %s | %s | was: %s" % (d["why"], d["url"], d["text"], d["was"]["url"] if d["was"] else "not archived"))
    if a.o:
        json.dump(out, open(a.o, "w"), indent=1, ensure_ascii=False)


main()
