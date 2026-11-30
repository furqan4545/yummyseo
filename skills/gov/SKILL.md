---
name: gov
description: Earn real .gov links for free. Finds government "helpful links" pages in the user's field, finds their dead links, writes the replacement page and the email to the webmaster, and walks through SAM.gov, the SBA directory and state supplier portals. Use when the user types /gov or asks about .gov backlinks, government links, SAM.gov or supplier registration.
argument-hint: [industry] [city or state] | sam | state
allowed-tools: Bash, Read, Write, WebSearch, WebFetch
---

# gov

Nobody can guarantee a .gov link. A person at a government office has to say yes. Say this once at the start.

## 1. Dead links (works for anyone, anywhere)
1. WebSearch with different words: `site:.gov "helpful links" TOPIC`, `"related links"`, `"useful links"`, `"resources"`, plus the city, county and state. Collect 15 to 30 pages that link out to non-government sites. County and city pages work best.
2. `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/deadlinks.py URL URL ... -o undercut/dead.json`. A link counts as dead only after two checks. A page that says BLOCKED: the user opens it in their own browser and saves it, then `--html file --base URL`. Never try to get around a block.
3. Keep a dead link only when `government` is false, the topic is the user's, and the user can honestly make a better page. Open the `was` link to see what used to be there.
4. Write the replacement page: same job as the old page, newer, useful, no sales pitch. Not a copy of the archived text.
5. Write the email to the office that runs the page (contact is usually in the footer). Plain and short: the page, the exact dead links (all of them, not only yours), one line offering the replacement. The user sends it.
6. If few pages qualify, say so. Never pad the list.

## 2. SAM.gov and the SBA directory (US-registered or NCAGE-coded businesses)
Only for a real business that could sell to the government. Registering is a legal statement, not an SEO form. **Tell the user before they start:**
- It is free. Anyone charging is a middleman.
- The public SBA profile shows a contact name, email, phone and address. Use a business address and inbox.
- It can take up to 10 business days to go active, and it must be renewed every year.

The user does: login.gov account, terms, tax ID, every certification, the final submit. Claude never does these, even if asked.
Claude helps with: the plain-words profile (what they do, for whom, where), NAICS code suggestions, matching name, address and website everywhere, checking each screen's question.
Path: sam.gov > Entity Registration > full registration for contracts ("All Awards"), not "Unique Entity ID only". Put the website in. Then finish the profile on SBA Small Business Search.
Check it after it is active: search.certifications.sba.gov, find the business, confirm the website shows and clicks. Then link to that profile from the user's own site so Google can find it.

## 3. State supplier portals
Read `${CLAUDE_PLUGIN_ROOT}/references/state-portals.md`. Before promising a link, check two things: is the portal on .gov, and does a public supplier page with a clickable website exist. If not, it is a sales channel, not a backlink. Say which.

Finish with one table: page | dead link | replacement | email ready | status.
