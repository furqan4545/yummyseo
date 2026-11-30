#!/usr/bin/env python3
"""The review page. Read every article on localhost, approve it, then publish with one click.
   studio.py [--work undercut] [--port 4320] [--no-open]
Review page: http://localhost:4320      Your site with the new blog in it: http://localhost:4321/blog"""
import argparse, http.server, json, mimetypes, os, re, secrets, sys, threading, time, urllib.parse, webbrowser
import datetime as dt
import blog, connection, geo, golive, research

HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = secrets.token_urlsafe(24)
LOCK = threading.Lock()
JOB = {"running": False, "steps": [], "error": "", "live": [], "left": []}
PLAN = {"key": None, "at": 0, "v": None}
RES = {"key": None, "v": None}
WORK, PORT = "undercut", 4320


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
    if PLAN["key"] != key or time.time() - PLAN["at"] > 6:  # the steps look at GitHub and DNS, so not on every poll
        try:
            pl = golive.plan(WORK, site)
        except golive.Stop as e:
            pl = {"new": [], "how": "", "notes": [], "steps": [], "ready": False, "blocked": str(e)}
        PLAN.update(key=key, at=time.time(), v=pl)
    return {"site": {"name": site["name"], "domain": site["domain"], "url": site["url"], "base": base, "no_domain": site.get("no_domain", False)}, "posts": out, "bad": bad, "plan": PLAN["v"], "job": JOB, "preview": "http://localhost:%d" % (PORT + 1)}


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
    key = json.dumps(research.stamp(WORK)) + json.dumps([p["hash"] for p in blog.load_posts(WORK)[0]])
    if RES["key"] != key:
        d = research.load(WORK)
        site, f = preview_files()
        d["drafts"] = [{"slug": p["slug"], "title": p["title"], **geo.quotable(f[blog.page_file(site, p["slug"])].decode(), p["title"])} for p in blog.load_posts(WORK)[0]]
        d["providers"] = json.load(open(os.path.join(HERE, "providers.json"), encoding="utf-8"))
        d["site"] = {k: site.get(k) for k in ("domain", "name", "route", "url", "dns", "builder", "host", "branch", "folder", "no_domain", "link", "proof")}
        d["repo"] = connection.full_name(site.get("origin", "")) or ""
        d["github"] = connection.gh_user() or ""
        RES.update(key=key, v=d)
    return RES["v"]


class Base(http.server.BaseHTTPRequestHandler):
    server_version = "undercut"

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
        if path == "/api/state" and self.headers.get("X-Undercut") == TOKEN:
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
        if path == "/api/research" and self.headers.get("X-Undercut") == TOKEN:
            return self.send(200, json.dumps(research_view(), ensure_ascii=False), "application/json")
        self.send(404, "not here")

    def do_POST(self):
        if not self.local() or self.headers.get("X-Undercut") != TOKEN:
            return self.send(403, "no")
        n = int(self.headers.get("Content-Length") or 0)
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
                st[p["slug"]] = cur
                blog.save_state(WORK, st)
            return self.send(200, json.dumps(snapshot(), ensure_ascii=False), "application/json")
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
    ap = argparse.ArgumentParser(); ap.add_argument("--work", default="undercut"); ap.add_argument("--port", type=int, default=4320); ap.add_argument("--no-open", action="store_true")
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
