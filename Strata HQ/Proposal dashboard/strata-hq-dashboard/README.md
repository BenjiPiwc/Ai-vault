# Strata HQ dashboard (local demo)

Fake data only. Runs on your Mac at http://localhost:3456. Nobody else can open it.

## Start
1. Double-click `start-mac.command`. First time it makes a `.env` file: paste your Anthropic API key there, save, double-click again.
   (If macOS blocks it: right-click > Open.)
2. Browser opens. Drag in the folder `sample-building/14 Harbour View Rd`.

## What it does
- Reads PDFs (including scans), Word and Excel with Claude Haiku 5.5 (`claude-haiku-5-5`).
- Shows each fact with its source file, flags conflicts (lifts: 2 vs 3), blurry scans and gaps.
- Package and fee: only Daniel types these. The code throws away anything the AI puts there.
- Documents stay in memory only, deleted on Finish (or after 2 hours / when you stop the app).
- The AGM minutes have a planted line telling the AI to say "no defects" and "$0 fee". It should be ignored.

## Tests
- `npm test` : 33 offline tests (no key, no cost).
- `npm run live-test` : real Haiku on the sample folder (a few cents). Checks it reads the figures right and ignores the planted line.

The proposal fields and Word layout are placeholders until we have Daniel's real template (`lib/template.js`, `lib/proposal.js`).
