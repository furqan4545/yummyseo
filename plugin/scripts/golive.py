#!/usr/bin/env python3
"""Puts approved articles live. The review page (studio.py) runs this when the user clicks Publish.
   golive.py --plan                 what would happen, changes nothing
   golive.py --yes                  publish everything that is approved
   golive.py --remove SLUG --yes    take one article down
Needs yummyseo/site.json (connect.py) and approvals in yummyseo/state.json (studio.py)."""
import argparse, datetime as dt, json, os, re, secrets, shutil, subprocess, sys, time, urllib.parse, urllib.request
import blog, connection

# These files are never ours, whatever the folder is called.
PROTECTED = re.compile(r"(^|/)(\.git|\.github|node_modules|\.env[^/]*)(/|$)|(^|/)\.\.(/|$)")


class Stop(Exception):
    pass


def git(site, *a, data=None, env=None, ok=False):
    r = subprocess.run(["git", "-C", site["repo"]] + list(a), input=data, capture_output=True, env={**os.environ, "GIT_TERMINAL_PROMPT": "0", **(env or {})}, timeout=180)
    if r.returncode and not ok:
        raise Stop("git %s: %s" % (a[0], r.stderr.decode("utf-8", "ignore").strip()[-400:]))
    return "" if r.returncode else r.stdout.decode("utf-8", "ignore").strip()


def run(*a, cwd=None, timeout=300):
    try:
        r = subprocess.run(list(a), cwd=cwd, capture_output=True, text=True, timeout=timeout, env={**os.environ, "WRANGLER_SEND_METRICS": "false", "GIT_TERMINAL_PROMPT": "0"})
    except FileNotFoundError:
        raise Stop("%s is not installed" % a[0])
    except subprocess.TimeoutExpired:
        raise Stop("%s took too long" % a[0])
    return r.returncode, (r.stdout + "\n" + r.stderr).strip()


def selection(work, remove=()):
    """Articles that should be live after this run: the ones already live plus the approved ones."""
    posts, bad = blog.load_posts(work)
    st, today, keep, new = blog.load_state(work), dt.date.today().isoformat(), [], []
    for p in posts:
        s = blog.status_of(p, st)
        if p["slug"] in remove:
            continue
        if s == "approved":
            new.append(p)
            keep.append((p, st[p["slug"]].get("date") or today))
        elif s == "live":
            keep.append((p, st[p["slug"]]["date"]))
        elif s == "changed" and st[p["slug"]].get("date"):
            raise Stop("“%s” changed after it went live. Approve the new text, or put the old text back." % p["title"])
    return keep, new, st


def plan(work, site, remove=(), old=None):  # old: the last plan, so a slow network never holds up the page
    keep, new, _ = selection(work, remove)
    out = {"new": [{"title": p["title"], "url": blog.page_url(site, p["slug"])} for p in new], "index": blog.index_url(site), "route": site["route"], "notes": []}
    if site["route"] == "repo":
        repo = re.sub(r"(\.git)$", "", re.sub(r"^.*github\.com[:/]", "", site["origin"]))
        robots = "" if site.get("robots_written_by") else ", plus one sitemap line in robots.txt"
        out["how"] = "Adds %d %s, the blog list and a sitemap to %s%s, and pushes to %s of %s. Nothing else changes." % (
            len(new), "article" if len(new) == 1 else "articles", site["folder"], robots, site["branch"], repo)
    elif site["route"] == "cloudflare":
        out["how"] = "Uploads the blog to your Cloudflare account as “%s” and connects %s to it. Your main site is not touched." % (worker(site), urllib.parse.urlsplit(site["url"]).netloc)
    else:
        out["how"] = "Makes a public GitHub repository called “%s” with only the blog in it, and turns on GitHub Pages.%s" % (worker(site), "" if site.get("no_domain") else " Your main site is not touched.")
    sent = any(s.get("status") == "live" for s in blog.load_state(work).values())
    out["steps"] = old["steps"] if old else connection.steps(site, sent)
    out["ready"] = all(s["state"] != "todo" or (sent and s.get("values")) for s in out["steps"])
    out["blind"] = old.get("blind", False) if old else sent and any(s.get("checked") for s in blog.load_state(work).values()) and not connection.here(site["url"])
    if site.get("link", {}).get("verdict", "connected") != "connected":
        out["why"] = site["link"]["why"]
    return out


def worker(site):
    return site.get("repo_name") or blog.slugify(site["domain"]) + "-blog"


