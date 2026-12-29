#!/usr/bin/env bash
# Weekly refresh. Run by a scheduled job (Hark) every Monday 06:00 KST with --push, or by hand.
#   GENRANK_API_KEY=grk_... scripts/refresh.sh            # fetch, join, build, test (no push)
#   GENRANK_API_KEY=grk_... scripts/refresh.sh --push     # ...and commit + push (Pages redeploys on push)
# 1) GenRank.com API (src/genrank-api.mjs via scripts/fetch-data.mjs; raw answers in data/raw/): reads /runs first and fetches only when a newer week has completed (~140 calls when it does: 6 per category + one GET /questions/{slug}/history per question for the diary).
# 2) Safety join: CPSC recalls API (live, no key) + KATS recall files in data/safety/sources/.
# 3) Log the refresh in data/refresh-log.json (shown on the page as 마지막 갱신 / 다음 갱신).
# 4) Prerender the diary pages (scripts/diary.mjs counts what each AI put in / took out), feeds, share cards, sitemap; run tests.
# The GitHub Actions schedule (Mondays 07:00 KST) repeats step 1 when the repo has a GENRANK_API_KEY secret, and steps 2-4 always.
# Short-lived shells (≈120 s per command): fetch in batches first, then run this with SKIP_FETCH=1:
#   node scripts/fetch-data.mjs --new-week                      # 1 call: NEW_WEEK … or NO_NEW_WEEK
#   node scripts/fetch-data.mjs --only=products-baby-nursery,products-baby-safety    # ~30 calls ≈ 70 s; repeat for
#   …clothing,care / …strollers,feeding / …diapering,toys / --only=models
#   SKIP_FETCH=1 scripts/refresh.sh --push
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${SKIP_FETCH:-}" != "1" ]]; then node scripts/fetch-data.mjs; fi
node scripts/fetch-safety.mjs
node scripts/log-refresh.mjs --by="${REFRESH_BY:-hark-scheduled}"
node scripts/build.mjs
python3 scripts/make-assets.py || echo "share cards / heading font subset not rebuilt (needs Pillow, fontTools, brotli and the OFL fonts in ~/.fonts); keeping the committed ones"
node scripts/test-calc.mjs
if [[ "${1:-}" == "--push" ]]; then
  git add -A data c b og index.html list compare feed.xml alert.ics sitemap.xml robots.txt assets/fonts
  git commit -m "data: weekly refresh (GenRank.com week $(node -p "require('./data/manifest.json').categories[0].week_start"), recalls checked $(date +%F))" || echo "no change"
  git pull --rebase origin main
  git push origin main
fi
