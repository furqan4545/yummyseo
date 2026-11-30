#!/usr/bin/env python3
"""Pages that could link to you, checked one by one. Reads only: the user sends every message and makes every listing.
   links.py check --you example.com --brand "Example" --them "Rival One,Rival Two" URL...   reads the pages and keeps them in links.json
                                   --also github.com/me/app counts links to your repository or store page too
   links.py github                 GitHub lists that already link to you (needs the gh command, signed in)
   links.py spread                 copies of those lists: their websites, translations and mirrors
   links.py again                  did the pages that were asked put the link in?
   links.py have EXPORT.csv|zip    who links to you, from Search Console > Links > Export
   links.py list"""
import argparse, concurrent.futures, csv, datetime as dt, html, io, json, os, re, subprocess, urllib.parse, zipfile
from common import allowed, fetch, host, strip

F, ST, CL = "links.json", "links_state.json", "links-claude.json"
NEW = {"you": "", "brand": "", "them": [], "also": [], "pages": [], "have": []}


def _j(p, d):
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return d


def save(p, o):
    json.dump(o, open(p + ".tmp", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    os.replace(p + ".tmp", p)


def load(work):
    return {**NEW, **_j(os.path.join(work, F), {})}


def state(work):
    return _j(os.path.join(work, ST), {})


def names(name, text):  # exact capitals, whole word: "Ice" is an app, "ice" is not
    return len(re.findall(r"(?<![\w])%s(?![\w])" % re.escape(name), text))


def github_repo(url):
    m = re.fullmatch(r"https?://(?:www\.)?github\.com/([\w.-]+)/([\w.-]+)/?", url)
    return m and "%s/%s" % m.groups()


def blob(url):
    m = re.fullmatch(r"https?://github\.com/([\w.-]+/[\w.-]+)/blob/([\w.-]+)/(.+\.md)", url)
    return m and m.groups()


def look(url, you, brand, them, also=()):
    r = {"url": url, "site": host(url), "checked": dt.date.today().isoformat()}
    repo = github_repo(url)
    b = blob(url)
    src = "https://raw.githubusercontent.com/%s/HEAD/README.md" % repo if repo else "https://raw.githubusercontent.com/%s/%s/%s" % b if b else url
    repo = repo or (b and b[0])
    if not repo and not allowed(url):
        return {**r, "status": "robots.txt says no"}
    s, f, t = fetch(src)
    if s == "TIMEOUT":
        s, f, t = fetch(src, timeout=40)
    r["status"] = s
    if s != 200:
        return r
    r["final"] = f if not (repo or b) else url
    flat = lambda u: re.sub(r"^https?://(www\.)?", "", u).lower().rstrip("/")
    mine = lambda u: host(u).split(":")[0] == you or host(u).split(":")[0].endswith("." + you) or any(flat(u) == a or flat(u).startswith(a + "/") for a in also)
    if repo:
        r["site"], r["title"] = "github.com/" + repo, repo + (" " + b[2] if b else "")
        txt = t
        out = [(u, True) for u in re.findall(r"\]\((https?://[^)\s]+)", t)]  # GitHub marks every link nofollow
        all_links = out
    else:
        body = re.sub(r"<(script|style|svg|noscript)\b.*?</\1>", " ", t, flags=re.S | re.I)

        def links(h):
            for tag in re.findall(r"<a\b[^>]*>", h, re.I):
                m = re.search(r'href=["\']([^"\']+)', tag, re.I)
                if m:
                    u = urllib.parse.urljoin(f, html.unescape(m.group(1)))
                    if u.startswith("http") and host(u) != host(f):
                        yield u, bool(re.search(r'rel=["\'][^"\']*\b(nofollow|sponsored|ugc)\b', tag, re.I))
        all_links = list(links(body))
        inner = re.sub(r"<(nav|header|footer|aside)\b.*?</\1>", " ", body, flags=re.S | re.I)
        out, txt = list(links(inner)), strip(inner)
        r["title"] = strip((re.search(r"<title[^>]*>(.*?)</title>", t, re.S | re.I) or ["", ""])[1])[:140]
        d = re.findall(r'(?:dateModified|datePublished|article:(?:modified|published)_time)["\']?\s*(?:content=|:)\s*["\'](\d{4}-\d\d-\d\d)', t)
        r["date"] = max(d) if d else ""
        by = re.search(r'"author":\s*\[?\s*\{[^}]*?"name":\s*"([^"]{3,60})"', t)
        r["author"] = html.unescape(by.group(1)) if by else ""
        c = re.search(r'href=["\'](mailto:[^"\'?]+)', t, re.I) or re.search(r'href=["\']([^"\']*/(?:contact|tips|submit)[^"\']*)["\']', t, re.I)
        r["contact"] = urllib.parse.urljoin(f, html.unescape(c.group(1))) if c else ""
    m = [x for x in all_links if mine(x[0])]
    r["links_you"], r["follow"], r["to"] = bool(m), bool(m) and any(not n for _, n in m), m[0][0] if m else ""
    r["names_you"] = bool(names(brand, txt)) or you in txt.lower()
    r["rivals"] = [x for x in them if names(x, txt)]
    r["out"], r["out_follow"] = len(out), sum(not n for _, n in out)
    lister = re.search(r"\b(best|top|alternatives|awesome|\d+ )\b", r["title"], re.I)
    r["kind"] = "linked" if m else "mention" if r["names_you"] else "list" if len(r["rivals"]) > 1 or repo or (r["rivals"] and lister) else "page"
    return r


def check(work, urls, **k):
    L = load(work)
    L.update({a: b for a, b in k.items() if b})
    old = {x["url"]: x for x in L["pages"]}
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        new = list(ex.map(lambda u: look(u, L["you"], L["brand"], L["them"], L["also"]), urls))
    for x in new:
        if x["status"] == 200 or x["url"] not in old:  # a page that fails today keeps what was read before
            old[x["url"]] = x
    L["pages"] = list(old.values())
    save(os.path.join(work, F), L)
    return new


def again(work, only=None):
    """Looks at the pages the user asked. 'won' only when the page itself shows the link."""
    st = state(work)
    todo = [u for u, s in st.items() if s.get("status") == "sent" and (not only or u == only)]
    new = [x for x in check(work, todo) if x.get("links_you")] if todo else []
    for x in new:
        st[x["url"]] = {**st[x["url"]], "status": "won", "won": x["checked"]}
    for u in todo:
        st[u]["looked"] = dt.date.today().isoformat()
    save(os.path.join(work, ST), st)
    return [x["url"] for x in new]


def mark(work, url, status):
    L, st = load(work), state(work)
    if url not in {x["url"] for x in L["pages"]} or status not in ("found", "sent", "skipped"):
        return False
    if status == "found":
        st.pop(url, None)
    else:
        st[url] = {"status": status, "on": dt.date.today().isoformat()}
    save(os.path.join(work, ST), st)
    return True


def export(work, raw):
    if raw[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(raw))
        i = next((i for i in z.infolist() if i.filename.lower().endswith(".csv")), None)
        raw = z.read(i) if i and i.file_size < 20_000_000 else b""
    L, sites = load(work), {}
    for row in list(csv.reader(io.StringIO(raw.decode("utf-8-sig", "ignore"))))[1:]:
        h = row and (host(row[0]) or row[0].strip().lower())
        if h and "." in h and not h.endswith(L["you"] or "\0"):
            n = int(re.sub(r"\D", "", row[1]) or 1) if len(row) > 2 and re.fullmatch(r"[\d.,\s]+", row[1]) else 1
            sites[h] = sites.get(h, 0) + n
    if not sites:
        raise ValueError("no websites in this file")
    L["have"] = sorted(sites.items(), key=lambda x: -x[1])
    save(os.path.join(work, F), L)
    return len(sites)


def github(work):
    L = load(work)
    run = lambda *a: subprocess.run(["gh", *a], capture_output=True, text=True, timeout=60)
    me = run("api", "user", "--jq", ".login").stdout.strip().lower()
    r = run("search", "code", L["you"], "--filename", "README.md", "--limit", "50", "--json", "repository,path")
    if r.returncode:
        raise SystemExit("GitHub said: " + r.stderr.strip())
    repos = {x["repository"]["nameWithOwner"] for x in json.loads(r.stdout) if x["path"] == "README.md" and not x["repository"].get("isFork")}
    return check(work, ["https://github.com/" + x for x in sorted(repos) if not x.lower().startswith(me + "/")])


def spread(work):
    """One list is copied to other places by itself: its website, its translations, sites that mirror lists. Finds the copies that link to you."""
    L, new = load(work), {}
    for x in [x for x in L["pages"] if x.get("kind") == "linked" and github_repo(x["url"])]:
        repo = github_repo(x["url"])
        try:
            info = json.loads(fetch("https://api.github.com/repos/" + repo)[2])
            files = json.loads(fetch("https://api.github.com/repos/%s/contents" % repo)[2])
        except ValueError:
            continue
        urls = ["https://github.com/%s/blob/HEAD/%s" % (repo, f["name"]) for f in files if re.fullmatch(r"README[-_.]\w[\w-]*\.md", f.get("name", ""), re.I)]
        home = info.get("homepage") or ""
        if home.startswith("http") and "git.io" not in home:
            urls.append(home)
        own, name = repo.split("/")
        urls += ["https://%s.github.io/%s/" % (own, name), "https://www.trackawesomelist.com/%s/" % repo, "https://www.trackawesomelist.com/%s/readme/" % repo]
        for u in urls:
            new[u] = x["url"]
    have = {x["url"] for x in L["pages"]}
    todo = [u for u in new if u not in have]
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        got = [x for x in ex.map(lambda u: look(u, L["you"], L["brand"], L["them"], L["also"]), todo) if x.get("kind") == "linked"]
    seen, keep = {x.get("final", x["url"]) for x in L["pages"] if x.get("kind") == "linked"}, []
    for x in got:  # two addresses that lead to the same page count once
        if x.get("final", x["url"]) not in seen:
            seen.add(x.get("final", x["url"]))
            keep.append({**x, "via": new[x["url"]]})
    L["pages"] += keep
    save(os.path.join(work, F), L)
    return keep


def build(work):
    """For the Backlinks page: what was read, what Claude proposes, what the user did."""
    L, C, st = load(work), _j(os.path.join(work, CL), {}), state(work)
    asks, no, out, seen = C.get("asks", {}), C.get("no", {}), [], set()
    for x in L["pages"]:
        if x.get("kind") == "linked":  # the same page under two addresses counts once
            if x.get("final", x["url"]) in seen:
                continue
            seen.add(x.get("final", x["url"]))
        s = st.get(x["url"], {})
        won = x.get("kind") == "linked"
        if s.get("status") == "sent" and won:
            s = {**s, "status": "won"}
        status = s.get("status") or ("yours" if won else "unread" if x["status"] != 200 and x["url"] not in asks else "no" if x["url"] in no else "ready" if x["url"] in asks else "found")
        out.append({**x, "ask": asks.get(x["url"]), "no": no.get(x["url"], ""), "state": status, "on": s.get("on", ""), "won": s.get("won", ""), "looked": s.get("looked", "")})
    rank = {u: i for i, u in enumerate(asks)}
    out.sort(key=lambda x: rank.get(x["url"], 999))
    return {"you": L["you"], "brand": L["brand"], "them": L["them"], "have": L["have"], "searches": C.get("searches", []), "threads": C.get("threads", []), "list": out}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--work", default="yummyseo"); sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("check"); p.add_argument("--you", default=""); p.add_argument("--brand", default=""); p.add_argument("--them", default=""); p.add_argument("--also", default=""); p.add_argument("urls", nargs="*")
    for c in ("again", "github", "spread", "list"):
        sp.add_parser(c)
    p = sp.add_parser("have"); p.add_argument("file"); a = ap.parse_args()
    show = lambda R: [print("%-9s %s%s" % (x.get("kind", "not read"), x["site"], " | " + str(x["status"]) if x["status"] != 200 else " | names " + ", ".join(x["rivals"]) if x.get("rivals") else "")) for x in R]
    if a.cmd == "check":
        you = host("https://" + re.sub(r"^https?://", "", a.you)) if a.you else ""
        show(check(a.work, a.urls, you=you, brand=a.brand, them=[x.strip() for x in a.them.split(",") if x.strip()], also=[re.sub(r"^https?://(www\.)?", "", x.strip()).lower().rstrip("/") for x in a.also.split(",") if x.strip()]))
    elif a.cmd == "github":
        show(github(a.work))
    elif a.cmd == "spread":
        show(spread(a.work))
    elif a.cmd == "again":
        w = again(a.work)
        print("new links: " + ", ".join(w) if w else "no new link yet")
    elif a.cmd == "have":
        print("%d websites link to you" % export(a.work, open(a.file, "rb").read()))
    else:
        for x in build(a.work)["list"]:
            print("%-8s %s" % (x["state"], x["url"]))


if __name__ == "__main__":
    main()
