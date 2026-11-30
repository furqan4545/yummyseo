"""Turns yummyseo/posts/*.md into finished pages. Standard library only. Used by studio.py and golive.py."""
import datetime as dt, hashlib, html, json, os, re
from common import overlap

esc = lambda s: html.escape(s or "", quote=True)
MARK = "yummyseo"


# ---------- files ----------
def load_site(work):
    return json.load(open(os.path.join(work, "site.json"), encoding="utf-8"))


def load_state(work):
    p = os.path.join(work, "state.json")
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}


def save_state(work, st):
    p = os.path.join(work, "state.json")
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(st, f, indent=1, ensure_ascii=False)
    os.replace(p + ".tmp", p)


def slugify(t):
    return re.sub(r"[^a-z0-9]+", "-", (t or "").lower()).strip("-")


def read_post(path):
    t = open(path, encoding="utf-8").read().replace("\r\n", "\n")
    m = re.match(r"---\n(.*?)\n---\n?(.*)", t, re.S)
    if not m:
        raise ValueError("%s: needs front matter (title, description, slug)" % os.path.basename(path))
    f = {}
    for line in m.group(1).split("\n"):
        k, s, v = line.partition(":")
        if s:
            v = v.strip()
            f[k.strip()] = v[1:-1] if len(v) > 1 and v[0] == v[-1] and v[0] in "\"'" else v
    if not f.get("title"):
        raise ValueError("%s: needs a title" % os.path.basename(path))
    f["slug"] = slugify(f.get("slug") or f["title"])
    f["body"] = m.group(2).strip()
    f["path"] = path
    f["hash"] = hashlib.sha1((f["title"] + f.get("description", "") + f["body"]).encode()).hexdigest()[:10]
    f["words"] = len(re.findall(r"\w+", f["body"]))
    return f


def load_posts(work):
    d, out, bad = os.path.join(work, "posts"), [], []
    for n in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if n.endswith(".md") and not n.startswith("."):
            try:
                out.append(read_post(os.path.join(d, n)))
            except ValueError as e:
                bad.append(str(e))
    return out, bad


def status_of(post, st):
    """An approval is for one exact text. Change the file and it needs approving again."""
    s = st.get(post["slug"], {})
    k = s.get("status", "draft")
    if k in ("approved", "live") and s.get("hash") != post["hash"]:
        return "changed"
    return k


# ---------- Markdown ----------
def inline(s, site):
    keep = []

    def hold(h):
        keep.append(h)
        return "\0%d\0" % (len(keep) - 1)

    def link(m):
        u = m.group(2)
        if not re.match(r"(https?://|/|#|mailto:)", u):
            u = "#"
        if u.startswith("/") and site.get("route") != "repo":
            u = "https://" + site["domain"] + u
        return hold('<a href="%s">' % esc(u)) + m.group(1) + hold("</a>")

    s = re.sub(r"`([^`]+)`", lambda m: hold("<code>%s</code>" % esc(m.group(1))), s)
    s = re.sub(r"\[\[([^\]\[]{1,20})\]\]", lambda m: hold("<kbd>%s</kbd>" % esc(m.group(1))), s)
    s = re.sub(r"!\[([^\]]*)\]\(([^)\s]+)\)", lambda m: hold(img(m.group(1), m.group(2), site)), s)
    s = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, s)
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"<em>\1</em>", s)
    return re.sub(r"\0(\d+)\0", lambda m: keep[int(m.group(1))], s)


def img(alt, src, site):
    if not re.match(r"(https?://|/)", src):
        src = base_path(site) + "/img/" + os.path.basename(src)
    elif src.startswith("/") and site.get("route") != "repo":
        src = "https://" + site["domain"] + src
    return '<img src="%s" alt="%s" loading="lazy" decoding="async">' % (esc(src), esc(alt))


def cls(site, tag):
    c = site.get("classes", {}).get(tag)
    return ' class="%s"' % esc(c) if c else ""