# ---------- route 1: their own code ----------
def to_repo(work, site, files, msg, say):
    b, rem = site["branch"], site["remote"]
    say("save", "Saving the pages to %s" % b)
    git(site, "fetch", "--quiet", rem, b)
    for attempt in (1, 2):
        parent = git(site, "rev-parse", "FETCH_HEAD")
        # A private index: the user's working files, staged changes and current branch are never touched.
        idx = os.path.abspath(os.path.join(work, ".index"))
        env = {"GIT_INDEX_FILE": idx}
        try:
            git(site, "read-tree", parent, env=env)
            old = {}
            for line in git(site, "ls-tree", "-r", parent, "--", site["folder"] + "/").split("\n"):
                if "\t" in line:
                    meta, path = line.split("\t", 1)
                    old[path] = meta.split()[2]
            want = {site["folder"] + "/" + k: v for k, v in files.items()}
            for path in want:
                if PROTECTED.search(path):
                    raise Stop("refusing to write " + path)
                if path in old and not path.startswith(site["folder"] + "/img/") and path != "%s/%s.txt" % (site["folder"], site.get("indexnow")) and not ours(git(site, "cat-file", "blob", old[path])):
                    raise Stop("%s already exists and was not made by this plugin, so it was left alone" % path)
            for path, sha in old.items():
                if path not in want and (path.endswith(".html") or path.endswith("sitemap.xml")) and ours(git(site, "cat-file", "blob", sha)):
                    git(site, "update-index", "--force-remove", "--", path, env=env)
            for path, data in want.items():
                sha = git(site, "hash-object", "-w", "--stdin", data=data)
                git(site, "update-index", "--add", "--cacheinfo", "100644,%s,%s" % (sha, path), env=env)
            robots = "/".join(x for x in (site["static_dir"], "robots.txt") if x)
            line = "Sitemap: %s/sitemap.xml" % site["url"].rstrip("/")
            if not site.get("robots_written_by"):
                cur = git(site, "show", "%s:%s" % (parent, robots), ok=True)
                if cur and line not in cur:
                    sha = git(site, "hash-object", "-w", "--stdin", data=(cur.rstrip() + "\n\n" + line + "\n").encode())
                    git(site, "update-index", "--add", "--cacheinfo", "100644,%s,%s" % (sha, robots), env=env)
            tree = git(site, "write-tree", env=env)
        finally:
            if os.path.exists(idx):
                os.remove(idx)
        if tree == git(site, "rev-parse", parent + "^{tree}"):
            return parent
        commit = git(site, "commit-tree", tree, "-p", parent, "-m", msg)
        say("push", "Sending it to %s" % (site.get("host") or "your host"))
        r = subprocess.run(["git", "-C", site["repo"], "push", "--quiet", rem, commit + ":refs/heads/" + b], capture_output=True, text=True, env={**os.environ, "GIT_TERMINAL_PROMPT": "0"}, timeout=180)
        if r.returncode == 0:
            if git(site, "branch", "--show-current", ok=True) == b:
                git(site, "merge", "--ff-only", "--quiet", commit, ok=True)  # only if it is a clean step forward
            return commit
        if "fetch first" in r.stderr or "non-fast-forward" in r.stderr:
            git(site, "fetch", "--quiet", rem, b)
            continue
        raise Stop("The push was refused: " + r.stderr.strip()[-300:])
    raise Stop("Someone else keeps pushing to %s. Try again in a minute." % b)


def ours(t):
    return re.search(r'<meta name="generator" content="%s |<!-- %s -->' % (blog.MARK, blog.MARK), t[:6000]) is not None


# ---------- route 2 and 3: a blog on blog.their-domain ----------
def write_site(work, site, files):
    d = os.path.join(work, "site")
    shutil.rmtree(d, ignore_errors=True)
    for k, v in files.items():
        p = os.path.join(d, k)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "wb").write(v)
    open(os.path.join(d, "robots.txt"), "w").write("User-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n" % site["url"])
    return d


def to_cloudflare(work, site, files, msg, say):
    d = write_site(work, site, files)
    name = urllib.parse.urlsplit(site["url"]).netloc
    json.dump({"name": worker(site), "compatibility_date": "2026-11-01", "assets": {"directory": "./site", "html_handling": "auto-trailing-slash"},
               "routes": [{"pattern": name, "custom_domain": True}]}, open(os.path.join(work, "wrangler.json"), "w"), indent=1)
    say("save", "Checking your Cloudflare sign-in")
    c, o = run("npx", "--yes", "wrangler@4", "whoami", cwd=work)
    if c or "not authenticated" in o.lower():
        raise Stop("Sign in first: npx wrangler login")
    say("push", "Uploading to Cloudflare")
    c, o = run("npx", "--yes", "wrangler@4", "deploy", "--config", "wrangler.json", cwd=work)
    if c:
        raise Stop("Cloudflare said: " + o[-400:])
    return "cloudflare"


