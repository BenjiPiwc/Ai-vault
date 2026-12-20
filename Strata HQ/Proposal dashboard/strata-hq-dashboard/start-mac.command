#!/bin/bash
# Double-click to start the Strata HQ dashboard demo.
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Node.js is not installed. Get it from https://nodejs.org (LTS), then double-click this again."; read -r; exit 1; fi
if [ ! -f .env ]; then cp .env.example .env; echo "Created .env. Open it, paste your Anthropic API key, save, then double-click this again."; open -e .env; read -r; exit 1; fi
[ -d node_modules ] || npm install --no-audit --no-fund
(sleep 2; open "http://localhost:3456") &
npm start