def markdown(t, site):
    out, lines, i = [], t.split("\n"), 0
    il = lambda s: inline(s.strip(), site)
    while i < len(lines):
        l = lines[i]
        if not l.strip():
            i += 1
        elif l.startswith("```"):
            j = i + 1
            while j < len(lines) and not lines[j].startswith("```"):
                j += 1
            out.append("<pre><code>%s</code></pre>" % esc("\n".join(lines[i + 1:j])))
            i = j + 1
        elif re.match(r"#{2,4}\s", l):
            n = len(l) - len(l.lstrip("#"))
            out.append('<h%d id="%s">%s</h%d>' % (n, slugify(l.lstrip("# ")), il(l.lstrip("# ")), n))
            i += 1
        elif re.match(r"(-{3,}|\*{3,})\s*$", l):
            out.append("<hr>")
            i += 1
        elif l.lstrip().startswith("|") and i + 1 < len(lines) and re.match(r"\s*\|?[\s:|-]+\|?\s*$", lines[i + 1]):
            row = lambda s: [c.strip() for c in s.strip().strip("|").split("|")]
            head, j, body = row(l), i + 2, []
            while j < len(lines) and lines[j].lstrip().startswith("|"):
                body.append(row(lines[j]))
                j += 1
            out.append('<div class="ys-table"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (
                "".join('<th scope="col">%s</th>' % il(c) for c in head),
                "".join("<tr>%s</tr>" % "".join("<td>%s</td>" % il(c) for c in r) for r in body)))
            i = j
        elif l.startswith(">"):
            j, q = i, []
            while j < len(lines) and lines[j].startswith(">"):
                q.append(lines[j].lstrip("> "))
                j += 1
            out.append("<blockquote><p>%s</p></blockquote>" % il(" ".join(q)))
            i = j
        elif re.match(r"\s*([-*]|\d+\.)\s+", l):
            tag = "ol" if re.match(r"\s*\d+\.", l) else "ul"
            items = []
            while i < len(lines):
                m = re.match(r"\s*([-*]|\d+\.)\s+(.*)", lines[i])
                if m:
                    items.append(m.group(2))
                elif lines[i].startswith("  ") and lines[i].strip() and items:
                    items[-1] += " " + lines[i].strip()
                else:
                    break
                i += 1
            out.append("<%s%s>%s</%s>" % (tag, cls(site, tag), "".join("<li>%s</li>" % il(x) for x in items), tag))
        else:
            j, p = i, []
            while j < len(lines) and lines[j].strip() and not re.match(r"(#{2,4}\s|```|>|\||\s*([-*]|\d+\.)\s+)", lines[j]):
                p.append(lines[j].strip())
                j += 1
            if j == i:  # a lone | or similar: treat it as text
                p, j = [lines[i].strip()], i + 1
            m = re.fullmatch(r"!\[([^\]]*)\]\(([^)\s]+)\)", " ".join(p))
            out.append("<figure>%s<figcaption>%s</figcaption></figure>" % (img(m.group(1), m.group(2), site), esc(m.group(1)))
                       if m else "<p%s>%s</p>" % ("" if out else cls(site, "p"), il(" ".join(p))))
            i = j
    return "\n".join(out)


# ---------- addresses ----------
def base_path(site):
    """'/blog' on the user's own site, '' on blog.their-domain."""
    return re.sub(r"^https?://[^/]+", "", site["url"]).rstrip("/")


def page_url(site, slug):
    return site["url"].rstrip("/") + "/" + slug + {"clean": "", "html": ".html", "dir": "/"}[site.get("style", "dir")]


def page_file(site, slug):
    return slug + "/index.html" if site.get("style", "dir") == "dir" else slug + ".html"


def index_url(site):
    if site.get("route") == "github" and base_path(site):
        return site["url"].rstrip("/") + "/"  # GitHub Pages redirects a folder without its slash
    return site["url"].rstrip("/") + {"clean": "", "html": "/index.html", "dir": "/"}[site.get("style", "dir")]


