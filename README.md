# 육아템 AI 말 바뀜 일지 — AI 6곳의 육아템 추천이 매주 어떻게 바뀌는지 적는 일기장

**지난주→이번 주(GenRank.com 2026-52 → 2026-53 주), AI 6곳은 육아템 질문 67개에 답하면서 브랜드를 733번 넣고 뺐습니다. 7주 내내 AI 4곳 이상이 계속 추천한 브랜드는 394개 중 24개(6%)뿐이었습니다.**

AI에게 "신생아 카시트 추천해 줘"라고 물으면 그럴듯한 답이 나옵니다. 그런데 그 답이 **다음 주에도 같을까요?** 이 서비스는 순위표가 아니라 **변화의 기록**을 보여 줍니다. 분야마다 한 주 한 장씩, "이번 주 Claude가 「원목 장난감 유명한 브랜드 추천해 줘」 답에서 숲소리를 빼고 그림스를 넣었어요" 같은 일기를 쓰고, 브랜드마다 7주 동안 추천한 AI 수를 막대로 그립니다. 사기 직전의 부모는 한 가지만 보면 됩니다.

- **오래 그대로 = 믿을 만한 신호** — 4주 넘게 AI 4곳 이상이 계속 추천 (예: 장난감 레고·피셔프라이스, 기저귀 하기스·팸퍼스)
- **매주 바뀜 = 한 번 더 확인** — 한 주 사이 추천한 AI 수가 3곳 넘게 오르내림 (예: 장난감 코니스 에듀테이블 2→2→5→5→1→5→4곳)

👉 https://chriskcm.github.io/ai-crosscheck-baby/

| 첫 화면 (이번 주 일기) | 분야별 주간 일기 | 브랜드 바텀시트 | 비교함 |
|---|---|---|---|
| <img src="docs/screenshots/mobile-1-home.png" width="190" alt="첫 화면: 이번 주 일기"> | <img src="docs/screenshots/mobile-2-diary.png" width="190" alt="장난감 분야 주별 일기"> | <img src="docs/screenshots/mobile-3-sheet.png" width="190" alt="브랜드 바텀시트"> | <img src="docs/screenshots/mobile-4-compare.png" width="190" alt="브랜드 2개 비교"> |

## 왜 새로운가
- **순위가 아니라 "말 바뀜"이 주인공입니다.** AI 추천 비교 서비스는 대개 이번 주 순위·언급 수·합의도를 보여 줍니다. 이 서비스는 같은 질문·같은 AI·같은 브랜드를 **이웃한 두 주에 비교**해 "넣음/뺌"을 세고, 그것을 날짜가 있는 일기로 씁니다. 첫 화면에 순위표·대시보드·점검 화면이 없습니다.
- **이 서비스가 아니면 알 수 없는 사실**: AI 답 하나는 매주 꽤 많이 바뀝니다(분야별 매주 평균 74~116번). 그래서 "AI가 추천했다"보다 "AI가 몇 주째 계속 추천했는가"가 더 쓸모 있는 신호라는 것을, 브랜드마다 근거(주별 AI 수·어느 AI가 언제 넣고 뺐는지·GenRank 원문 링크)와 함께 보여 줍니다.
- 가장 자주 말을 바꾼 AI도 셉니다(같은 질문·브랜드 칸 중 바뀐 비율). 2026-11-15~12-27 육아템 전체로는 Gemini가 가장 자주(비교한 칸 중 22%), 네이버 AI탭이 가장 덜(14%) 바꿨습니다(분야별 값은 각 분야 화면에).
- 리콜 자료는 **곁들임**입니다. 일기에 나온 브랜드에 2017년 이후 아이 용품 리콜 기록이 있으면 원문 링크를 작게 달 뿐, 리콜 점검이 주 화면이 아닙니다.

