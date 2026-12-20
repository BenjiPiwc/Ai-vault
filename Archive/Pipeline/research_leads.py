"""Step 2: research each found business and write one Obsidian note per lead.

For every lead with stage "found" in data/leads.csv this script:
  1. reads the business's own website (home page plus contact/about/services pages)
  2. picks the email address the business publishes there (Spam Act: publicly listed only)
  3. pulls up to 5 Google reviews (reviewer names are NOT kept)
  4. saves everything to data/research/<place_id>.json
  5. writes Leads/<Business name>.md with status: needs_draft

Run:  python3 research_leads.py             (all found leads)
      python3 research_leads.py --limit 10  (first 10, good for a test)
"""
import argparse
import datetime
import json
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

from common import (NOTES_DIR, RESEARCH_DIR, http_request, is_blocked, load_keys,
                    polite_pause, read_do_not_contact, read_leads, slugify, write_leads)

DETAILS_URL = "https://places.googleapis.com/v1/places/{}"
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
JUNK_EMAIL_PARTS = (
    "example.", "sentry", "wixpress", "domain.com", "email.com", "yourname", "yourdomain",
    "godaddy", "squarespace", "wordpress", "@2x", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
    "noreply", "no-reply", "donotreply", "privacy@", "abuse@", "webmaster@",
)
PAGE_HINTS = ("contact", "about", "service", "book", "appointment", "our-team", "team")
SIGNALS = {
    "online booking": ("book online", "book now", "online booking", "book an appointment", "make a booking"),
    "booking platform": ("healthengine", "hotdoc", "cliniko", "halaxy", "medadvisor", "mymedadvisor", "setmore", "calendly"),
    "vaccinations": ("vaccination", "vaccine", "immunisation", "flu shot"),
    "compounding": ("compounding",),
    "webster packs / DAA": ("webster", "dose administration", "medication packing", "blister pack"),
    "sleep apnoea / CPAP": ("cpap", "sleep apnoea", "sleep apnea"),
    "NDSS / diabetes": ("ndss", "diabetes"),
    "click and collect / online shop": ("click & collect", "click and collect", "add to cart", "shop online"),
    "script upload / e-scripts": ("upload your script", "escript", "e-script", "electronic prescription", "upload script"),
    "home delivery": ("home delivery", "free delivery", "we deliver"),
    "live chat": ("livechat", "tawk.to", "intercom", "messenger chat"),
    "Facebook": ("facebook.com/",),
    "Instagram": ("instagram.com/",),
}
PLATFORMS = {"wix": "wix.com", "squarespace": "squarespace", "wordpress": "wp-content", "shopify": "cdn.shopify"}


class PageParser(HTMLParser):
    """Pulls visible text, links, mailto addresses and Cloudflare-hidden emails from a page."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text, self.links, self.emails = [], [], []
        self.title = ""
        self._skip = 0
        self._in_title = False
        self._link_href = None
        self._link_text = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "noscript", "svg"):
            self._skip += 1
        if tag == "title":
            self._in_title = True
        if a.get("data-cfemail"):
            self.emails.append(decode_cfemail(a["data-cfemail"]))
        if tag == "a" and a.get("href"):
            href = a["href"].strip()
            if href.lower().startswith("mailto:"):
                self.emails.append(href[7:].split("?")[0])
            if "/cdn-cgi/l/email-protection#" in href:
                self.emails.append(decode_cfemail(href.split("#", 1)[1]))
            self._link_href, self._link_text = href, []

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "svg") and self._skip:
            self._skip -= 1
        if tag == "title":
            self._in_title = False
        if tag == "a" and self._link_href is not None:
            self.links.append((self._link_href, " ".join(self._link_text).strip()))
            self._link_href = None

    def handle_data(self, data):
        if self._in_title:
            self.title += data.strip()
        if self._skip:
            return
        chunk = data.strip()
        if chunk:
            self.text.append(chunk)
            if self._link_href is not None:
                self._link_text.append(chunk)


def decode_cfemail(encoded):
    try:
        key = int(encoded[:2], 16)
        return "".join(chr(int(encoded[i:i + 2], 16) ^ key) for i in range(2, len(encoded), 2))
    except ValueError:
        return ""


def clean_email(email):
    email = email.strip().strip(".,;:()[]<>\"'").lower()
    email = email.replace("%20", "")
    if not EMAIL_RE.fullmatch(email):
        return ""
    if any(part in email for part in JUNK_EMAIL_PARTS):
        return ""
    return email


def root_domain(host):
    host = host.lower().split(":")[0]
    if host.startswith("www."):
        host = host[4:]
    return host


def pick_email(emails, website):
    """Prefer an address on the business's own domain, then any other published address."""
    site = root_domain(urlparse(website).netloc)
    unique = []
    for e in emails:
        e = clean_email(e)
        if e and e not in unique:
            unique.append(e)
    own = [e for e in unique if site and (e.split("@")[1] == site or site.endswith("." + e.split("@")[1]) or e.split("@")[1].endswith(site))]
    ranked = own + [e for e in unique if e not in own]
    return (ranked[0] if ranked else ""), unique


