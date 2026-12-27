#!/usr/bin/env bash
# Weekly refresh. Run by a scheduled job (Hark) every Monday 06:00 KST with --push, or by hand.
#   GENRANK_API_KEY=grk_... scripts/refresh.sh            # fetch, join, build, test (no push)
#   GENRANK_API_KEY=grk_... scripts/refresh.sh --push     # ...and commit + push (Pages redeploys on push)
# 1) GenRank.com API (src/genrank-api.mjs via scripts/fetch-data.mjs; raw answers in data/raw/): reads /runs first and fetches only when a newer week has completed (~50 calls when it does).
# 2) Safety join: CPSC recalls API (live, no key) + KATS recall files in data/safety/sources/.
# 3) Log the refresh in data/refresh-log.json (shown on the page as 마지막 갱신 / 다음 갱신).
# 4) Prerender pages, share cards, sitemap; run tests.
# The GitHub Actions schedule (Mondays 07:00 KST) repeats step 1 when the repo has a GENRANK_API_KEY secret, and steps 2-4 always.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/fetch-data.mjs
node scripts/fetch-safety.mjs
node scripts/log-refresh.mjs --by="${REFRESH_BY:-hark-scheduled}"
node scripts/build.mjs
python3 scripts/make-assets.py || echo "share cards / heading font subset not rebuilt (needs Pillow, fontTools, brotli and the OFL fonts in ~/.fonts); keeping the committed ones"
node scripts/test-calc.mjs
if [[ "${1:-}" == "--push" ]]; then
  git add -A data c b og index.html list sitemap.xml robots.txt assets/fonts
  git commit -m "data: weekly refresh (GenRank.com week $(node -p "require('./data/manifest.json').categories[0].week_start"), recalls checked $(date +%F))" || echo "no change"
  git pull --rebase origin main
  git push origin main
fi
