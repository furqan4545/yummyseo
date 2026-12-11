"""Is the code really what the domain serves? And if not, what is left to do? Read-only checks, nothing is changed."""
import http.client, json, os, re, secrets, shutil, socket, ssl, struct, subprocess, time, urllib.parse, urllib.request
from common import UA, fetch

HOSTS = r"vercel|netlify|cloudflare|pages build|render|railway|firebase|amplify|deploy"
_cache = {}


def once(key, seconds, f):
    t, v = _cache.get(key, (0, None))
    if time.time() - t > seconds:
        v = f()
        _cache[key] = (time.time(), v)
    return v


def forget():
    """Look at everything again, and ask Cloudflare itself instead of trusting files."""
    _cache.clear()
    _cache["deep"] = (time.time(), True)


def sh(*a, cwd=None, timeout=40, raw=False):
    try:
        r = subprocess.run(a, cwd=cwd, capture_output=True, timeout=timeout, env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "NO_COLOR": "1"})
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None
    if r.returncode:
        return None
    return r.stdout if raw else r.stdout.decode("utf-8", "ignore").strip()


def dns(name, kind):
    _, _, t = fetch("https://dns.google/resolve?name=%s&type=%s" % (urllib.parse.quote(name), kind))
    try:
        return [a["data"].rstrip(".").lower() for a in json.loads(t).get("Answer", []) if a.get("type") == {"A": 1, "NS": 2, "CNAME": 5}[kind]]
    except ValueError:
        return []


def _name(d, i):
    out, end = [], None
    for _ in range(64):
        n = d[i]
        if n & 0xC0 == 0xC0:
            end = end or i + 2
            i = struct.unpack("!H", d[i:i + 2])[0] & 0x3FFF
        elif n == 0:
            return ".".join(out), end or i + 1
        else:
            out.append(d[i + 1:i + 1 + n].decode("ascii", "ignore"))
            i += n + 1
    return ".".join(out), end or i


def ask_server(server, name, kind):
    """One DNS question straight to one server. -> [(type, value)], or None if it did not answer."""
    qid = secrets.token_bytes(2)
    q = qid + b"\1\0\0\1\0\0\0\0\0\0" + b"".join(bytes([len(p)]) + p.encode() for p in name.split(".")) + b"\0" + struct.pack("!HH", kind, 1)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(3)
            s.connect((server, 53))
            s.send(q)
            d = s.recv(4096)
        if d[:2] != qid:
            return None
        i, out = _name(d, 12)[1] + 4, []
        for _ in range(struct.unpack("!H", d[6:8])[0]):
            _, i = _name(d, i)
            t, _, _, n = struct.unpack("!HHIH", d[i:i + 10])
            i += 10
            out.append((t, socket.inet_ntoa(d[i:i + 4]) if t == 1 else _name(d, i)[0].lower() if t == 5 else ""))
            i += n
        return out
    except (OSError, IndexError, struct.error):
        return None


def fresh(name, kind):
    """The answer from the domain's own name server. Nobody's memory of "does not exist" gets in the way."""
    zone = name
    while zone.count(".") >= 1:
        ns = once("ns " + zone, 3600, lambda: dns(zone, "NS"))
        for s in ns[:3]:
            try:
                r = ask_server(socket.gethostbyname(s), name, {"A": 1, "CNAME": 5}[kind])
            except OSError:
                r = None
            if r is not None:
                return r
        if ns:
            break
        zone = zone.split(".", 1)[1]
    return [({"A": 1, "CNAME": 5}[kind], v) for v in dns(name, kind)]


def cname(name):
    return [v for t, v in fresh(name, "CNAME") if t == 5]


class _Pinned(http.client.HTTPSConnection):
    ip = None

    def connect(self):
        self.sock = ssl.create_default_context().wrap_socket(socket.create_connection((self.ip, 443), self.timeout), server_hostname=self.host)


