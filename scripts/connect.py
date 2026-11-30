#!/usr/bin/env python3
"""Finds out how a site goes live, and copies its look for the blog.
   connect.py example.com [--repo PATH] [--folder blog] [--template PAGE.html|URL] [--work yummyseo]
Writes yummyseo/site.json and yummyseo/template.html. Changes nothing on the site or in the repo."""
import argparse, html, json, os, re, subprocess, sys, urllib.parse
import connection
from blog import slugify
from common import fetch, host, strip
from connection import dns

BUILDERS = [("Wix", r"x-wix|wixstatic|parastorage"), ("Squarespace", r"squarespace"), ("Shopify", r"cdn\.shopify|shopify"),
            ("Webflow", r"webflow"), ("Framer", r"framerusercontent|framer\.com"), ("WordPress", r"wp-content|wp-json"), ("Ghost", r"ghost\.(io|org)|content=\"Ghost")]
DNS = [("Cloudflare", "ns.cloudflare.com"), ("GoDaddy", "domaincontrol.com"), ("Namecheap", "registrar-servers.com"), ("Google / Squarespace", "googledomains.com"),
       ("Squarespace", "squarespacedns.com"), ("Vercel", "vercel-dns.com"), ("Netlify", "nsone.net"), ("Hostinger", "dns-parking.com"), ("Porkbun", "porkbun.com"),
       ("Wix", "wixdns.net"), ("AWS Route 53", "awsdns"), ("IONOS", "ui-dns"), ("Gandi", "gandi.net"), ("DNSimple", "dnsimple")]
CONTENT = ["src/content/blog", "src/content/posts", "content/blog", "content/posts", "content/post", "_posts", "src/posts", "posts", "src/pages/blog", "app/blog", "data/blog", "blog"]
STATIC = [("next", "public", "html"), ("astro", "public", "dir"), ("vite", "public", "dir"), ("nuxt", "public", "dir"), ("gatsby", "static", "dir"),
          ("@sveltejs/kit", "static", "html"), ("react-scripts", "public", "dir"), ("@11ty/eleventy", "", "dir"), ("hugo", "static", "dir"), ("jekyll", "", "dir")]


