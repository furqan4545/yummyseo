"""Turns what was measured into problem -> solution -> steps. The user approves; Claude does the approved ones (fix skill).
Every problem comes from a file in yummyseo/. No data, no problem."""
import json, os, re
import blog, geo, links, progress, research


def _j(p, d=None):
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return d


def load_state(work):
    return _j(os.path.join(work, "fixes_state.json"), {})


def save_state(work, st):
    p = os.path.join(work, "fixes_state.json")
    json.dump(st, open(p + ".tmp", "w", encoding="utf-8"), indent=1)
    os.replace(p + ".tmp", p)


def build(work, R=None):
    R, A, G = R or research.load(work), _j(os.path.join(work, "audit.json")), _j(os.path.join(work, "geo.json"))
    C, site, st = _j(os.path.join(work, "fixes-claude.json"), {}), _j(os.path.join(work, "site.json"), {}), blog.load_state(work)
    posts, _ = blog.load_posts(work)
    N, out, good = R["notes"], [], []
    name = site.get("name") or (R["you"] or {}).get("domain", "Your site")
    breadth = {k: len(v["questions"]) + len(v["also"]) for k, v in R["questions"].items()}
    c = {n: x for n, x in (A or {}).get("checks", [])}
    det = (A or {}).get("detail", {})

    def add(id, area, title, problem, viz, solution, steps, who, **k):
        out.append({"id": id, "area": area, "title": title, "problem": problem, "viz": viz, "solution": solution, "steps": [{"t": t, "who": w} for t, w in steps], "who": who, **k})

    n = lambda k, w, many=None: "%d %s" % (k, w if k == 1 else many or w + "s")
    # ---------- SEO ----------
    gap, have = R["gap"], sum(g["have"] for g in R["gap"])
    draft = [p for p in posts if blog.status_of(p, st) not in ("live", "skipped")]
    live = [p for p in posts if blog.status_of(p, st) == "live"]
    if draft:
        add("publish", "SEO", "%s ready, not live" % n(len(draft), "article"), "Google can't find a page that isn't online.", {"type": "meter", "label": "Searches you cover", "now": have, "then": have + len([g for g in gap if not g["have"] and g["phrase"] in {p.get("search", "").lower() for p in draft}]), "total": len(gap)} if gap else {"type": "count", "n": len(draft), "label": "waiting"},
            "One press puts them on your own site.", [("Read and approve them", "You"), ("Press Publish", "You"), ("Send them to your site and check they open", "Claude")], "You", go="articles", button="Open Articles")
    taken = {p.get("search", "").lower() for p in posts}
    todo = sorted([g for g in gap if not g["have"] and g["demand"] == "strong" and g["phrase"] not in taken], key=lambda g: -breadth.get(g["phrase"], 0))
    skip = {s.lower() for s in C.get("not_for_us", [])}
    todo = [g for g in todo if g["phrase"] not in skip]
    if todo:
        top = C.get("write_next") or [g["phrase"] for g in todo[:3]]
        add("write-next", "SEO", "%s without a page" % n(len(todo), "strong search", "strong searches"), "People search these. Your competitor has a page, you don't.", {"type": "bars", "unit": "ways people search it", "items": [[g["phrase"], breadth.get(g["phrase"], 0)] for g in todo[:8]], "hot": top},
            "Claude writes as many as you want.", [("Choose how many", "You"), ("Write them", "Claude"), ("Read and approve them", "You")], "Both", go="more", button="Write More")
    P = progress.load(work)
    if P and P["near"]:
        add("near", "SEO", "%s almost on page one" % n(len(P["near"]), "search is", "searches are"), "Google already shows you, between place 8 and 20. Most people stop before that.", {"type": "bars", "unit": "times shown", "items": [[q[0], q[2]] for q in P["near"][:8]], "hot": [q[0] for q in P["near"][:3]]},
            "Make the page you already have answer it better.", [("Find the page that shows up for “%s”" % q[0], "Claude") for q in P["near"][:3]] + [("Add what it is missing, then show you", "Claude"), ("Look at the change and say go", "You")], "Claude")
    L = c.get("Title too long for Google", [])
    if L:
        new = C.get("titles", {})
        ex = next((p for p in L if p in new), L[0])
        add("titles", "SEO", "%s cut off" % (n(len(L), "page title") + (" gets" if len(L) == 1 else " get")), "Google shows about 60 characters. Yours are longer.", {"type": "google", "url": (R["you"] or {}).get("domain", "") + ex, "before": det["long_titles"][ex], "after": new.get(ex, ""), "list": [[p, det["long_titles"][p], new.get(p, "")] for p in L]},
            "Shorter titles, the important words first.", [("Change %s" % n(len(L), "title"), "Claude"), ("Look at the change and say go", "You")], "Claude")
    L = c.get("Description too long", [])
    if L:
        add("descriptions", "SEO", "%s cut off" % (n(len(L), "description") + (" gets" if len(L) == 1 else " get")), "Google shows about 160 characters under the title.", {"type": "lengths", "limit": 160, "items": [[p, det["long_descriptions"][p]] for p in L]},
            "Trim each one to a full sentence that fits.", [("Rewrite %s" % n(len(L), "description"), "Claude"), ("Look at the change and say go", "You")], "Claude")
    for key, id, title, problem, solution, step in (
            ("Pages that do not open", "dead-pages", "%s don't open", "They are in your sitemap, but Google gets an error.", "Fix them or take them out of the sitemap.", "Fix the pages"),
            ("Links to a missing page", "dead-links", "%s go nowhere", "Visitors and Google hit a dead end.", "Point each link to the right page.", "Change the links"),
            ("Links that go through a redirect", "redirects", "%s take a detour", "Search Console reports these as “Page with redirect”.", "Link straight to the final address.", "Change the links"),
            ("Hidden from Google (noindex)", "noindex", "%s hidden from Google", "They carry a noindex tag, so they can't show up.", "Remove the tag where you want to be found.", "Remove the tag"),
            ("No description", "no-description", "%s have no description", "Google picks a random sentence instead.", "Write one sentence for each.", "Write them"),
            ("Same title twice", "same-title", "%s share a title", "Google can't tell them apart.", "Give each page its own title.", "Write new titles"),
            ("Not exactly one main heading", "headings", "%s with a heading problem", "A page needs one main heading.", "One main heading per page.", "Fix the headings"),
            ("Almost empty page", "thin", "%s almost empty", "There is too little text to show or to quote.", "Add a short, useful intro.", "Write the text"),
            ("Pictures without a text", "alt", "%s with silent pictures", "Screen readers and Google can't read them.", "Describe each picture.", "Write the texts"),
            ("No page links to it", "orphans", "%s no one links to", "Google finds pages through links.", "Link to them from a related page.", "Add the links")):
        L = c.get(key, [])
        if L:
            add(id, "SEO", title % n(len(L), "link" if "ink" in key and "page" not in key[:4] else "page"), problem, {"type": "list", "items": L[:8], "more": max(0, len(L) - 8), "values": {k: "%d words" % v for k, v in det.get("thin", {}).items()} if id == "thin" else {}}, solution, [(step, "Claude"), ("Look at the change and say go", "You")], "Claude")
    if site.get("route") == "repo" and (posts or C.get("blog")):
        steps = [("Add a Blog link to the menu or footer", "Claude")]
        if site.get("robots_written_by"):
            steps.append(("Add the sitemap line in %s" % site["robots_written_by"], "Claude"))
        add("blog-link", "SEO", "Nothing links to the blog", "Google’s robot has no way to walk there.", {"type": "path", "nodes": [site.get("domain", ""), "no link", "/blog"]}, "One link from your menu, and a line on the map Google reads.", steps + [("Look at the change and say go", "You")], "Claude")
    if not (R["exact"] and (R["gsc"] or P)):
        add("numbers", "SEO", "No exact numbers yet", "You see what people search, not how many.", {"type": "slots", "items": [["Keyword Planner", R["exact"], "searches a month"], ["Search Console", R["gsc"] or bool(P), "where you rank today"]]}, "Give Claude two free exports.",
            [("Google Ads, Keyword Planner: download the keyword ideas", "You"), ("Search Console, Performance: Export, Download zip", "You"), ("Drop both files on the Progress page", "You"), ("Put the real numbers in every chart", "Claude")], "You")
    # ---------- GEO ----------
    B = [x for x in links.build(work)["list"] if x["state"] == "ready"]
    if B:
        add("ask-links", "SEO", "%s you could ask for a link" % n(len(B), "page"), "Other sites linking to you is how Google and AI find you.", {"type": "list", "items": [x["site"] for x in B[:6]], "more": max(0, len(B) - 6), "values": {}}, "The messages are written. You send them.", [("Send the message for %s" % x["site"], "You") for x in B[:3]], "You", go="links", button="Open Backlinks")
    ai = N.get("ai", [])
    if ai:
        y = sum(bool(a.get("you")) for a in ai)
        cites = {}
        for a in ai:
            for s in {".".join(x.split(".")[-2:]) for x in a.get("sources", [])}:
                cites[s] = cites.get(s, 0) + 1
        if y < len(ai):
            lst = C.get("ai_listings", [])
            add("ai-named", "GEO", "AI names you in %d of %d answers" % (y, len(ai)), "It names what it finds. You are not there yet.", {"type": "dots", "have": y, "total": len(ai), "label": "answers that name " + name, "who": sorted(cites.items(), key=lambda x: -x[1])[:5]},
                "Be a page it can quote, and be on the pages it reads.", ([("Publish the %s" % n(len(draft), "article"), "You")] if draft else []) + [("Get listed on %s" % x["site"], "You") for x in lst] + [("Ask the same questions again in 30 days", "Claude")], "Both")
    if posts:
        no = [p for p in posts if blog.status_of(p, st) != "skipped" and not geo.quotable(blog.render_post(work, site, p, "2026-01-01"), p["title"])["sources"]]
        if no:
            add("sources", "GEO", "%s no source" % (n(len(no), "article") + (" names" if len(no) == 1 else " name")), "AI has nothing to check them against.", {"type": "checks", "items": [[p["title"], False] for p in no]}, "Add one or two links to a trusted page in each.",
                [("Add the sources", "Claude"), ("Read and approve the new text", "You")], "Claude", note="In one study, pages with sources, quotes and numbers were shown 30 to 40% more in its own test (arxiv.org/abs/2311.09735). This changes the text, so you approve the articles again.")
    if G:
        blocked = [b for b in G["bots"] if b["search"] and not b["allowed"]]
        ok = [b for b in G["bots"] if b["search"] and b["allowed"]]
        if blocked:
            add("ai-blocked", "GEO", "%s locked out" % n(len(blocked), "AI reader"), "A site that locks them out is left out of their answers.", {"type": "checks", "items": [[b["name"] + " – " + b["for"], b["allowed"]] for b in G["bots"] if b["search"]]}, "Open the door for them.", [("Change the door list (robots.txt)", "Claude"), ("Look at the change and say go", "You")], "Claude")
        else:
            good.append("All %d search and AI readers may come in" % len(ok))
        js = [p for p in G["pages"] if p["words"] < 25]
        if js:
            add("no-text", "GEO", "%s no text" % (n(len(js), "page") + (" shows" if len(js) == 1 else " show")), "The words only appear after JavaScript runs. Many AI crawlers never run it.", {"type": "list", "items": [p["url"] for p in js[:6]], "more": 0, "values": {}}, "Put the text in the page itself.", [("Make the pages readable without JavaScript", "Claude"), ("Look at the change and say go", "You")], "Claude")
        late = [p for p in G["pages"] if p["words"] >= 100 and not p["answer_first"] and not re.search(r"/(privacy|terms|legal|licen[sc]es?|imprint|cookies?|release-notes|changelog|about|contact)\b", p["url"], re.I)]
        if late:
            add("answer-late", "GEO", "%s too late" % (n(len(late), "page") + (" answers" if len(late) == 1 else " answer")), "AI quotes the part that answers first.", {"type": "list", "items": [p["url"].split("/", 3)[-1] and "/" + p["url"].split("/", 3)[-1] or "/" for p in late[:6]], "more": max(0, len(late) - 6), "values": {}}, "Answer in the first two sentences.", [("Rewrite the first paragraph", "Claude"), ("Look at the change and say go", "You")], "Claude")
        L = c.get("No structured data", [])
        if L:
            add("structured", "GEO", "%s no label for machines" % (n(len(L), "page") + (" has" if len(L) == 1 else " have")), "Google and AI have to guess what the page is.", {"type": "list", "items": L[:6], "more": max(0, len(L) - 6), "values": {}}, "A small hidden label says it. Nobody sees it on the page.", [("Add the label", "Claude"), ("Look at the change and say go", "You")], "Claude")
    for x in C.get("extra", []):
        out.append(x)
    if A:
        for key, text in (("Links to a missing page", "No broken links"), ("Links that go through a redirect", "No link takes a detour"), ("Pages that do not open", "Every page opens"), ("Hidden from Google (noindex)", "No page is hidden from Google"), ("Not exactly one main heading", "One main heading on every page"), ("No description", "Every page has a description"), ("Pictures without a text", "Every picture has a text"), ("Same title twice", "Every title is different")):
            if key in c and not c[key]:
                good.append(text)
        if A["site"]["missing_page"] == 404:
            good.append("A missing page says it is missing")
    if live:
        good.insert(0, "%s live" % n(len(live), "article"))
    s = load_state(work)
    ids = {f["id"] for f in out}
    for f in out:
        f["status"] = s.get(f["id"], {}).get("status", "waiting")
        f["proof"] = s.get(f["id"], {}).get("proof", "")
    for k, v in s.items():  # fixed and gone from the measurements: show it as done
        if k not in ids and v.get("status") in ("approved", "done"):
            out.append({"id": k, "area": v.get("area", "SEO"), "title": v.get("title", k), "problem": "", "viz": {"type": "none"}, "solution": "", "steps": [], "who": "", "status": "done", "proof": v.get("proof") or "The problem is no longer found"})
    return {"list": out, "good": good}


def mark(work, id, status, proof=""):
    f = next((x for x in build(work)["list"] if x["id"] == id), None)
    if not f or status not in ("waiting", "approved", "skipped", "done"):
        return False
    s = load_state(work)
    s[id] = {"status": status, "area": f["area"], "title": f["title"], **({"proof": proof} if proof else {})}
    save_state(work, s)
    return True


if __name__ == "__main__":  # for Claude: fixes.py list | fixes.py done ID "proof"
    import sys
    w = "yummyseo"
    if sys.argv[1:2] == ["done"] and len(sys.argv) > 3:
        print("ok" if mark(w, sys.argv[2], "done", sys.argv[3]) else "no such fix")
    else:
        for f in build(w)["list"]:
            print("[%s] %s %s: %s -> %s" % (f["status"], f["area"], f["id"], f["title"], f["solution"]))