def see(url):
    """Opens a page the way the rest of the world does, past this computer's own DNS memory. -> (status, text)"""
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or u.port:
        s, _, t = fetch(url, gap=0.1)
        return s, t
    ans = fresh(u.hostname, "A")
    ips = [v for t, v in ans if t == 1]
    if not ips:
        for t, v in ans:
            if t == 5:
                try:
                    ips = [socket.gethostbyname(v)]
                except OSError:
                    pass
    if not ips:
        return "DNS", ""
    try:
        h = _Pinned(u.hostname, timeout=15)
        h.ip = ips[0]
        h.request("GET", (u.path or "/") + ("?" + u.query if u.query else ""), headers={"User-Agent": UA, "Accept": "text/html,*/*"})
        r = h.getresponse()
        t = r.read(3_000_000).decode("utf-8", "ignore")
        h.close()
        if r.status in (301, 302, 303, 307, 308):
            s, _, t = fetch(urllib.parse.urljoin(url, r.getheader("Location") or url), gap=0.1)
            return s, t
        return r.status, t
    except ssl.SSLError:
        return "SSL", ""
    except OSError:
        return "ERR", ""


def here(url):
    """Can this computer open it too, or does it still remember that the name did not exist?"""
    try:
        socket.getaddrinfo(urllib.parse.urlsplit(url).hostname, 443)
        return True
    except OSError:
        return False


