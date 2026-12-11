#!/usr/bin/env python3
"""The review page. Read every article on localhost, approve it, then publish with one click.
   studio.py [--work yummyseo] [--port 4320] [--no-open]
Review page: http://localhost:4320      Your site with the new blog in it: http://localhost:4321/blog"""
import argparse, http.server, json, mimetypes, os, re, secrets, sys, threading, time, urllib.parse, webbrowser
import datetime as dt
import blog, connection, fixes, geo, golive, jobs, links, own, progress, research, topics

HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = secrets.token_urlsafe(24)
LOCK = threading.Lock()
JOB = {"running": False, "steps": [], "error": "", "live": [], "left": []}
PLAN = {"key": None, "at": 0, "v": None, "busy": False}
RES = {"key": None, "v": None}
OWN = {"running": "", "log": [], "total": 0}
WORK, PORT = "yummyseo", 4320


def rules():
    """What the user wants in every article. One line each, so Claude reads it before writing."""
    try:
        return [x[2:].strip() for x in open(os.path.join(WORK, "rules.md"), encoding="utf-8").read().splitlines() if x.startswith("- ") and x[2:].strip()]
    except OSError:
        return []


def save_rules(L):
    p = os.path.join(WORK, "rules.md")
    open(p + ".tmp", "w", encoding="utf-8").write("# Rules for every article\n\n" + "".join("- %s\n" % x for x in L))
    os.replace(p + ".tmp", p)


def make_plan(site, old=None):
    try:
        return golive.plan(WORK, site, old=old if old and old.get("steps") else None)
    except golive.Stop as e:
        return {"new": [], "how": "", "notes": [], "steps": [], "ready": False, "blocked": str(e)}


def snapshot():
    site, st = blog.load_site(WORK), blog.load_state(WORK)
    posts, bad = blog.load_posts(WORK)
    base = blog.base_path(site)
    out = []
    for p in posts:
        s = st.get(p["slug"], {})
        out.append({"slug": p["slug"], "title": p["title"], "description": p.get("description", ""), "search": p.get("search", ""), "own": p.get("own", ""),
                    "words": p["words"], "status": "sent" if blog.status_of(p, st) == "live" and not s.get("checked") else blog.status_of(p, st), "note": s.get("note", ""), "url": blog.page_url(site, p["slug"]), "hash": p["hash"],
                    "preview": "http://localhost:%d%s" % (PORT + 1, re.sub(r"^https?://[^/]+", "", blog.page_url(site, p["slug"]))),
                    "checked": s.get("checked", False), "warnings": blog.lint(WORK, site, p, posts)})
    key = json.dumps(st, sort_keys=True) + json.dumps([(p["slug"], p["hash"]) for p in posts])
    if PLAN["v"] is None or PLAN["key"] is None:  # first time, or the user pressed Check Again: wait for the real answer
        PLAN.update(v=make_plan(site), key=key, at=time.time())
    else:
        if PLAN["key"] != key:
            PLAN.update(v=make_plan(site, PLAN["v"]), key=key, at=0)
        if time.time() - PLAN["at"] > 6 and not PLAN["busy"]:  # looks at GitHub and DNS, so behind the page's back
            PLAN["busy"] = True

            def look(k=key):
                try:
                    v = make_plan(site)
                    if PLAN["key"] == k:
                        PLAN.update(v=v, at=time.time())
                finally:
                    PLAN["busy"] = False
            threading.Thread(target=look, daemon=True).start()
    return {"site": {"name": site["name"], "domain": site["domain"], "url": site["url"], "base": base, "no_domain": site.get("no_domain", False)}, "posts": out, "bad": bad, "plan": PLAN["v"], "job": JOB, "rules": rules(), "claude": {"listening": jobs.listening(WORK), "jobs": [j for j in jobs.load(WORK) if j["status"] in ("new", "taken")]}, "own": OWN, "preview": "http://localhost:%d" % (PORT + 1)}