def fetch_page(url):
    status, html = http_request(url, timeout=15)
    if status != 200 or not html:
        return None
    p = PageParser()
    try:
        p.feed(html)
    except Exception:
        pass
    text = " ".join(p.text)
    p.emails += EMAIL_RE.findall(text)
    return {"url": url, "title": p.title, "text": re.sub(r"\s+", " ", text), "links": p.links,
            "emails": p.emails, "html_lower": html.lower()}


def research_website(website, max_pages):
    home = fetch_page(website)
    if not home:
        return None
    pages = [home]
    site = root_domain(urlparse(website).netloc)
    candidates = []
    for href, label in home["links"]:
        full = urljoin(website, href)
        parsed = urlparse(full)
        if parsed.scheme not in ("http", "https") or root_domain(parsed.netloc) != site:
            continue
        key = (parsed.path + " " + label).lower()
        if any(h in key for h in PAGE_HINTS):
            clean = full.split("#")[0]
            if clean not in candidates and clean.rstrip("/") != website.rstrip("/"):
                candidates.append(clean)
    # contact pages first, they are where emails live
    candidates.sort(key=lambda u: 0 if "contact" in u.lower() else 1)
    for url in candidates[: max_pages - 1]:
        polite_pause(1.0)
        page = fetch_page(url)
        if page:
            pages.append(page)

    all_emails = [e for p in pages for e in p["emails"]]
    email, all_found = pick_email(all_emails, website)
    blob = " ".join(p["html_lower"] for p in pages)
    signals = [name for name, needles in SIGNALS.items() if any(n in blob for n in needles)]
    platform = next((name for name, needle in PLATFORMS.items() if needle in blob), "unknown")
    return {
        "email": email,
        "all_emails": all_found,
        "signals": signals,
        "platform": platform,
        "pages": [{"url": p["url"], "title": p["title"], "excerpt": p["text"][:1500]} for p in pages],
    }


def fetch_reviews(api_key, place_id):
    status, text = http_request(DETAILS_URL.format(place_id), headers={
        "X-Goog-Api-Key": api_key, "X-Goog-FieldMask": "reviews",
    })
    if status != 200:
        return []
    reviews = []
    for r in json.loads(text).get("reviews", []):
        reviews.append({  # reviewer names deliberately not stored
            "rating": r.get("rating"),
            "when": r.get("relativePublishTimeDescription", ""),
            "text": (r.get("text") or r.get("originalText") or {}).get("text", "")[:600],
        })
    return reviews


def yaml_value(value):
    return json.dumps("" if value is None else str(value), ensure_ascii=False)


