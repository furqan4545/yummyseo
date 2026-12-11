#!/usr/bin/env python3
"""What the user presses on the review page, for Claude to do.
   jobs.py wait         for Claude, in the background: ends when the user presses something, and prints it
   jobs.py done ID      for Claude: finished
A job is a fixed kind of work, never free text. No job publishes, pushes, posts or sends anything."""
import argparse, datetime as dt, json, os, re, sys, time
import links

F, HB = "jobs.json", ".claude-listens"
DO = {"write": "Write these %(n)d articles, one by one, with the publish skill, step 2 (rules.md first, something only this user has in each, no invented facts). Save each as soon as it is ready so the page shows it. Searches:\n%(list)s",
      "fixes": "Do the approved fixes, with the fix skill.",
      "links": "Find more pages that could link, with the links skill, and run own.py find again.",
      "sites": "The user wants their other websites to link to this one. For each, make the smallest change that adds one natural link (for example in the footer), show the diff, and wait for a yes in chat before any push:\n%(list)s",
      "topics": "Find about 40 more things this user's product really does, put them in yummyseo/ideas.txt, one search per line (conversions, how-to, and 'best', 'free', 'alternative' questions people ask an AI), then run topics.py.",
      "ai": "Ask the AI questions in research.json again with WebSearch, add up to 4 buying questions, and update research.json with what was really answered and which sites were used."}


def load(work):
    return links._j(os.path.join(work, F), [])


def add(work, kind, items=()):
    if kind not in DO:
        return False
    J = load(work)
    if any(j["kind"] == kind and j["status"] in ("new", "taken") for j in J):
        return False
    J.append({"id": "%d" % (time.time() * 1000), "kind": kind, "items": [re.sub(r"\s+", " ", str(x)).strip()[:120] for x in items][:40], "status": "new", "at": dt.datetime.now().isoformat(timespec="seconds")})
    links.save(os.path.join(work, F), J[-30:])
    return True


def set_status(work, id, status):
    J = load(work)
    for j in J:
        if j["id"] == id:
            j["status"] = status
    links.save(os.path.join(work, F), J)


def cancel(work, id):
    for j in load(work):
        if j["id"] == id and j["status"] == "new":
            set_status(work, id, "cancelled")
            return True
    return False


def listening(work):
    try:
        return time.time() - os.path.getmtime(os.path.join(work, HB)) < 6
    except OSError:
        return False


def wait(work, minutes=600):
    hb, end = os.path.join(work, HB), time.time() + minutes * 60
    while time.time() < end:
        open(hb, "w").close()
        new = [j for j in load(work) if j["status"] == "new"]
        if new:
            j = new[0]
            set_status(work, j["id"], "taken")
            try:
                os.remove(hb)
            except OSError:
                pass
            return j
        time.sleep(1.5)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["wait", "done", "list"]); ap.add_argument("id", nargs="?"); ap.add_argument("--work", default="yummyseo"); a = ap.parse_args()
    if a.cmd == "wait":
        j = wait(a.work)
        if not j:
            sys.exit("Nothing pressed. Run this again to keep listening.")
        print("The user pressed a button on their review page. Job %s:\n" % j["id"] + DO[j["kind"]] % {"n": len(j["items"]), "list": "\n".join("- " + x for x in j["items"])} +
              "\n\nNever publish, push, post or send because of a job. When finished: jobs.py done %s, then run jobs.py wait in the background again." % j["id"])
    elif a.cmd == "done":
        set_status(a.work, a.id, "done")
    else:
        for j in load(a.work):
            print(j["id"], j["status"], j["kind"], len(j["items"]))