def preview_files():
    """Every article, whatever its status, so the user reads the real page before saying yes."""
    site = blog.load_site(WORK)
    posts, _ = blog.load_posts(WORK)
    st, today = blog.load_state(WORK), dt.date.today().isoformat()
    items = [(p, st.get(p["slug"], {}).get("date") or today) for p in posts if st.get(p["slug"], {}).get("status") != "skipped"]
    skipped = [(p, today) for p in posts if st.get(p["slug"], {}).get("status") == "skipped"]
    f = blog.build(WORK, site, items)
    for p, d in skipped:
        f[blog.page_file(site, p["slug"])] = blog.render_post(WORK, site, p, d).encode()
    return site, f


def start_publish():
    def say(step, text, live=None):
        with LOCK:
            if JOB["steps"] and JOB["steps"][-1]["step"] == step:
                JOB["steps"][-1]["text"] = text
            else:
                JOB["steps"].append({"step": step, "text": text})
            if live and live not in JOB["live"]:
                JOB["live"].append(live)

    def go():
        try:
            JOB["live"], JOB["left"] = golive.publish(WORK, say=say)
        except golive.Stop as e:
            JOB["error"] = str(e)
        except Exception as e:
            JOB["error"] = "Something unexpected: %s" % e
        JOB["running"] = False
    with LOCK:
        if JOB["running"]:
            return
        JOB.update(running=True, steps=[], error="", live=[], left=[])
    threading.Thread(target=go, daemon=True).start()


def own_run(what, ids):
    """Adds or takes out the links the user ticked, one after the other, and shows each one as it happens."""
    def go():
        try:
            getattr(own, what)(WORK, ids, say=lambda i, t: OWN["log"].append([i, t]))
        except Exception as e:
            OWN["log"].append(["", "Something unexpected: %s" % e])
        OWN["running"] = ""
        RES["key"] = None
    if not OWN["running"]:
        OWN.update(running=what, log=[], total=len(ids))
        threading.Thread(target=go, daemon=True).start()


def watch():
    """Keeps looking for pages that were sent but are not live yet, for example while a DNS record spreads."""
    while True:
        time.sleep(10)
        if not JOB["running"]:
            try:
                golive.recheck(WORK)
            except Exception:
                pass


def research_view():
    key = json.dumps(research.stamp(WORK), default=str) + json.dumps([p["hash"] for p in blog.load_posts(WORK)[0]])
    key += json.dumps([fixes.load_state(WORK), blog.load_state(WORK)], sort_keys=True)
    if RES["key"] != key:
        d = research.load(WORK)
        site, f = preview_files()
        d["drafts"] = [{"slug": p["slug"], "title": p["title"], **geo.quotable(f[blog.page_file(site, p["slug"])].decode(), p["title"])} for p in blog.load_posts(WORK)[0]]
        d["fixes"] = fixes.build(WORK, d)
        d["links"], d["progress"] = links.build(WORK), progress.load(WORK)
        live = blog.load_state(WORK)
        d["went_live"] = [{"title": p["title"], "url": blog.page_url(site, p["slug"]), "date": live[p["slug"]]["date"]} for p in blog.load_posts(WORK)[0] if live.get(p["slug"], {}).get("status") == "live" and live[p["slug"]].get("date")]
        A = links._j(os.path.join(WORK, "audit.json"), {})
        d["audit"] = {"pages": A["pages"], "date": A["date"], "checks": {n: len(x) for n, x in A["checks"]}, "missing": A["site"]["missing_page"], "title": A["detail"]["long_titles"].get("/", "")} if A else None
        d["own"], d["topics"] = own.load(WORK), topics.view(WORK, blog.load_posts(WORK)[0])
        d["places"] = json.load(open(os.path.join(HERE, "places.json"), encoding="utf-8"))
        d["providers"] = json.load(open(os.path.join(HERE, "providers.json"), encoding="utf-8"))
        d["site"] = {k: site.get(k) for k in ("domain", "name", "route", "url", "dns", "builder", "host", "branch", "folder", "no_domain", "link", "proof")}
        d["repo"] = connection.full_name(site.get("origin", "")) or ""
        d["github"] = connection.gh_user() or ""
        RES.update(key=key, v=d)
    return RES["v"]


