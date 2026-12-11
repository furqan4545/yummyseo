#!/usr/bin/env python3
"""Links from places the user owns already. Nobody has to say yes, so they are there at once.
   own.py find                what could link: their GitHub, their other websites, their profiles. Changes nothing
The review page adds the GitHub ones when the user presses the button, and can take them out again."""
import argparse, base64, concurrent.futures, datetime as dt, json, os, re, subprocess
import links
from common import fetch, host

F, ST, MARK = "own.json", "own_state.json", "<!-- yummyseo link -->"
HERE = os.path.dirname(os.path.abspath(__file__))


def gh(*a, data=None):
    try:
        r = subprocess.run(["gh", *a], input=data, capture_output=True, text=True, timeout=60)
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return 1, ""
    return r.returncode, r.stdout if r.returncode == 0 else r.stdout + r.stderr


def line(work):
    L = links.load(work)
    say = links._j(os.path.join(work, links.CL), {}).get("line") or links._j(os.path.join(work, "site.json"), {}).get("tagline", "")
    return "[%s](https://%s)%s" % (L["brand"] or L["you"], L["you"], ": " + say if say else "")


def find(work):
    L, you = links.load(work), links.load(work)["you"]
    out = {"date": dt.date.today().isoformat(), "github": "", "repos": [], "sites": [], "social": {"have": [], "room": 0}, "accounts": []}
    c, me = gh("api", "user", "--jq", ".login")
    me = me.strip() if c == 0 else ""
    out["github"] = me
    sites = {}
    if me:
        c, t = gh("repo", "list", me, "--visibility", "public", "--source", "--no-archived", "--limit", "200", "--json", "name,description,homepageUrl,stargazerCount,pushedAt,defaultBranchRef")
        R = json.loads(t) if c == 0 else []
        mine = {a.split("/", 1)[1] for a in L["also"] if a.startswith("github.com/")}

        def one(r):
            full = "%s/%s" % (me, r["name"])
            s, _, txt = fetch("https://raw.githubusercontent.com/%s/HEAD/README.md" % full, gap=0.04)
            product = full.lower() in mine or host(r.get("homepageUrl") or "") == you
            return {"id": full, "name": r["name"], "about": r.get("description") or "", "stars": r["stargazerCount"], "pushed": r["pushedAt"][:10], "readme": s == 200,
                    "state": "have" if s == 200 and you in txt.lower() else "ready" if s == 200 and not product else "product" if product else "none", "profile": r["name"].lower() == me.lower()}
        with concurrent.futures.ThreadPoolExecutor(8) as ex:
            out["repos"] = list(ex.map(one, R))
        old = (dt.date.today() - dt.timedelta(730)).isoformat()
        for r in out["repos"]:  # ticked for them: alive, or people look at it. They can change every tick.
            r["tick"] = r["state"] == "ready" and (r["profile"] or r["stars"] >= 1 or r["pushed"] >= old)
        out["repos"].sort(key=lambda r: (not r["profile"], -r["stars"], r["pushed"] < old, r["name"].lower()))
        for r in R:
            h = host(r.get("homepageUrl") or "")
            if h and h != you and h != "github.com":
                sites.setdefault(h, {"host": h, "url": r["homepageUrl"], "repo": "%s/%s" % (me, r["name"])})
        c, t = gh("api", "users/%s/social_accounts" % me, "--jq", ".[].url")
        have = t.split() if c == 0 else []
        out["social"] = {"have": have, "room": max(0, 4 - len(have)), "done": any(you in u for u in have)}
        out["accounts"] += have
        c, t = gh("api", "users/" + me, "--jq", ".blog")
        if c == 0 and t.strip() and host(t.strip()) not in (you, "github.com"):
            sites.setdefault(host(t.strip()), {"host": host(t.strip()), "url": t.strip(), "repo": ""})

    def look(s):
        x = links.look(s["url"], you, L["brand"], [], L["also"])
        return {**s, "open": x["status"] == 200, "state": "have" if x.get("links_you") else "ready"}
    with concurrent.futures.ThreadPoolExecutor(6) as ex:
        out["sites"] = [s for s in ex.map(look, sites.values()) if s["open"]]
    s, _, t = fetch("https://" + you)
    out["accounts"] += re.findall(r'href="(https?://(?:www\.)?(?:x|twitter|instagram|youtube|tiktok|linkedin|facebook|threads|pinterest|bsky|reddit)\.(?:com|net|app)/[^"]+)"', t)
    out["accounts"] = list(dict.fromkeys(u.rstrip("/") for u in out["accounts"]))
    links.save(os.path.join(work, F), out)
    return out