## 결과 → 바로 할 일
| 할 일 | 어디서 | 어떻게 동작 |
|---|---|---|
| **비교함에 담기** (2~3개 나란히) | 브랜드 기록의 `＋ 비교`, 바텀시트·브랜드 페이지의 `비교함에 담기`, 하단 바 | 이 기기(localStorage)에 저장. `/compare/`에서 주별 막대·그대로/매주 바뀜·이번 주 AI 수·리콜을 나란히, "어느 쪽이 덜 흔들렸는지" 한 줄 |
| **공유 링크** | 하단 바 `공유`, 일기마다 `이 날 일기 공유`, 비교함 `이 비교 링크 공유` | 고유 주소: 분야 `c/{key}/`, 그 주 일기 `c/{key}/#w-2026-12-27`, 브랜드 `b/{slug}/`, 비교 `compare/?b=toys.5999146a,toys.4dada018` (받은 사람도 같은 비교). 휴대폰은 공유 시트, 아니면 링크 복사 |
| **원문 확인** | 바텀시트·브랜드 페이지·일기 | GenRank.com AI 답변 원문(`/ko-kr/e/{slug}`, 질문 `/ko-kr/q/{slug}`, 그 주 에디션 `/ko-kr/w/{YYYY-WW}/c/{key}`), 리콜 원문(CPSC 공지·공공데이터포털) |
| **다음 주에 바뀌면 알려 받기** | 하단 바 `바뀌면 알림` → 알림 칸 | ① RSS/Atom 구독 `feed.xml`(전체)·`c/{key}/feed.xml`(분야) — 새 일기가 올라오면 RSS 앱이 알려 줌 ② `alert.ics` 매주 월 08:00 캘린더 알림(반복 일정, 열어서 확인) ③ 이 기기에서 다시 열면 "지난번 보신 주 뒤로 새 일기 n주치" 안내, 비교함은 "담을 때 AI n곳 → 지금 m곳". **서버가 없어 푸시 알림은 보내지 않는다고 화면에 그대로 적습니다.** |

