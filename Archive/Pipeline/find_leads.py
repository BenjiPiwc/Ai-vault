"""Step 1: find businesses with Google Places and add them to data/leads.csv.

Run:  python3 find_leads.py                (every suburb in config.json)
      python3 find_leads.py --limit 5      (first 5 suburbs only, good for a test)
      python3 find_leads.py --suburb Ryde  (one suburb)

Safe to re-run: businesses already in leads.csv are skipped, never duplicated.
"""
import argparse
import json
import re
import sys

from common import http_request, load_config, load_keys, polite_pause, read_leads, write_leads

SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
FIELDS = ",".join([
    "places.id", "places.displayName", "places.formattedAddress", "places.addressComponents",
    "places.websiteUri", "places.nationalPhoneNumber", "places.rating", "places.userRatingCount",
    "places.businessStatus", "places.types", "nextPageToken",
])


def matches_any(text, terms):
    text = text.lower()
    for term in terms:
        if re.search(r"(?<![a-z0-9])" + re.escape(term.lower()) + r"(?![a-z0-9])", text):
            return term
    return ""


def suburb_of(place):
    for comp in place.get("addressComponents", []):
        if "locality" in comp.get("types", []):
            return comp.get("longText", "")
    return ""


def classify(name, website, config):
    """Return (group, stage). Chains we can't sell to are marked skipped."""
    haystack = f"{name} {website}"
    chain = matches_any(haystack, config["skip_if_name_or_website_contains"])
    if chain:
        return f"chain:{chain}", "skipped_chain"
    banner = matches_any(haystack, config["banner_groups"])
    if banner:
        return f"banner:{banner}", "found"
    return "independent", "found"


def search(api_key, query, max_pages):
    """Yield place dicts for one text search, following up to max_pages pages."""
    token = None
    for _ in range(max_pages):
        body = {"textQuery": query, "regionCode": "AU", "pageSize": 20}
        if token:
            body["pageToken"] = token
        status, text = http_request(SEARCH_URL, data=body, method="POST", headers={
            "X-Goog-Api-Key": api_key, "X-Goog-FieldMask": FIELDS,
        })
        if status != 200:
            sys.exit(f"Google Places error {status} for '{query}':\n{text[:500]}")
        payload = json.loads(text)
        for place in payload.get("places", []):
            yield place
        token = payload.get("nextPageToken")
        if not token:
            break
        polite_pause(1.5)


def to_lead(place, term, config):
    name = place.get("displayName", {}).get("text", "")
    website = place.get("websiteUri", "")
    group, stage = classify(name, website, config)
    return {
        "place_id": place["id"],
        "name": name,
        "address": place.get("formattedAddress", ""),
        "suburb": suburb_of(place),
        "phone": place.get("nationalPhoneNumber", ""),
        "website": website,
        "rating": place.get("rating", ""),
        "review_count": place.get("userRatingCount", ""),
        "group": group,
        "search_term": term,
        "stage": stage if website else ("no_website" if stage == "found" else stage),
        "email": "",
        "note": "",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--limit", type=int, help="only search the first N suburbs")
    parser.add_argument("--suburb", help="search one suburb only")
    args = parser.parse_args()

    config = load_config()
    api_key = load_keys().get("GOOGLE_PLACES_API_KEY")
    if not api_key:
        sys.exit("Add GOOGLE_PLACES_API_KEY=... to keys.env first (see README).")

    suburbs = [args.suburb] if args.suburb else config["suburbs"][: args.limit or None]
    leads = read_leads()
    known = {lead["place_id"] for lead in leads}
    added = {"found": 0, "skipped_chain": 0, "no_website": 0}

    for s in config["searches"]:
        for suburb in suburbs:
            query = f"{s['term']} in {suburb} {config['area_suffix']}"
            count = 0
            for place in search(api_key, query, config["max_pages_per_search"]):
                if place["id"] in known:
                    continue
                if place.get("businessStatus", "OPERATIONAL") != "OPERATIONAL":
                    continue
                wanted = s.get("must_have_type")
                if wanted and not set(wanted) & set(place.get("types", [])):
                    continue
                lead = to_lead(place, s["term"], config)
                leads.append(lead)
                known.add(lead["place_id"])
                added[lead["stage"]] = added.get(lead["stage"], 0) + 1
                count += 1
            print(f"{query}: {count} new")
            write_leads(leads)  # save as we go so a crash loses nothing

    print(f"\nDone. New independents/banner stores: {added['found']}, "
          f"chains skipped: {added['skipped_chain']}, no website: {added['no_website']}. "
          f"Total in leads.csv: {len(leads)}")


if __name__ == "__main__":
    main()