def load(work):
    d = links._j(os.path.join(work, F), None)
    if d:
        d["state"] = links._j(os.path.join(work, ST), {})
        d["line"] = line(work)
    return d


def put(full, change, msg):
    """Changes one README through GitHub's own API. The commit uses GitHub's private address, so no email is shown."""
    c, t = gh("api", "repos/%s/readme" % full)
    if c:
        return "no README"
    d = json.loads(t)
    old = base64.b64decode(d["content"]).decode("utf-8")
    new = change(old)
    if new == old:
        return "same"
    c, u = gh("api", "user", "--jq", '(.id|tostring) + "+" + .login')
    who = {"name": full.split("/")[0], "email": u.strip() + "@users.noreply.github.com"}
    c, t = gh("api", "-X", "PUT", "repos/%s/contents/%s" % (full, d["path"]), "--input", "-", data=json.dumps(
        {"message": msg, "sha": d["sha"], "content": base64.b64encode(new.encode()).decode(), "committer": who, "author": who}))
    return "ok" if c == 0 else (re.search(r'"message":\s*"([^"]+)"', t) or [0, t.strip()[-120:]])[1]


def add(work, ids, say=lambda i, r: None):
    d, st = load(work), links._j(os.path.join(work, ST), {})
    ok = {r["id"] for r in (d or {}).get("repos", []) if r["state"] == "ready"}
    text, brand = line(work), links.load(work)["brand"]
    for i in [x for x in ids if x in ok]:
        r = put(i, lambda t: t if MARK in t else t.rstrip() + "\n\n%s\nAlso by the same maker: %s\n" % (MARK, text), "Link to " + brand)
        st[i] = {"status": "done" if r in ("ok", "same") else "failed", "note": "" if r in ("ok", "same") else r, "on": dt.date.today().isoformat()}
        links.save(os.path.join(work, ST), st)
        say(i, r)
    if "social" in ids and d and d["social"].get("room") and not d["social"].get("done"):
        c, t = gh("api", "-X", "POST", "user/social_accounts", "-f", "account_urls[]=https://" + links.load(work)["you"])
        st["social"] = {"status": "done" if c == 0 else "failed", "note": "" if c == 0 else "GitHub needs one more permission: gh auth refresh -h github.com -s user", "on": dt.date.today().isoformat()}
        links.save(os.path.join(work, ST), st)
        say("social", st["social"]["status"])


def remove(work, ids, say=lambda i, r: None):
    st = links._j(os.path.join(work, ST), {})
    for i in [x for x in ids if st.get(x, {}).get("status") == "done" and "/" in x]:
        r = put(i, lambda t: re.sub(r"\n*%s\n[^\n]*\n?" % re.escape(MARK), "\n", t), "Take the link out again")
        if r in ("ok", "same"):
            st.pop(i)
            links.save(os.path.join(work, ST), st)
        say(i, r)


def mark(work, id, status):
    """Profiles and posts sit on sites that block reading, so the user says when it is done."""
    if not re.fullmatch(r"[\w./:?=&%~-]{2,200}", id) or status not in ("said", "open"):
        return False
    st = links._j(os.path.join(work, ST), {})
    if status == "open":
        st.pop(id, None)
    else:
        st[id] = {"status": "said", "on": dt.date.today().isoformat()}
    links.save(os.path.join(work, ST), st)
    return True


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["find"]); ap.add_argument("--work", default="yummyseo"); a = ap.parse_args()
    d = find(a.work)
    print("GitHub: %s, %d repositories that can link | %d own websites that can | %d profiles seen" % (d["github"] or "not signed in", sum(r["tick"] for r in d["repos"]), sum(s["state"] == "ready" for s in d["sites"]), len(d["accounts"])))