# ---------- pages ----------
CSS = """<style>
.ys-article{--ys-line:color-mix(in srgb,currentColor 16%,transparent);--ys-soft:color-mix(in srgb,currentColor 6%,transparent);max-width:44rem;margin-inline:auto;overflow-wrap:break-word}
.ys-article h1{text-wrap:balance}.ys-article .ys-meta{opacity:.8;margin:.75em 0 1.75em;font-size:.9em}
.ys-article img,.ys-article video{max-width:100%;height:auto;border-radius:12px}.ys-article figure{margin:1.6em 0}.ys-article figcaption{font-size:.875em;opacity:.75;margin-top:.5em}
.ys-article .ys-table{overflow-x:auto;margin:1.4em 0}.ys-article table{border-collapse:collapse;width:100%;font-size:.95em}.ys-article th,.ys-article td{text-align:start;padding:.6em .8em .6em 0;border-bottom:1px solid var(--ys-line);vertical-align:top}
.ys-article pre{background:var(--ys-soft);padding:1em;border-radius:12px;overflow-x:auto}.ys-article code{font:.9em ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--ys-soft);padding:.1em .35em;border-radius:5px}.ys-article pre code{background:none;padding:0}
.ys-article kbd{white-space:nowrap;font:inherit;font-size:.9em;border:1px solid var(--ys-line);border-radius:5px;padding:.05em .4em;background:var(--ys-soft)}
.ys-article ol:not([class]){list-style:decimal;padding-inline-start:1.5em}.ys-article ul:not([class]){list-style:disc;padding-inline-start:1.5em}.ys-article li{margin-block:.3em}
.ys-article blockquote{margin:1.4em 0;padding-inline-start:1.1em;border-inline-start:3px solid var(--ys-line)}
.ys-list{list-style:none;padding:0;margin:2em 0}.ys-list li{padding:1.1em 0;border-top:1px solid var(--ys-line)}.ys-list a{font-weight:600;font-size:1.1em}.ys-list p{margin:.35em 0 0}
</style>"""


def nice(d):
    d = dt.date.fromisoformat(d)
    return "%d %s" % (d.day, d.strftime("%B %Y"))


def head(site, title, desc, url, kind, extra="", mark=""):
    og = [("og:type", kind), ("og:site_name", site["name"]), ("og:title", title), ("og:description", desc), ("og:url", url)]
    if site.get("image"):
        og.append(("og:image", site["image"]))
    return "\n".join(['<title>%s</title>' % esc(title), '<meta name="description" content="%s">' % esc(desc),
                      '<link rel="canonical" href="%s">' % esc(url), '<meta name="generator" content="%s %s">' % (MARK, mark),
                      '<meta name="twitter:card" content="%s">' % ("summary_large_image" if site.get("image") else "summary")]
                     + ['<meta property="%s" content="%s">' % (k, esc(v)) for k, v in og] + [CSS, extra])


def fill(work, site, h, main):
    t = open(os.path.join(work, site.get("template", "template.html")), encoding="utf-8").read()
    return t.replace("<!--yummyseo:head-->", h).replace("<!--yummyseo:main-->", main)


def ld(o):
    return '<script type="application/ld+json">%s</script>' % json.dumps(o, ensure_ascii=False).replace("</", "<\\/")


def render_post(work, site, p, date):
    url = page_url(site, p["slug"])
    org = {"@type": "Organization", "name": site["name"], "url": "https://%s/" % site["domain"]}
    a = {"@context": "https://schema.org", "@type": "BlogPosting", "headline": p["title"], "description": p.get("description", ""),
         "datePublished": date, "dateModified": dt.date.today().isoformat() if p.get("updated") else date,
         "mainEntityOfPage": url, "author": {"@type": "Person", "name": p["author"]} if p.get("author") else org, "publisher": org}
    main = '<article class="ys-article"><h1>%s</h1><p class="ys-meta"><a href="%s">Blog</a> · <time datetime="%s">%s</time></p>\n%s</article>' % (
        esc(p["title"]), esc(re.sub(r"^https?://[^/]+", "", index_url(site)) or "/"), date, nice(date), markdown(p["body"], site))
    title = p["title"] if site["name"].lower() in p["title"].lower() else "%s – %s" % (p["title"], site["name"])
    return fill(work, site, head(site, title, p.get("description", ""), url, "article", ld(a), p["hash"]), main)


