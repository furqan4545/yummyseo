"""Shared helpers. Python 3.9+, standard library only, no account, no key."""
import gzip, html, re, socket, ssl, threading, time, urllib.error, urllib.parse, urllib.request, urllib.robotparser

UA = "Mozilla/5.0 (compatible; undercut/0.2; free SEO helper)"
_lock, _last, _robots = threading.Lock(), {}, {}


class _Follow(urllib.request.HTTPRedirectHandler):
    """Python before 3.11 does not follow a 308 (permanent redirect)."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, 307 if code == 308 else code, msg, headers, newurl)

    def http_error_308(self, req, fp, code, msg, headers):
        return self.http_error_302(req, fp, code, msg, headers)


urllib.request.install_opener(urllib.request.build_opener(_Follow))


def host(u):
    return urllib.parse.urlparse(u).netloc.lower().replace("www.", "", 1)


def fetch(url, timeout=20, gap=0.35, method="GET"):
    """-> (status, final_url, text). status is an int, or 'DNS' / 'SSL' / 'TIMEOUT' / 'ERR'."""
    h = host(url)
    with _lock:  # never more than one request every `gap` seconds to the same site
        wait = max(0, _last.get(h, 0) + gap - time.time())
        _last[h] = time.time() + wait
    if wait:
        time.sleep(wait)
    parts = urllib.parse.urlsplit(url)
    safe = urllib.parse.urlunsplit(parts._replace(
        path=urllib.parse.quote(parts.path, safe="/%:@!$&'()*+,;=~-._"),
        query=urllib.parse.quote(parts.query, safe="=&%:@!$'()*+,;/?~-._")))
    req = urllib.request.Request(safe, method=method, headers={
        "User-Agent": UA, "Accept": "text/html,application/xml,*/*", "Accept-Language": "en-US,en"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            d = r.read(8_000_000)
            if d[:2] == b"\x1f\x8b":
                d = gzip.decompress(d)
            return r.status, r.geturl(), d.decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, url, ""
    except urllib.error.URLError as e:
        r = e.reason
        if isinstance(r, socket.gaierror):
            return "DNS", url, ""
        if isinstance(r, ssl.SSLError):
            return "SSL", url, ""
        return ("TIMEOUT" if "timed out" in str(r) else "ERR"), url, ""
    except (socket.timeout, TimeoutError):
        return "TIMEOUT", url, ""
    except Exception:
        return "ERR", url, ""


def allowed(url):
    """Respect the site's robots.txt."""
    root = "{0.scheme}://{0.netloc}".format(urllib.parse.urlsplit(url))
    if root not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        s, _, t = fetch(root + "/robots.txt")
        rp.parse(t.splitlines() if s == 200 else [])
        _robots[root] = (rp, t if s == 200 else "")
    return _robots[root][0].can_fetch(UA, url)


def robots_text(root):
    allowed(root + "/")
    return _robots[root][1]


def strip(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()


STOP = set("a an the and or of to in on for with your you my our how what why when is are do does can best top vs it its "
           "this that from by at as be guide".split())


def words(t):
    out = []
    for w in re.findall(r"[a-z0-9]+", (t or "").lower()):
        if w in STOP or re.fullmatch(r"20\d\d", w):
            continue
        if len(w) > 4 and w.endswith("ies"):
            w = w[:-3] + "y"
        elif len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.append(w)
    return out


def overlap(a, b):
    """How much of phrase `a` is inside `b`, 0 to 1."""
    A, B = set(words(a)), set(words(b))
    return len(A & B) / len(A) if A else 0.0
