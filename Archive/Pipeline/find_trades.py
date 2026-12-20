"""Pull Sydney trades businesses (with up to 5 Google reviews each) from Google Places (New).
Writes data/trades_raw.json. The key is read from keys.env and never printed."""
import json, sys, time, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
key = ""
for line in (HERE / "keys.env").read_text().splitlines():
    if line.startswith("GOOGLE_PLACES_API_KEY="):
        key = line.split("=", 1)[1].strip().strip('"').strip("'")
if not key or "paste-your-key" in key:
    sys.exit("No key in keys.env")

TRADES = ["plumber", "electrician", "pest control", "locksmith", "air conditioning installer", "removalist", "roofer"]
AREAS = ["Inner West Sydney", "Western Sydney", "North Shore Sydney", "Sutherland Shire", "Hills District Sydney"]
FIELDS = ",".join("places." + f for f in [
    "id", "displayName", "formattedAddress", "nationalPhoneNumber", "websiteUri", "rating",
    "userRatingCount", "businessStatus", "primaryType", "reviews", "regularOpeningHours.weekdayDescriptions"])

out, seen = [], set()
for trade in TRADES:
    for area in AREAS:
        body = json.dumps({"textQuery": f"{trade} in {area}", "regionCode": "AU", "pageSize": 20}).encode()
        req = urllib.request.Request("https://places.googleapis.com/v1/places:searchText", data=body, method="POST",
            headers={"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                places = json.load(r).get("places", [])
        except urllib.error.HTTPError as e:
            sys.exit(f"Google error {e.code}: {e.read()[:400].decode(errors='ignore')}")
        n = 0
        for p in places:
            if p["id"] in seen:
                continue
            seen.add(p["id"]); p["_trade"] = trade; p["_area"] = area; out.append(p); n += 1
        print(f"{trade} / {area}: {n} new", flush=True)
        time.sleep(0.5)

(HERE / "data").mkdir(exist_ok=True)
(HERE / "data" / "trades_raw.json").write_text(json.dumps(out, indent=1))
print("total", len(out))