def to_github(work, site, files, msg, say):
    name = urllib.parse.urlsplit(site["url"]).netloc
    c, me = run("gh", "api", "user", "-q", ".login")
    if c:
        raise Stop("Sign in first: gh auth login")
    full, d, repo = me.strip() + "/" + worker(site), write_site(work, site, {**files, **({} if site.get("no_domain") else {"CNAME": name.encode()}), ".nojekyll": b"", ".yummyseo": b"made by yummyseo\n"}), os.path.join(work, "pages-repo")
    say("save", "Preparing " + full)
    cred = ["-c", "credential.helper=!gh auth git-credential"]
    shutil.rmtree(repo, ignore_errors=True)
    if run("gh", "repo", "view", full)[0] == 0:
        c, o = run("git", *cred, "clone", "-q", "https://github.com/%s.git" % full, repo)
        if c:
            raise Stop("Could not read %s: %s" % (full, o[-200:]))
        if os.listdir(repo) != [".git"] and not os.path.exists(os.path.join(repo, ".yummyseo")):
            raise Stop("You already have a repository called %s that this plugin did not make, so it was left alone" % full)
        for n in os.listdir(repo):
            if n != ".git":
                q = os.path.join(repo, n)
                shutil.rmtree(q) if os.path.isdir(q) else os.remove(q)
    else:
        c, o = run("gh", "repo", "create", full, "--public", "--description", "Blog of " + (site["name"] if site.get("no_domain") else site["domain"]))
        if c:
            raise Stop("GitHub said: " + o[-300:])
        run("git", "init", "-q", "-b", "main", repo)
        run("git", "remote", "add", "origin", "https://github.com/%s.git" % full, cwd=repo)
    shutil.copytree(d, repo, dirs_exist_ok=True)
    run("git", "add", "-A", cwd=repo)
    uid = run("gh", "api", "user", "-q", ".id")[1].split("\n")[0].strip()  # GitHub's private address, so a public repository never shows their email
    c, o = run("git", "-c", "user.name=" + me.strip(), "-c", "user.email=%s+%s@users.noreply.github.com" % (uid, me.strip()), "commit", "-q", "-m", msg, cwd=repo)
    if c and "nothing to commit" not in o:
        raise Stop("git commit: " + o[-200:])
    say("push", "Uploading to GitHub")
    c, o = run("git", *cred, "push", "-q", "origin", "HEAD:main", cwd=repo)
    if c:
        raise Stop("The upload was refused: " + o[-300:])
    run("gh", "api", "-X", "POST", "repos/%s/pages" % full, "-f", "source[branch]=main", "-f", "source[path]=/")
    if not site.get("no_domain"):
        run("gh", "api", "-X", "PUT", "repos/%s/pages" % full, "-f", "cname=" + name)
    return "github"


# ---------- is it really live? ----------
def wait_live(site, pages, say, minutes=6):
    """A page counts as live only when the public address serves this exact text."""
    left, end, n = dict(pages), time.time() + minutes * 60, 0
    while left and time.time() < end:
        for url, mark in list(left.items()):
            s, t = connection.see(url + ("&" if "?" in url else "?") + "v=%s" % mark)
            if s == 200 and 'content="%s %s"' % (blog.MARK, mark) in t:
                left.pop(url)
                n += 1
                say("check", "%d of %d pages are live" % (n, len(pages)), live=url)
        if left:
            time.sleep(4)
    return left