def sh(*a, cwd=None):
    r = subprocess.run(a, cwd=cwd, capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def look_repo(repo):
    r = {"repo": repo, "remote": "origin"}
    tracked = sh("git", "ls-files", cwd=repo).split("\n")
    has = set(tracked)
    r["branch"] = sh("git", "symbolic-ref", "--short", "refs/remotes/origin/HEAD", cwd=repo).replace("origin/", "") or sh("git", "branch", "--show-current", cwd=repo)
    r["origin"] = re.sub(r"//[^@/]+@", "//", sh("git", "remote", "get-url", "origin", cwd=repo))
    static, style, fw = None, "dir", "plain HTML"
    rd = lambda f: open(os.path.join(repo, f), encoding="utf-8", errors="ignore").read()
    if "vercel.json" in has:
        v = json.loads(rd("vercel.json"))
        static = v.get("outputDirectory") if v.get("buildCommand") == "" or v.get("framework", 1) is None else None
        style = "clean" if v.get("cleanUrls") else style
    if "netlify.toml" in has and not static:
        m, c = re.search(r'publish\s*=\s*"([^"]+)"', rd("netlify.toml")), re.search(r'command\s*=\s*"([^"]+)"', rd("netlify.toml"))
        static = m.group(1) if m and not c else None
    if static is None:
        deps = {}
        if "package.json" in has:
            j = json.loads(rd("package.json"))
            deps = {**j.get("dependencies", {}), **j.get("devDependencies", {})}
        if any(f in has for f in ("hugo.toml", "hugo.yaml", "config.toml")) and any(f.startswith("content/") for f in has):
            deps["hugo"] = 1
        if "_config.yml" in has:
            deps["jekyll"] = 1
        for n, s, st in STATIC:
            if n in deps:
                fw, static, style = n, s, ("clean" if style == "clean" else st)
                break
        else:
            static = os.path.dirname(min([f for f in tracked if f.endswith("index.html")] or ["index.html"], key=lambda f: f.count("/")))
    r.update(framework=fw, static_dir=(static or "").strip("/"), style=style)
    for c in CONTENT:
        md = [f for f in tracked if f.startswith(c + "/") and re.search(r"\.(md|mdx|markdown)$", f)]
        if md:
            r["existing_blog"] = {"folder": c, "posts": len(md), "newest": max(md, key=lambda f: os.path.getmtime(os.path.join(repo, f)) if os.path.exists(os.path.join(repo, f)) else 0)}
            break
    w = [f for f in tracked if re.search(r"\.(py|js|mjs|ts|rb|sh)$", f) and os.path.exists(os.path.join(repo, f)) and os.path.getsize(os.path.join(repo, f)) < 400000 and re.search(r"(write|open)\w*.{0,60}robots\.txt|robots\.txt.{0,40}write", rd(f))]
    if w:
        r["robots_written_by"] = w[0]
    if r["static_dir"] and any(re.match(re.escape(r["static_dir"]) + r"/blog(/|\.html)", f) for f in tracked):
        r["blog_taken"] = True
    return r, tracked


def absolute(t, page, domain, keep_host, clean=False):
    """Every link in the copied header and footer keeps working from /blog/anything."""
    ids = set(re.findall(r'\sid=["\']([^"\']+)', t))

    def one(u):
        u = html.unescape(u.strip())
        if re.match(r"(data:|mailto:|tel:|javascript:|#$)", u) or (u.startswith("#") and u[1:] in ids):
            return html.escape(u, quote=True)
        a = urllib.parse.urljoin(page, u)
        if not keep_host and host(a) == domain:
            p = urllib.parse.urlsplit(a)
            path = p.path or "/"
            if clean:  # their host drops .html, so link to the final address, not to a redirect
                path = re.sub(r"\.html$", "", re.sub(r"(^|/)index\.html$", r"\1", path))
            a = urllib.parse.urlunsplit(("", "", path, p.query, p.fragment))
        return html.escape(a, quote=True)
    t = re.sub(r'(\s(?:href|src|poster|data-src|action)=)(["\'])(.*?)\2', lambda m: m.group(1) + '"' + one(m.group(3)) + '"', t)
    return re.sub(r'(\ssrcset=)(["\'])(.*?)\2', lambda m: m.group(1) + '"' + ", ".join(" ".join([one(x.split()[0])] + x.split()[1:]) for x in m.group(3).split(",") if x.strip()) + '"', t)


def make_template(t, page, domain, keep_host, clean=False):
    m = re.search(r"(<main\b[^>]*>)(.*)(</main>)", t, re.S | re.I)
    h = re.search(r"(<head\b[^>]*>)(.*?)(</head>)", t, re.S | re.I)
    if not (m and h) or len(strip(m.group(2))) < 80:
        return None
    hd = h.group(2)
    for p in (r"<title>.*?</title>", r'<meta\b[^>]*\bname=["\'](?:description|robots|googlebot|generator|keywords|author|twitter:[^"\']+)["\'][^>]*>', r'<meta\b[^>]*\bproperty=["\'](?:og|article):[^>]*>',
              r'<meta\b[^>]*\bname=["\']google-site-verification["\'][^>]*>(?:\s*<!--.*?-->)?', r'<link\b[^>]*\brel=["\'](?:canonical|alternate|prev|next)["\'][^>]*>', r'(?:<!--[^>]*-->\s*)?<script\b[^>]*application/ld\+json[^>]*>.*?</script>(?:\s*<!--\s*ld:end\s*-->)?'):
        hd = re.sub(p, "", hd, flags=re.S | re.I)
    out = t[:h.start(2)] + re.sub(r"\n\s*\n+", "\n", hd.rstrip()) + "\n<!--yummyseo:head-->\n" + t[h.end(2):m.start(2)] + "\n<!--yummyseo:main-->\n" + t[m.end(2):]
    return absolute(re.sub(r'\saria-current=["\']page["\']', "", out), page, domain, keep_host, clean)


def learn_classes(t):
    """Their own class names for lists and the first paragraph, so articles look like the rest of the site."""
    m, out = re.search(r"<main\b[^>]*>(.*)</main>", t, re.S | re.I), {}
    for tag, rx in (("ol", r"."), ("ul", r"."), ("p", r"lede|lead|intro|standfirst|subtitle")):
        for c in re.findall(r"<%s\b[^>]*\bclass=[\"']([^\"']+)" % tag, m.group(1) if m else "", re.I):
            if re.search(rx, c, re.I) and not re.search(r"tile|grid|card|nav|menu|crumb|toc|social|badge|footer|tab", c, re.I):
                out[tag] = c
                break
    return out


def plain_template(site, t, domain):
    home = site["home"] if site.get("home") else "https://%s/" % domain
    g = lambda p: (re.search(p, t, re.I | re.S) or [None, ""])[1]
    col = g(r'<meta[^>]+name=["\']theme-color["\'][^>]+content=["\']([^"\']+)')
    dark = "dark" in g(r'<meta[^>]+name=["\']color-scheme["\'][^>]+content=["\']([^"\']+)').split()[:1]
    return """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="%s">
<!--yummyseo:head-->
<style>:root{--bg:%s;--ink:%s;--link:%s}body{margin:0;background:var(--bg);color:var(--ink);font:1.0625rem/1.6 system-ui,sans-serif}a{color:var(--link)}header,main,footer{max-width:44rem;margin:auto;padding:1.25rem}h1{font-size:clamp(2rem,6vw,2.75rem);line-height:1.1;letter-spacing:-.02em}h2{margin-top:2em;line-height:1.2}header a{font-weight:600;text-decoration:none;color:inherit}footer{opacity:.75;font-size:.9em}</style></head>
<body><header><a href="%s">%s</a></header><main>
<!--yummyseo:main-->
</main><footer><a href="%s">%s</a></footer></body></html>
""" % ("dark" if dark else "light", col if col and dark else ("#111214" if dark else "#ffffff"), "#f5f5f7" if dark else "#1d1d1f", "#6cb4ff" if dark else "#0066cc",
       html.escape(home), html.escape(site["name"]), html.escape(home), html.escape(site["name"]))


def no_domain(a):
    """No domain at all: a free address on GitHub Pages."""
    name = a.no_domain
    me = connection.gh_user() or "YOUR-GITHUB-NAME"
    repo = slugify(name) + "-blog"
    site = {"domain": me.lower() + ".github.io", "name": name, "style": "clean", "dns": "", "builder": None, "route": "github", "no_domain": True, "repo_name": repo,
            "url": "https://%s.github.io/%s" % (me.lower(), repo), "classes": {}, "look_from": "a plain page: adjust template.html to match the brand"}
    site["home"] = "/" + repo + "/"
    save(a, site, plain_template(site, "", site["domain"]))
    print("%s\n  Route: a free address on GitHub Pages, because there is no domain.\n  Blog:  %s" % (name, site["url"]))
    tell(site)


def save(a, site, tpl):
    os.makedirs(os.path.join(a.work, "posts"), exist_ok=True)
    open(os.path.join(a.work, ".gitignore"), "w").write("*\n")
    open(os.path.join(a.work, "template.html"), "w", encoding="utf-8").write(tpl)
    json.dump(site, open(os.path.join(a.work, "site.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)


def tell(site):
    mark = {"done": "done", "todo": "YOU ", "later": "YOU, after Publish", "auto": "automatic"}
    print("  Steps:")
    for s in connection.steps(site, False):
        print("    [%s] %s%s" % ("automatic, later" if s["state"] == "later" and not s.get("values") else mark[s["state"]].strip(), s["title"], (": " + s["command"]) if s.get("command") and s["state"] == "todo" else ""))
        if s.get("values"):
            print("        " + ", ".join("%s = %s" % tuple(v) for v in s["values"]))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("domain", nargs="?"); ap.add_argument("--repo"); ap.add_argument("--folder", default="blog")
    ap.add_argument("--template"); ap.add_argument("--work", default="yummyseo"); ap.add_argument("--sub", default="blog", help="blog.example.com is the default name"); ap.add_argument("--no-domain", metavar="NAME", help="no domain yet: use a free GitHub Pages address")
    ap.add_argument("--host", choices=["cloudflare", "github"], help="where the blog goes when the code and the domain are not connected"); a = ap.parse_args()
    if a.no_domain:
        return no_domain(a)
    if not a.domain:
        ap.error("give a domain, or --no-domain NAME")
    domain = host(a.domain if "//" in a.domain else "https://" + a.domain)
    s, home, page = fetch("https://%s/" % domain)
    ns = dns(domain, "NS")
    if s != 200 and not ns:
        sys.exit("%s is not a registered domain that answers. Use --no-domain NAME for a free address." % domain)
    page = page if s == 200 else ""
    name = re.search(r'property=["\']og:site_name["\'][^>]*content=["\']([^"\']+)', page) or re.search(r"<title>([^<|–—-]+)", page)
    img = re.search(r'property=["\']og:image["\'][^>]*content=["\']([^"\']+)', page)
    site = {"domain": domain, "name": html.unescape(name.group(1)).strip() if name else domain, "style": "clean"}
    if img:
        site["image"] = urllib.parse.urljoin(home, html.unescape(img.group(1)))
    site["dns"] = next((n for n, p in DNS if any(p in x for x in ns)), ns[0] if ns else "your domain company")
    site["builder"] = next((n for n, p in BUILDERS if re.search(p, page, re.I)), None)
    tracked, repo, info, link = [], a.repo and os.path.abspath(os.path.expanduser(a.repo)), None, None
    if repo:
        top = sh("git", "rev-parse", "--show-toplevel", cwd=repo)
        if top:
            info, tracked = look_repo(top)
            link = connection.verify({**site, **info})
        else:
            link = {"verdict": "not-on-github", "why": "That folder is not in git yet, so there is nothing to push."}
        site["link"] = link
    on_main = bool(link and link["verdict"] == "connected" and not a.host)
    if on_main:
        site.update(info, route="repo", host=link["host"], proof=link["why"], url="https://%s/%s" % (domain, a.folder), folder="/".join(x for x in (info["static_dir"], a.folder) if x))
    else:
        site.update(route=a.host or ("cloudflare" if site["dns"] == "Cloudflare" else "github"), url="https://%s.%s" % (slugify(a.sub), domain))
        me = connection.gh_user()
        sub = slugify(a.sub) + "." + domain
        got = dns(sub, "CNAME") or dns(sub, "A")
        if got and not (me and got[0] == me.lower() + ".github.io"):
            site["blog_taken"] = True
    # the look: an existing page with its middle taken out
    cands = [a.template] if a.template else []
    root = os.path.join(info["repo"], info["static_dir"]) if info else repo
    if info and not a.template:
        sd = info["static_dir"]
        cands += sorted([os.path.join(info["repo"], f) for f in tracked if f.endswith(".html") and (not sd or f.startswith(sd + "/")) and f.count("/") <= sd.count("/") + (1 if sd else 0)],
                        key=lambda f: (os.path.basename(f) == "index.html", f))[:60]
    elif repo and not a.template:
        cands += sorted(os.path.join(repo, f) for f in os.listdir(repo) if f.endswith(".html"))[:60]
    if link and link["verdict"] == "different":
        cands = [a.template] if a.template else []  # that code is not their site, so do not copy its look
    best = None
    for c in cands:
        if re.match(r"https?://", c):
            _, u, t = fetch(c)
        elif os.path.exists(c):
            t = open(c, encoding="utf-8", errors="ignore").read()
            u = "https://%s/%s" % (domain, os.path.relpath(c, root)) if root else "https://%s/" % domain
        else:
            continue
        tpl = make_template(t, u, domain, not on_main, on_main and site["style"] == "clean")
        if tpl:
            # the best model is a text page with a full header and footer and little else, not the home page
            top_ = tpl.split("<!--yummyseo:main-->")[0]
            score = (len(re.findall(r"<a\b", tpl)) + 6 * len(learn_classes(t)) + 3 * len(re.findall(r"<a\b", top_)) - 4 * len(re.findall(r'href="#', top_)) - len(tpl) / 4000
                     - (100 if re.sub(r"index\.html$", "", urllib.parse.urlsplit(u).path) == "/" else 0))
            if best is None or score > best[0]:
                best = (score, tpl, u, learn_classes(t))
    if not best and page:
        tpl = make_template(page, home, domain, not on_main)
        best = (0, tpl, home, learn_classes(page)) if tpl else None
    site["classes"] = best[3] if best else {}
    site["look_from"] = best[2] if best else "a plain page: adjust template.html to match"
    save(a, site, best[1] if best else plain_template(site, page, domain))
    print("%s (%s)" % (site["name"], domain))
    if link:
        print("  Check: " + link["why"])
    if on_main:
        print("  Route: your code. A push to %s of %s goes live on %s." % (site["branch"], connection.full_name(site["origin"]), site["host"]))
        print("  Blog:  %s  (files in %s, %s)" % (site["url"], site["folder"], site["framework"]))
    else:
        print("  Route: %s. Your main site is not touched." % ("Cloudflare, because your domain is already there" if site["route"] == "cloudflare" else "GitHub Pages"))
        print("  Blog:  %s" % site["url"])
    print("  Look:  " + site["look_from"])
    tell(site)
    for k, msg in (("existing_blog", "You already have a blog in %s. Copy its format instead: see SKILL.md."), ("blog_taken", "That address is already used. Pick another with --sub (or --folder), or clear the old DNS record."), ("robots_written_by", "%s writes robots.txt, so the sitemap line must be added there.")):
        if site.get(k):
            v = site[k]["folder"] if isinstance(site[k], dict) else site[k]
            print("  Note:  " + (msg % v if "%s" in msg else msg))


if __name__ == "__main__":
    main()