def write_note(lead, research):
    NOTES_DIR.mkdir(exist_ok=True)
    path = NOTES_DIR / f"{slugify(lead['name'])} ({slugify(lead['suburb'] or 'Sydney')}).md"
    if path.exists():
        return path  # never overwrite a note Ben may have edited
    today = datetime.date.today().isoformat()
    front = {
        "status": "needs_draft", "business": lead["name"], "email": lead["email"], "subject": "",
        "suburb": lead["suburb"], "phone": lead["phone"], "website": lead["website"],
        "group": lead["group"], "rating": lead["rating"], "review_count": lead["review_count"],
        "place_id": lead["place_id"], "found": today,
    }
    lines = ["---"] + [f"{k}: {yaml_value(v)}" for k, v in front.items()] + ["---", ""]
    lines += [f"# {lead['name']}", "", "## Email", "", "_Not drafted yet._", "",
              "## Hook", "", "_What the email's personalisation rests on, and the one automation to pitch._", "",
              "## Research", "",
              f"- Address: {lead['address']}",
              f"- Phone: {lead['phone'] or 'not listed'}",
              f"- Website: {lead['website']} (built on {research['platform']})",
              f"- Google rating: {lead['rating'] or 'n/a'} from {lead['review_count'] or 0} reviews",
              f"- Group: {lead['group']}",
              f"- Website mentions: {', '.join(research['signals']) or 'nothing notable'}",
              f"- Other emails on site: {', '.join(e for e in research['all_emails'] if e != lead['email']) or 'none'}",
              "", "### Google reviews (newest Google shows, names removed)", ""]
    if research["reviews"]:
        for r in research["reviews"]:
            lines.append(f"- {r['rating']}★ {r['when']}: {r['text'].replace(chr(10), ' ')}")
    else:
        lines.append("- none returned")
    lines += ["", "### Website excerpts", ""]
    for p in research["pages"]:
        lines += [f"**{p['title'] or p['url']}** ({p['url']})", "", "> " + p["excerpt"][:900], ""]
    path.write_text("\n".join(lines), encoding="utf-8")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--limit", type=int, help="only research the first N found leads")
    parser.add_argument("--retry", action="store_true", help="also retry leads that failed before (no_email, site_down)")
    args = parser.parse_args()

    from common import load_config
    config = load_config()
    api_key = load_keys().get("GOOGLE_PLACES_API_KEY")
    if not api_key:
        sys.exit("Add GOOGLE_PLACES_API_KEY=... to keys.env first (see README).")
    blocked = read_do_not_contact()
    RESEARCH_DIR.mkdir(parents=True, exist_ok=True)

    leads = read_leads()
    todo_stages = {"found", "no_email", "site_down"} if args.retry else {"found"}
    todo = [l for l in leads if l["stage"] in todo_stages][: args.limit or None]
    print(f"Researching {len(todo)} leads...\n")
    tally = {}
    for lead in todo:
        site = research_website(lead["website"], config["website_pages_to_check"])
        if site is None:
            lead["stage"], lead["note"] = "site_down", "website did not load"
        elif not site["email"]:
            lead["stage"], lead["note"] = "no_email", "no email published on website (try phone or in person)"
        elif is_blocked(site["email"], blocked):
            lead["stage"], lead["email"] = "do_not_contact", site["email"]
        else:
            lead["email"] = site["email"]
            site["reviews"] = fetch_reviews(api_key, lead["place_id"])
            site["lead"] = lead
            (RESEARCH_DIR / f"{lead['place_id']}.json").write_text(json.dumps(site, indent=2, ensure_ascii=False), encoding="utf-8")
            note = write_note(lead, site)
            lead["stage"], lead["note"] = "needs_draft", note.name
        tally[lead["stage"]] = tally.get(lead["stage"], 0) + 1
        print(f"{lead['stage']:>14}  {lead['name']} ({lead['suburb']})  {lead['email']}")
        write_leads(leads)
        polite_pause(1.0)

    print("\nDone: " + ", ".join(f"{v} {k}" for k, v in tally.items()))
    print("Next: open a Claude session and ask it to draft the leads in Pipeline/Leads (see DRAFTING.md).")


if __name__ == "__main__":
    main()