def publish(work, remove=(), say=lambda step, text, **k: print("  " + text, flush=True), minutes=6):
    site = blog.load_site(work)
    keep, new, st = selection(work, remove)
    if not new and not remove:
        raise Stop("Nothing is approved yet")
    connection.forget()
    todo = [s for s in connection.steps(site, False) if s["state"] == "todo"]
    if todo:
        raise Stop("First: %s%s" % (todo[0]["title"], " (%s)" % todo[0]["command"] if todo[0].get("command") else ""))
    if site["route"] == "repo":  # things change: prove it again right before sending
        say("build", "Checking that %s is still connected" % site["domain"])
        v = connection.verify(site)
        if v["verdict"] != "connected":
            raise Stop("Nothing was sent. " + v["why"])
    if not site.get("indexnow"):  # a public word that proves the pages are yours, so Bing accepts the news
        site["indexnow"] = secrets.token_hex(16)
        p = os.path.join(work, "site.json")
        d = {**json.load(open(p, encoding="utf-8")), "indexnow": site["indexnow"]}
        json.dump(d, open(p + ".tmp", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        os.replace(p + ".tmp", p)
    say("build", "Building %d %s" % (len(keep), "page" if len(keep) == 1 else "pages"))
    files = blog.build(work, site, keep)
    msg = ("Blog: publish " + ", ".join(p["slug"] for p in new)) if new else "Blog: take down " + ", ".join(remove)
    ref = {"repo": to_repo, "cloudflare": to_cloudflare, "github": to_github}[site["route"]](work, site, files, msg, say)
    today = dt.date.today().isoformat()
    for p in new:  # saved at once, so a slow host can't lose what was sent
        st[p["slug"]] = {**st.get(p["slug"], {}), "status": "live", "hash": p["hash"], "date": st[p["slug"]].get("date") or today, "url": blog.page_url(site, p["slug"]), "sent": ref[:10], "checked": False}
    for s in remove:
        st[s] = {"status": "draft"}
    blog.save_state(work, st)
    say("check", "Waiting for %s" % (site.get("host") or "your site"))
    for s in remove:
        end = time.time() + minutes * 60
        while time.time() < end and connection.see(blog.page_url(site, s) + "?v=%d" % time.time())[0] == 200:
            time.sleep(4)
    if site["route"] == "github" and not site.get("no_domain") and not connection.alive(site):
        minutes = 0.2  # waiting for the user's DNS record: no point in holding them here
    left = wait_live(site, {blog.page_url(site, p["slug"]): p["hash"] for p in new}, say, minutes)
    checked(work, site, [p for p in new if blog.page_url(site, p["slug"]) not in left])
    say("sent" if left else "done", "Sent" if left else "Live")
    return [blog.page_url(site, p["slug"]) for p in new if blog.page_url(site, p["slug"]) not in left], list(left)


def indexnow(site, urls):
    """Tells Bing and the other IndexNow search engines right away. ChatGPT search sometimes uses such providers."""
    key = "%s/%s.txt" % (site["url"].rstrip("/"), site.get("indexnow"))
    if not site["url"].startswith("https://") and "YUMMYSEO_INDEXNOW" not in os.environ:  # a local test is nobody's news
        return False
    if not urls or not site.get("indexnow") or connection.see(key)[1].strip() != site["indexnow"]:
        return False
    body = json.dumps({"host": urllib.parse.urlsplit(site["url"]).netloc, "key": site["indexnow"], "keyLocation": key, "urlList": urls}).encode()
    q = urllib.request.Request(os.environ.get("YUMMYSEO_INDEXNOW", "https://api.indexnow.org/indexnow"), data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(q, timeout=20) as r:
            return r.status in (200, 202)
    except Exception:
        return False


def checked(work, site, posts):
    st = blog.load_state(work)
    if indexnow(site, [blog.page_url(site, p["slug"]) for p in posts]):
        for p in posts:
            st[p["slug"]]["told"] = dt.date.today().isoformat()
    for p in posts:
        st[p["slug"]]["checked"] = True
    blog.save_state(work, st)


def recheck(work):
    """Looks again at everything that was sent but not seen live yet. studio.py runs this in the background."""
    site, st = blog.load_site(work), blog.load_state(work)
    wait = [p for p in blog.load_posts(work)[0] if st.get(p["slug"], {}).get("status") == "live" and not st[p["slug"]].get("checked") and st[p["slug"]].get("hash") == p["hash"]]
    ok = []
    for p in wait:
        s, t = connection.see(blog.page_url(site, p["slug"]) + "?v=%d" % time.time())
        if s == 200 and 'content="%s %s"' % (blog.MARK, p["hash"]) in t:
            ok.append(p)
    if ok:
        checked(work, site, ok)
        if site["route"] == "github" and not site.get("no_domain") and site["url"].startswith("https://"):  # https works now: always use it
            run("gh", "api", "-X", "PUT", "repos/%s/%s/pages" % (connection.gh_user(), worker(site)), "-F", "https_enforced=true")
    return len(wait) - len(ok)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--work", default="yummyseo"); ap.add_argument("--plan", action="store_true"); ap.add_argument("--yes", action="store_true")
    ap.add_argument("--remove", action="append", default=[]); ap.add_argument("--minutes", type=float, default=6); a = ap.parse_args()
    try:
        if a.yes:
            live, left = publish(a.work, a.remove, minutes=a.minutes)
            for u in live:
                print("LIVE", u)
            for u in left:
                print("SENT, NOT LIVE YET", u)
            if left:
                for s in plan(a.work, blog.load_site(a.work))["steps"]:
                    print("  [%s] %s  %s" % (s["state"], s["title"], s["detail"]))
        else:
            print(json.dumps(plan(a.work, blog.load_site(a.work), a.remove), indent=1, ensure_ascii=False))
    except Stop as e:
        sys.exit(str(e))