def render_index(work, site, items):
    li = "".join('<li><a href="%s">%s</a><p>%s</p><p class="ys-meta"><time datetime="%s">%s</time></p></li>' % (
        esc(re.sub(r"^https?://[^/]+", "", page_url(site, p["slug"]))), esc(p["title"]), esc(p.get("description", "")), d, nice(d)) for p, d in items)
    main = '<article class="ys-article"><h1>%s Blog</h1><ul class="ys-list">%s</ul></article>' % (esc(site["name"]), li)
    return fill(work, site, head(site, "%s Blog" % site["name"], "Guides and tests from %s." % site["name"], index_url(site), "website", "", "index"), main)


def build(work, site, items):
    """items: [(post, date)] -> {path inside the blog folder: bytes}"""
    items = sorted(items, key=lambda x: (x[1], x[0]["slug"]), reverse=True)
    out = {page_file(site, p["slug"]): render_post(work, site, p, d).encode() for p, d in items}
    out["index.html"] = render_index(work, site, items).encode()
    out["sitemap.xml"] = ('<?xml version="1.0" encoding="UTF-8"?>\n<!-- %s -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % (
        MARK, "".join("  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (esc(u), d) for u, d in
                      ([(index_url(site), items[0][1])] if items else []) + [(page_url(site, p["slug"]), d) for p, d in items]))).encode()
    if site.get("indexnow"):
        out[site["indexnow"] + ".txt"] = site["indexnow"].encode()
    names = set(re.findall(r'src="%s/img/([^"]+)"' % re.escape(base_path(site)), "".join(v.decode() for k, v in out.items() if k.endswith(".html"))))
    for n in names:
        f = os.path.join(work, "posts", "img", os.path.basename(n))
        if os.path.exists(f):
            out["img/" + n] = open(f, "rb").read()
    return out


# ---------- checks shown next to each article ----------
def lint(work, site, p, others=()):
    w, b = [], p["body"]
    if re.search(r"TODO|TBD|\[your |lorem ipsum|XXX", b + p["title"], re.I):
        w.append("Has a placeholder that still needs filling in")
    if not p.get("description"):
        w.append("No description for the Google result")
    elif len(p["description"]) > 165:
        w.append("Description is %d characters, Google cuts it near 160" % len(p["description"]))
    if len(p["title"]) > 65:
        w.append("Title is %d characters, Google cuts it near 60" % len(p["title"]))
    if p["words"] < 250:
        w.append("Only %d words" % p["words"])
    if not p.get("own"):
        w.append("Nothing in it that only you could write")
    if not re.search(r"\]\((/|https?://(www\.)?%s)" % re.escape(site["domain"]), b):
        w.append("No link to your own pages")
    for n in re.findall(r"!\[[^\]]*\]\(([^)\s]+)\)", b):
        if not re.match(r"(https?://|/)", n) and not os.path.exists(os.path.join(work, "posts", "img", os.path.basename(n))):
            w.append("Picture missing: " + n)
    if sum(o["slug"] == p["slug"] for o in others) > 1:
        w.append("Another article has the same address")
    y = os.path.join(work, "you.json")
    if p.get("search") and os.path.exists(y):
        for pg in json.load(open(y, encoding="utf-8")).get("read", []):
            q = pg.get("phrase", "")
            if q and overlap(p["search"], q) >= 0.99 and overlap(q, p["search"]) >= 0.99:
                w.append("You already have a page for this search: " + re.sub(r"^https?://[^/]+", "", pg["url"]))
                break
    return w