class Base(http.server.BaseHTTPRequestHandler):
    server_version = "yummyseo"

    def log_message(self, *a):
        pass

    def send(self, code, body, kind="text/html; charset=utf-8", csp=None):
        body = body if isinstance(body, bytes) else body.encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if csp:
            self.send_header("Content-Security-Policy", csp)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def local(self):  # stops other websites from talking to this page
        return (self.headers.get("Host") or "").rsplit(":", 1)[0] in ("localhost", "127.0.0.1")


class Studio(Base):
    def do_GET(self):
        if not self.local():
            return self.send(403, "no")
        path = urllib.parse.urlsplit(self.path).path
        if path == "/":
            page = open(os.path.join(HERE, "studio.html"), encoding="utf-8").read().replace("__TOKEN__", TOKEN)
            return self.send(200, page, csp="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-src http://localhost:%d; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" % (PORT + 1))
        if path == "/api/state" and self.headers.get("X-YummySEO") == TOKEN:
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if path == "/api/research" and self.headers.get("X-YummySEO") == TOKEN:
            return self.send(200, json.dumps(research_view(), ensure_ascii=False), "application/json")
        self.send(404, "not here")

    def do_POST(self):
        if not self.local() or self.headers.get("X-YummySEO") != TOKEN:
            return self.send(403, "no")
        n = int(self.headers.get("Content-Length") or 0)
        if self.path == "/api/file":  # a Google export, read here and kept here
            if n > 25_000_000:
                return self.send(413, "That file is too big")
            try:
                with LOCK:
                    kind, text = progress.take(WORK, self.rfile.read(n))
            except (ValueError, SystemExit) as e:
                return self.send(400, str(e), "text/plain; charset=utf-8")
            RES["key"] = None
            return self.send(200, json.dumps({"kind": kind, "text": text, "research": research_view()}, ensure_ascii=False), "application/json")
        if n > 20000:
            return self.send(413, "too long")
        b = json.loads(self.rfile.read(n) or b"{}")
        if self.path == "/api/post":
            posts = {p["slug"]: p for p in blog.load_posts(WORK)[0]}
            p, s = posts.get(b.get("slug")), b.get("status")
            if not p or s not in ("draft", "approved", "skipped", "note") or JOB["running"]:
                return self.send(400, "not possible")
            with LOCK:
                st = blog.load_state(WORK)
                cur = st.get(p["slug"], {})
                if cur.get("status") == "live" and cur.get("hash") == p["hash"]:
                    return self.send(400, "already live")
                cur.update(status=s)
                if s == "approved":
                    if b.get("hash") != p["hash"]:  # they must approve the text they actually saw
                        return self.send(409, "the article changed, read it again")
                    cur["hash"] = p["hash"]
                    cur.pop("note", None)
                if s == "note":
                    cur["note"] = str(b.get("note", ""))[:2000]
                    rule = re.sub(r"\s+", " ", cur["note"]).strip()
                    if b.get("always") and rule and rule not in rules():
                        save_rules(rules() + [rule])
                st[p["slug"]] = cur
                blog.save_state(WORK, st)
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if self.path == "/api/rule":
            text, L = re.sub(r"\s+", " ", str(b.get("text", ""))).strip()[:500], rules()
            with LOCK:
                if b.get("remove") and text in L:
                    L.remove(text)
                elif text and not b.get("remove") and text not in L:
                    L.append(text)
                save_rules(L)
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if self.path == "/api/job":
            with LOCK:
                jobs.cancel(WORK, str(b.get("cancel"))) if b.get("cancel") else jobs.add(WORK, str(b.get("kind", "")), b.get("items") or ())
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if self.path == "/api/approveall":  # each one only with the exact text that was on the page
            seen, n = b.get("hashes") or {}, 0
            with LOCK:
                st = blog.load_state(WORK)
                for p in blog.load_posts(WORK)[0]:
                    cur = st.get(p["slug"], {})
                    if seen.get(p["slug"]) == p["hash"] and not JOB["running"] and blog.status_of(p, st) in ("draft", "changed"):
                        st[p["slug"]] = {**{k: v for k, v in cur.items() if k != "note"}, "status": "approved", "hash": p["hash"]}
                        n += 1
                blog.save_state(WORK, st)
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if self.path == "/api/own":
            what, ids = str(b.get("do", "")), [str(x) for x in b.get("ids") or []][:200]
            if what == "find":
                own.find(WORK)
                RES["key"] = None
            elif what in ("add", "remove") and ids:
                own_run(what, ids)
            elif what == "mark":
                own.mark(WORK, str(b.get("id", "")), str(b.get("status", "")))
            else:
                return self.send(400, "not possible")
            return self.send(200, json.dumps(research_view(), ensure_ascii=False), "application/json")
        if self.path == "/api/link":
            with LOCK:
                ok = links.mark(WORK, str(b.get("url", "")), str(b.get("status", "")))
            return self.send(200, json.dumps(research_view(), ensure_ascii=False), "application/json") if ok else self.send(400, "not possible")
        if self.path == "/api/looklink":  # reads that one page again, only pages already on the list
            u = str(b.get("url", ""))
            if u not in {x["url"] for x in links.load(WORK)["pages"]}:
                return self.send(400, "not possible")
            won = links.again(WORK, u)
            return self.send(200, json.dumps({"won": bool(won), "research": research_view()}, ensure_ascii=False), "application/json")
        if self.path == "/api/fix":
            with LOCK:
                ok = fixes.mark(WORK, str(b.get("id", "")), str(b.get("status", "")))
            return self.send(200, json.dumps(research_view(), ensure_ascii=False), "application/json") if ok else self.send(400, "not possible")
        if self.path == "/api/again":
            connection.forget()
            PLAN["key"] = None
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if self.path == "/api/publish":
            start_publish()
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        self.send(404, "not here")