def body(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity", "Cache-Control": "no-cache"}), timeout=15) as r:
            return r.read(2_000_000)
    except Exception:
        return None


def full_name(origin):
    m = re.search(r"github\.com[:/]+([^/]+/[^/]+?)(\.git)?/?$", origin or "")
    return m.group(1) if m else None


def github(path):
    t = sh("gh", "api", path)
    if t is None:
        s, _, t = fetch("https://api.github.com/" + path)
        t = t if s == 200 else None
    try:
        return json.loads(t) if t else None
    except ValueError:
        return None


def same_files(site):
    """Compares files in the repo with the same files on the live domain, byte for byte."""
    ref, sd = site["remote"] + "/" + site["branch"], site["static_dir"]
    files = []
    for line in (sh("git", "ls-tree", "-r", "-l", ref, *(["--", sd + "/"] if sd else []), cwd=site["repo"]) or "").split("\n"):
        m = re.match(r"\d+ blob [0-9a-f]+\s+(\d+)\t(.+)", line)
        if m and 300 < int(m.group(1)) < 400000 and re.search(r"\.(html|css|js|txt|svg|png|webp|jpe?g|ico|xml|json)$", m.group(2)) and not re.search(r"(^|/)(\.|node_modules|package(-lock)?\.json)", m.group(2)):
            files.append(m.group(2))
    rank = lambda f: (f.count("/"), {"txt": 0, "css": 0, "svg": 1, "png": 1, "webp": 1, "html": 2}.get(f.rsplit(".", 1)[-1], 3), f)
    same, tried = [], []
    for f in sorted(files, key=rank)[:6]:
        a, b = sh("git", "show", "%s:%s" % (ref, f), cwd=site["repo"], raw=True), body("https://%s/%s" % (site["domain"], f[len(sd) + 1:] if sd else f))
        tried.append(f)
        if a is not None and a == b:
            same.append(f)
    return same, tried


def auto_deploy(site):
    full = full_name(site.get("origin"))
    if not full:
        return None
    pg = github("repos/%s/pages" % full)
    if pg and (pg.get("cname") or "").lower() in (site["domain"], "www." + site["domain"]):
        return "GitHub Pages"
    s = github("repos/%s/commits/%s/status" % (full, urllib.parse.quote(site["branch"], safe="")))
    for x in (s or {}).get("statuses", []):
        if re.search(HOSTS, x["context"], re.I) and x["state"] in ("success", "pending"):
            return x["context"].split(" ")[0].split("/")[0].title() if not re.search("pages", x["context"], re.I) else x["context"]
    c = github("repos/%s/commits/%s/check-runs" % (full, urllib.parse.quote(site["branch"], safe="")))
    for x in (c or {}).get("check_runs", []):
        if re.search(HOSTS, x["name"] + " " + ((x.get("app") or {}).get("slug") or ""), re.I) and x.get("conclusion") in ("success", None):
            return x["name"]
    return None


def verify(site):
    """-> {verdict, why, host}. verdict: connected / by-hand / different / not-on-github"""
    if not full_name(site.get("origin")):
        return {"verdict": "not-on-github", "why": "Your code is not on GitHub, so there is nothing to push to."}
    if sh("git", "fetch", "--quiet", site["remote"], site["branch"], cwd=site["repo"]) is None:
        return {"verdict": "not-on-github", "why": "GitHub did not let this computer read %s." % full_name(site["origin"])}
    same, tried = same_files(site)
    host = auto_deploy(site)
    ok = len(same) >= 2 or (len(tried) == len(same) == 1)
    proof = "%d of %d files on %s match your GitHub code exactly" % (len(same), len(tried), site["domain"])
    if ok and host:
        return {"verdict": "connected", "why": proof + ", and %s puts every push live." % host, "host": host}
    if ok:
        return {"verdict": "by-hand", "why": proof + ", but nothing puts a push live by itself."}
    return {"verdict": "different", "why": "%s does not show the code in %s (%d of %d files match)." % (site["domain"], full_name(site["origin"]), len(same), len(tried))}


# ---------- what is left to do, checked live ----------
def gh_user():
    return once("gh", 5, lambda: sh("gh", "api", "user", "-q", ".login"))


def cf_user():
    """Signed in to Cloudflare? Normally just looks whether a sign-in file is there (its content is never read).
    "Check Again" and Publish ask Cloudflare's own tool."""
    if os.environ.get("CLOUDFLARE_API_TOKEN"):
        return True
    h = os.path.expanduser("~")
    for d in (".wrangler", "Library/Preferences/.wrangler", ".config/.wrangler", os.path.join(os.environ.get("APPDATA", "-"), "xdg.config", ".wrangler")):
        p = os.path.join(h, d, "config")
        if os.path.isdir(p) and any(not n.startswith(".") for n in os.listdir(p)):
            return True
    if "deep" not in _cache:
        return False

    def ask():
        o = sh("npx", "--yes", "wrangler@4", "whoami", timeout=150)
        return bool(o) and not re.search(r"not (authenticated|logged in)", o, re.I)
    return once("cf", 120, ask)


def steps(site, sent):
    """Each step: title, detail, state (done / todo / later / auto), and a command or values to copy."""
    r, out = site["route"], []
    add = lambda title, state, detail="", **k: out.append({"title": title, "state": state, "detail": detail, **k})
    name = urllib.parse.urlsplit(site["url"]).netloc
    if r == "repo":
        add("Your domain shows this code", "done", site.get("proof", ""))
        add("A push goes live by itself", "done", site.get("host", ""))
        return out
    if r == "cloudflare":
        have = shutil.which("npx") is not None
        add("Install Node", "done" if have else "todo", "" if have else "Get it at nodejs.org, then come back.")
        add("Sign in to Cloudflare", "done" if have and cf_user() else "todo", "Run this, and press Allow in the browser.", command="npx wrangler login")
        add("Connect %s" % name, "done" if sent and alive(site) else "auto", "Publish does this for you, because your domain is already at Cloudflare.")
        return out
    have = shutil.which("gh") is not None
    me = gh_user() if have else None
    if not have:
        add("Install the GitHub command", "todo", "Get it at cli.github.com, then come back.")
    add("Sign in to GitHub", "done" if me else "todo", "Signed in as %s" % me if me else "Run this, and press Authorize in the browser.", **({} if me else {"command": "gh auth login --web --hostname github.com --git-protocol https"}))
    add("Make the blog", "done" if sent else "auto", "" if sent else "Publish does this for you, free, on GitHub Pages.")
    if site.get("no_domain"):
        return out
    target = "%s.github.io" % (me or "YOUR-GITHUB-NAME").lower()
    got = once("dns", 5, lambda: cname(name)) if sent else []
    add("Add one DNS record at %s" % site.get("dns", "your domain company"), "done" if target in got else ("todo" if sent else "later"),
        ("It points to %s now. Change it to the value below." % got[0]) if got and target not in got else ("Found it." if target in got else ("" if sent else "Publish first, then add this. ") + "Often within the hour, sometimes up to a day."),
        values=[["Type", "CNAME"], ["Name", name.rsplit("." + site["domain"], 1)[0]], ["Value", target]])
    add("Padlock (https)", "done" if sent and alive(site) else "later", "GitHub makes it after the DNS record is found. It can take up to a day.")
    return out


def alive(site):
    return once("alive", 8, lambda: see(site["url"].rstrip("/") + "/")[0] == 200)


def ready(site):
    """Can Publish be pressed? Only what must come first counts."""
    return all(s["state"] != "todo" for s in steps(site, False))