## 데이터 흐름
```
GenRank.com API v2 (서버 쪽, 키는 환경 변수)                     정적 페이지 (GitHub Pages)
  GET /categories/{key}/questions  ─┐                            index.html       이번 주 일기 8장 + "그대로/매주 바뀜"
  GET /questions/{slug}/history  ×67├→ data/raw/*.json ─→ scripts/diary.mjs ─→ c/{key}/  분야 일기 6주치 + 브랜드별 7주 막대
  GET /categories/{key}/rankings…  ─┘  (응답 원본 그대로)   (넣음/뺌·안정성)    b/{slug}/  누가 언제 추천했나 (7주 × AI 6곳)
  국표원 리콜 파일 · CPSC API ─→ data/safety/ ─(곁들임)──────────────────────→ feed.xml, alert.ics, data/site.json
```
- **일지의 원재료**: [`GET /questions/{slug}/history`](https://www.genrank.com/api/v2/docs.md) — 질문 하나에 대해 **주마다, AI마다** 그 질문의 상위 10개 브랜드를 답에 말했는지(`points[].model_id / mentioned / rank`). 육아템 8개 분야의 질문 67개를 모두 받습니다(`weeks=26`, 받은 주는 2026-10-18부터).
- **비교 창**: 지금의 AI 6곳(ChatGPT·네이버 AI 브리핑·Claude·Gemini·구글 AI 개요·네이버 AI탭)이 모두 답한 연속된 주(2026-11-15~12-27, 7주). 은퇴한 서비스(Bing Copilot, Google AI Mode)는 셈에서 뺍니다. 2026-12-06 주에 GenRank.com 방법론이 4.3→7.0으로 바뀐 것은 그 주 일기에 표시합니다.
- **넣음/뺌**: 같은 질문·같은 AI에서 두 주 모두 추적된 브랜드가 지난주엔 안 나왔는데 이번 주 나오면 넣음, 반대면 뺌([`scripts/diary.mjs`](scripts/diary.mjs) `buildDiary`). 분야 단위 "AI n곳 추천" = 그 주 그 AI가 분야 질문 중 하나라도 그 브랜드를 말했는지.
- **안정성**([`stability`](scripts/diary.mjs)): 4주 넘게 AI 4곳 이상 → `n주째 그대로`(믿을 만한 신호) · 이번 주 0곳 → `이번 주 빠짐` · 최근 2주 안에 처음 등장 → `새 얼굴` · 한 주 사이 3곳 이상 출렁 → `매주 바뀜`(한 번 더 확인) · 3주 전보다 2곳 이상 늘거나 줆 → `요즘 늘어남/줄어듦`.
- **한계**(화면에도 적음): AI마다 한 질문에 한 주 한 번 답한 기록이라 우연히 바뀐 것도 섞입니다. 그래서 한 주 변화보다 여러 주 흐름을 먼저 보여 줍니다. AI가 말한 횟수이지 품질·판매량·안전성 순위가 아닙니다.

## GenRank.com API 사용 (화면의 모든 AI 숫자는 GenRank.com API 응답입니다)
- **요청 코드**: [`src/genrank-api.mjs`](src/genrank-api.mjs) — Base URL `https://www.genrank.com/api/v2`, 헤더 `Authorization: Bearer $GENRANK_API_KEY`(환경 변수에서만 읽음), `language=ko`, 키의 `X-RateLimit-Limit`에 맞춰 간격 조절, 429/503·네트워크 오류 재시도, ETag/304, 응답 원본을 [`data/raw/`](data/raw/)에 저장(요청 URL·HTTP 상태·ETag·남은 한도·`fetched_at` KST·본문). 실제 요청은 `await fetch(url, …)` (85행).
- **호출하는 곳**: [`scripts/fetch-data.mjs`](scripts/fetch-data.mjs) ← [`scripts/refresh.sh`](scripts/refresh.sh)(매주 월 06:00 KST 예약 작업) · [`.github/workflows/pages.yml`](.github/workflows/pages.yml) "GenRank.com API fetch" 단계(저장소 시크릿 `GENRANK_API_KEY`가 있을 때).
- **키**: 저장소·페이지·브라우저 어디에도 없습니다(`.env`는 gitignore, 테스트가 `grk_…` 문자열을 모든 파일에서 검사). 브라우저가 API를 직접 부르지 않는 이유: API 문서가 "Keep it on a server; never put it in a browser"라고 하고, API가 CORS 헤더를 보내지 않습니다. 그래서 서버 쪽에서 받아 정적 페이지로 미리 만듭니다. 페이지의 데이터 블록마다 **"GenRank.com API 응답 `GET …` · 받은 시각"** 도장과 원본 JSON 링크가 붙습니다.

| 엔드포인트 | 화면에서 쓰는 곳 | 클라이언트 메서드 | 원본 응답 |
|---|---|---|---|
| `GET /questions/{slug}/history?weeks=26` | **일기의 넣음/뺌, 브랜드별 주간 AI 수, 누가 언제 추천했나, 가장 자주 바꾼 AI** | `questionHistory()` | `data/raw/questions__{slug}__history.json` (67개) |
| `GET /categories/{key}/questions?limit=50` | 분야별 질문 목록(어떤 질문을 비교했는지), GenRank 질문 페이지 링크 | `questions()` | `data/raw/categories__{key}__questions.json` |
| `GET /categories/{key}/rankings?limit=10` | 측정 주, 이번 주 n위 표시, 일기 정렬 | `rankings()` | `…__rankings.json` |
| `GET /categories/{key}/history?weeks=8&top=10` | 주별 방법론 버전(바뀐 주 표시) | `history()` | `…__history.json` |
| `GET /categories/{key}/matrix?limit=10` | 지금의 AI 6곳 목록과 순서 | `matrix()` | `…__matrix.json` |
| `GET /categories/{key}`, `/citations` | 분야 이름·형제 분야, 인용 출처 | `category()`, `citations()` | `…json` |
| `GET /runs?weeks=2`, `GET /models` | 새 주 측정 완료 여부(갱신 판단), AI 서비스 | `runs()`, `models()` | `runs.json`, `models.json` |

`{key}` = `products-baby-nursery` · `-safety` · `-clothing` · `-care` · `-strollers` · `-feeding` · `-diapering` · `-toys`. 새 주가 나온 주에 약 140건(분야당 6건 + 질문당 1건). 이 키의 한도는 하루 1,000건·월 10,000건(`X-Quota-*` 헤더, 2026-12-29 확인).

응답 원본 예시 — `data/raw/questions__baby-toys-best-wooden-toys__history.json` (일부):
```json
{ "source": "GenRank.com API v2",
  "request": { "method": "GET", "url": "https://www.genrank.com/api/v2/questions/baby-toys-best-wooden-toys/history?language=ko&weeks=26" },
  "status": 200, "fetched_at": "2026-12-29 14:58 KST",
  "response": { "question": { "slug": "baby-toys-best-wooden-toys", "status": "active" },
    "entities": [ { "id": "…", "slug": "숲소리", "name": "숲소리" }, … ],
    "points": [ { "week_start": "2026-12-27", "entity_id": "…", "model_id": "anthropic/claude-haiku-5.5", "mentioned": true, "rank": 2 }, … ] } }
```

## GenRank.com 연결
데이터를 보여 주는 모든 블록에 GenRank.com 페이지 링크와 측정 주를 붙입니다: 일기마다 그 주 에디션(`/ko-kr/w/2026-53/c/{key}`), 넣고 뺀 질문(`/ko-kr/q/{slug}`), 브랜드(`/ko-kr/e/{slug}`), 분야(`/ko-kr/c/{key}`). `scripts/test-calc.mjs`가 126개 페이지의 `data-block` 전부가 GenRank.com 링크를 갖는지 검사합니다.

## 화면 상태 처리 (빈 결과·느린 응답·오류·오래된 자료)
상태 화면은 [`assets/states.js`](assets/states.js)의 함수가 그립니다. 브라우저는 매주 만든 `data/site.json`만 읽습니다(바텀시트·비교함·검색).

| 상태 | 언제 | 화면 | 코드 |
|---|---|---|---|
| 빈 결과 | 브랜드 찾기에 맞는 이름이 없을 때 / 비교함이 비었을 때 / 비교 창이 2주 미만일 때 | 무슨 뜻인지 + 비슷한 이름 + 분야 8개 + 소비자24 / 일기 보러 가기 | `renderEmptyState`, `app.js comparePage()`, `build.mjs` |
| 느린 응답 | `site.json`이 150ms 안에 안 올 때 | 스켈레톤 → 0.6초 "불러오는 중" → 4초 "연결이 느려요, 이번 주 일기를 먼저 보세요" | `renderLoadingState` |
| 오류 | 오프라인·10초 초과·HTTP 오류·깨진 JSON | 원인별 한 줄 + **다시 시도** + 일기 링크 | `renderErrorState`, `classifyError` |
| 오래된 자료 | 측정 주가 14일 넘게 지났을 때(방문자 시각 기준) | 화면 위 "자료 안내" 띠 + 갱신 기록 링크 | `renderStaleNotice` |
| API 빈 응답·오류 | 주간 수집 때 | 분야별로 지난 주 파일 유지 + `data/api-status.json` + 빌드 로그 `[data health]` | `fetch-data.mjs fetchCategorySafe()`, `fetchDiary()` |

| 빈 결과 | 오류 + 다시 시도 | 느린 응답 | 오래된 자료 |
|---|---|---|---|
| <img src="docs/screenshots/mobile-6-empty.png" width="180" alt="빈 결과"> | <img src="docs/screenshots/mobile-7-error.png" width="180" alt="오류"> | <img src="docs/screenshots/mobile-8-slow.png" width="180" alt="느린 응답"> | <img src="docs/screenshots/mobile-9-stale.png" width="180" alt="오래된 자료"> |

## 모바일 디자인
휴대폰(360–430px)을 먼저 정했습니다. **"부모의 줄 노트"**: 줄 쳐진 종이에 빨간 여백선, AI가 넣은 브랜드는 파란 펜, 뺀 브랜드는 빨간 색연필 취소선, 부모를 위한 판단("믿을 만한 신호 / 한 번 더 확인")은 손글씨, 주별 막대는 그 주 추천한 AI 수(초록 = 4곳 이상).
- **하단 고정 액션 바**: 비교함(n) · 공유 · 바뀌면 알림 (브랜드 페이지는 + 담기). safe-area 반영.
- **바텀시트**: 브랜드 이름을 누르면 그 자리에서 판단·7주 막대·이번 주 넣고 뺀 AI·리콜·다음 행동 4개. ESC·배경 누르기로 닫힘. 자바스크립트가 없으면 같은 링크가 브랜드 페이지로 열립니다.
- **가로 칩 탭**: 분야 8개, 칩 줄만 안에서 가로로 넘어가고 페이지는 가로 스크롤이 없습니다. 360·390·430px에서 홈·분야·브랜드·비교함 모두 `scrollWidth == 화면 폭`을 헤드리스 Chromium으로 확인([`scripts/mobile-screenshots.py`](scripts/mobile-screenshots.py)).
- **토큰**: 색·글자 크기·간격·터치 크기는 [`assets/style.css`](assets/style.css) 맨 위 `:root` 한 곳(`--paper/--page/--ink`, `--pen` 파랑, `--pencil` 빨강, `--green/--amber`, `--fs-xs…--fs-2xl` 12~27px, `--s1…--s7` 4px 단위, `--tap` 44px, `--barH` 하단 바).

| 브랜드 페이지 | 
|---|
| <img src="docs/screenshots/mobile-5-brand.png" width="240" alt="브랜드 페이지: 누가 언제 추천했나"> |

## 갱신 (매주)
| 언제 (KST) | 무엇이 | 하는 일 |
|---|---|---|
| 매주 월 06:00 | 예약 작업(Hark)이 `scripts/refresh.sh --push` | `/runs`로 새 주 완료 여부 확인 → 분야 데이터 + 질문 67개 history 다시 받기 → CPSC 재조회 → 일기·피드·공유 그림 재생성 → 테스트 → 커밋·push. 명령 하나가 짧은 환경에서는 `fetch-data.mjs --new-week` → `--only=분야1,분야2` 묶음 → `SKIP_FETCH=1 scripts/refresh.sh --push` |
| 매주 월 07:00 | GitHub Actions 예약 실행 | 시크릿 `GENRANK_API_KEY`가 있으면 GenRank.com 갱신 → CPSC → 재생성 → 테스트 → 커밋 → Pages 배포 |
| push할 때마다 | GitHub Actions | 테스트 후 Pages 배포 |

갱신 기록은 [`data/refresh-log.json`](data/refresh-log.json)에 쌓이고 바닥글에 마지막/다음 갱신으로 보입니다.

## 구조
```
src/genrank-api.mjs        GenRank.com API v2 클라이언트 (fetch, Bearer, 한도 맞춤, 재시도, ETag, data/raw/ 원본 저장)
scripts/fetch-data.mjs     API → data/ (먼저 /runs; 새 주면 분야 6건 + 질문별 history; --new-week, --only, --diary)
scripts/diary.mjs          AI 말 바뀜 계산: buildDiary(넣음/뺌·일기·가장 자주 바꾼 AI), stability(그대로/매주 바뀜…)
scripts/build.mjs          정적 페이지(홈·분야 일기·브랜드·비교함), feed.xml, c/{key}/feed.xml, alert.ics, site.json, sitemap, JSON-LD
scripts/fetch-safety.mjs   브랜드 사전 × 국표원 CSV × CPSC API → data/safety/safety.json (곁들임)
scripts/make-assets.py     og/*.png 공유 그림(실제 문구), 제목·손글씨 글꼴 서브셋
scripts/refresh.sh         위 단계를 순서대로 + 테스트 (+ --push)
scripts/test-calc.mjs      일지 계산·안정성·링크·피드·메타·API 원본·키 노출·화면 상태 테스트
assets/app.js              바텀시트, 비교함(+ ?b= 공유 주소), 공유, 알림 칸, 지난 방문 뒤 새 일기, 브랜드 찾기
assets/states.js           화면 상태: 빈 결과 · 느린 응답 · 오류 · 오래된 자료
assets/style.css           디자인 토큰(:root) + 모바일 우선 스타일
docs/screenshots/          휴대폰 390×844 스크린숏
```

## 검색 노출
모든 페이지를 정적 HTML로 미리 만들어 첫 HTML에 일기 문장·숫자·브랜드가 들어 있습니다. 페이지마다 고유한 title·description·canonical·og:image(실제 문구로 만든 1200×630 PNG), JSON-LD(홈 `WebSite`+`Dataset`, 분야 `ItemList`(주별 일기)+`BreadcrumbList`, 브랜드 `WebPage`+`BreadcrumbList`), `sitemap.xml`(126개 주소: 홈·분야 8·브랜드 117), Atom 피드, `robots.txt`.

## 실행
```bash
cp .env.example .env                 # GENRANK_API_KEY=grk_... (저장소에 올리지 않음)
export $(cat .env)
scripts/refresh.sh                   # 받기 → 일지 계산 → 리콜 곁들임 → 페이지 생성 → 테스트
python3 -m http.server 8000          # http://localhost:8000
node scripts/test-calc.mjs           # 테스트만
```
Node 22 이상, 외부 npm 패키지 없음. 공유 그림·글꼴 서브셋은 Python 3 + Pillow + fontTools(+brotli).

## 디자인·글꼴·라이선스
코드 MIT. 데이터는 GenRank.com 이용약관(출처 표기 "출처: GenRank.com", 지수 재배포 금지 — 점수는 쓰지 않고 질문별 언급 여부의 변화만 셉니다)을 따릅니다. 글꼴(모두 SIL OFL 1.1): 본문 Pretendard(jsDelivr CDN), 제목 Noto Sans KR 800 서브셋(`assets/fonts/OFL-NotoSansKR.txt`), 손글씨 Nanum Pen Script 서브셋(`assets/fonts/OFL-NanumPenScript.txt`), 공유 그림 Pretendard. 이 서비스는 GenRank.com·국가기술표준원·CPSC가 운영하거나 보증하지 않습니다.

## AI 사용 고지
[AI_USAGE.md](AI_USAGE.md) 참고.