class Preview(Base):
    """The user's own site on localhost, with the new blog in it. Third-party scripts are blocked, so no visit is counted."""
    CSP = "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src * data: blob:; media-src * data: blob:; font-src * data:; style-src * 'unsafe-inline'; frame-ancestors http://localhost:%d"

    def do_GET(self):
        if not self.local():
            return self.send(403, "no")
        csp = self.CSP % PORT
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        site, files = preview_files()
        base = blog.base_path(site)
        if path == base or path.startswith(base + "/"):
            rel = path[len(base):].strip("/")
            for k in (rel, rel + ".html", (rel + "/" if rel else "") + "index.html"):
                if k in files:
                    return self.send(200, files[k], mimetypes.guess_type(k)[0] or "text/html; charset=utf-8", csp)
        if site["route"] == "repo":
            root = os.path.realpath(os.path.join(site["repo"], site["static_dir"]))
            for k in (path, path + ".html", path.rstrip("/") + "/index.html"):
                f = os.path.realpath(os.path.join(root, k.lstrip("/")))
                if f.startswith(root + os.sep) and "/." not in f[len(root):] and os.path.isfile(f):
                    kind = mimetypes.guess_type(f)[0] or "application/octet-stream"
                    return self.send(200, open(f, "rb").read(), kind + ("; charset=utf-8" if kind.startswith("text/") else ""), csp)
        self.send(404, "<!doctype html><meta charset=utf-8><body style='font:17px system-ui;padding:3rem'>This page isn’t part of the preview.", csp=csp)

    do_HEAD = do_GET


def main():
    global WORK, PORT
    ap = argparse.ArgumentParser(); ap.add_argument("--work", default="yummyseo"); ap.add_argument("--port", type=int, default=4320); ap.add_argument("--no-open", action="store_true")
    a = ap.parse_args()
    WORK, PORT = os.path.abspath(a.work), a.port
    if not os.path.exists(os.path.join(WORK, "site.json")):
        sys.exit("run connect.py first")
    mimetypes.add_type("image/webp", ".webp"); mimetypes.add_type("image/avif", ".avif"); mimetypes.add_type("text/javascript", ".js")
    try:
        s1 = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Studio)
        s2 = http.server.ThreadingHTTPServer(("127.0.0.1", PORT + 1), Preview)
    except OSError:
        sys.exit("port %d is in use: add --port 4420" % PORT)
    threading.Thread(target=s2.serve_forever, daemon=True).start()
    threading.Thread(target=watch, daemon=True).start()
    print("Review page: http://localhost:%d" % PORT, flush=True)
    if not a.no_open:
        webbrowser.open("http://localhost:%d" % PORT)
    try:
        s1.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
