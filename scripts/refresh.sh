#!/usr/bin/env bash
# Weekly refresh, run by a scheduled job (Hark) every Monday morning KST, or by hand.
#   GENRANK_API_KEY=grk_... scripts/refresh.sh            # fetch, join, build, test (no push)
#   GENRANK_API_KEY=grk_... scripts/refresh.sh --push     # ...and commit + push (Pages redeploys on push)
# 1) GenRank.com: reads /runs first and fetches only when a newer week has completed.
# 2) Safety join: CPSC recalls API (live, no key) + KATS recall files in data/safety/sources/.
# 3) Prerender pages, share cards, sitemap; run tests.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/fetch-data.mjs
node scripts/fetch-safety.mjs
node scripts/build.mjs
python3 scripts/make-assets.py
node scripts/test-calc.mjs
if [[ "${1:-}" == "--push" ]]; then
  git add -A data c b og index.html list sitemap.xml robots.txt assets/fonts
  git commit -m "data: weekly refresh (GenRank.com week $(node -e "console.log(require('./data/manifest.json').categories[0].week_start)"), recalls checked $(date +%F))" || echo "no change"
  git push origin main
fi
