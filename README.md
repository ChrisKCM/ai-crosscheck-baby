# 육아템 AI 크로스체크 — AI가 모두 추천한 육아템, 리콜 이력까지 같이 보는 곳

**이번 주(GenRank.com 2026-53 주) AI 6곳이 모두 추천한 육아템 43개 중 11개는 2017년 이후 아이 관련 리콜 기록이 있는 브랜드였습니다.** 아기용품을 사기 직전의 부모가 사려는 브랜드나 품목 이름을 넣으면, AI 6곳(ChatGPT·네이버 AI 브리핑·네이버 AI탭·Claude·Gemini·구글 AI 개요) 중 몇 곳이 추천했는지와 공식 리콜 기록을 한 장의 점검표로 바로 보여 줍니다.

👉 https://chriskcm.github.io/ai-crosscheck-baby/

## GenRank.com API 사용 (화면의 모든 AI 추천 숫자는 GenRank.com API 응답입니다)

- **요청 코드**: [`src/genrank-api.mjs`](src/genrank-api.mjs) — Base URL `https://www.genrank.com/api/v2`, 헤더 `Authorization: Bearer $GENRANK_API_KEY`(환경 변수에서만 읽음), `language=ko`, 분당 10건 간격, 429/503·네트워크 오류 재시도, ETag/304. 실제 요청은 [`await fetch(url, …)` 85행](src/genrank-api.mjs#L85).
- **호출하는 곳**: [`scripts/fetch-data.mjs`](scripts/fetch-data.mjs) (매주 스냅샷) ← [`scripts/refresh.sh`](scripts/refresh.sh) (매주 월 06:00 KST 예약 작업) · [`.github/workflows/pages.yml`](.github/workflows/pages.yml) 의 **"GenRank.com API fetch"** 단계(저장소 시크릿 `GENRANK_API_KEY`가 있으면 실행, 없으면 건너뜀).
- **받은 응답 원본**: [`data/raw/`](data/raw/) — 엔드포인트마다 JSON 하나. 요청 URL, HTTP 상태(200 또는 변경 없음 304), ETag, 남은 하루 한도, `fetched_at`(KST), 응답 본문을 그대로 저장합니다. `data/categories/*.json`은 이 응답을 묶은 것이고, 둘이 같은지 `scripts/test-calc.mjs`가 검사합니다. 페이지의 각 데이터 블록에는 **"GenRank.com API 응답 `GET …` · 받은 시각"** 도장과 원본 JSON 링크가 붙어 있습니다.
- **키**: 저장소·페이지·브라우저 어디에도 없습니다(`.env`는 gitignore, 테스트가 `grk_…` 문자열을 전체 파일에서 검사). 브라우저가 API를 직접 부르지 않는 이유: API 문서가 "Keep it on a server; never put it in a browser"라고 하고, API가 `Access-Control-Allow-Origin` 헤더를 보내지 않아(2026-12-27 확인) github.io 페이지에서는 읽을 수 없습니다. 그래서 서버 쪽에서 받아 정적 페이지로 미리 만듭니다.

| 엔드포인트 | 화면에서 쓰는 곳 | 클라이언트 메서드 | 호출 위치 | 원본 응답 |
|---|---|---|---|---|
| `GET /runs?weeks=2` | 새 주 측정이 끝났는지(갱신 판단), 바닥글 측정 주 | [`runs()` L115](src/genrank-api.mjs#L115) | [fetch-data.mjs L63](scripts/fetch-data.mjs#L63) | [`data/raw/runs.json`](data/raw/runs.json) |
| `GET /models` | AI 서비스 6곳 이름·칸 순서 | [`models()` L116](src/genrank-api.mjs#L116) | [L87](scripts/fetch-data.mjs#L87) | [`data/raw/models.json`](data/raw/models.json) |
| `GET /categories/{key}` | 카테고리 이름·브랜드 수·형제 카테고리 | [`category()` L117](src/genrank-api.mjs#L117) | [L20](scripts/fetch-data.mjs#L20), [L74](scripts/fetch-data.mjs#L74) | `data/raw/categories__{key}.json` |
| `GET /categories/{key}/rankings?limit=10` | 상위 10개 순위·지난주 순위, 점검 결과 카드의 n위 | [`rankings()` L118](src/genrank-api.mjs#L118) | [L21](scripts/fetch-data.mjs#L21) | `data/raw/categories__{key}__rankings.json` |
| `GET /categories/{key}/matrix?limit=10` | **AI n/6곳**, AI 서비스별 언급 비율 칸 | [`matrix()` L119](src/genrank-api.mjs#L119) | [L22](scripts/fetch-data.mjs#L22) | `data/raw/categories__{key}__matrix.json` |
| `GET /categories/{key}/history?weeks=8&top=10` | 4주·8주 순위 추이 | [`history()` L120](src/genrank-api.mjs#L120) | [L23](scripts/fetch-data.mjs#L23) | `data/raw/categories__{key}__history.json` |
| `GET /categories/{key}/citations?limit=8&urls=1` | AI 답의 인용 출처(공공기관·쇼핑몰 비율) | [`citations()` L121](src/genrank-api.mjs#L121) | [L24](scripts/fetch-data.mjs#L24) | `data/raw/categories__{key}__citations.json` |
| `GET /categories/{key}/questions?limit=50` | "AI에게 이렇게 물었어요" 질문 목록 | [`questions()` L122](src/genrank-api.mjs#L122) | [L25](scripts/fetch-data.mjs#L25) | `data/raw/categories__{key}__questions.json` |

`{key}` = `products-baby-nursery` · `-safety` · `-clothing` · `-care` · `-strollers` · `-feeding` · `-diapering` · `-toys` (8개 카테고리 × 6 + 2 = 50건/주).

응답 원본 예시 — [`data/raw/categories__products-baby-toys__rankings.json`](data/raw/categories__products-baby-toys__rankings.json) (일부):
```json
{
 "source": "GenRank.com API v2",
 "request": { "method": "GET", "url": "https://www.genrank.com/api/v2/categories/products-baby-toys/rankings?language=ko&limit=10",
              "headers": { "Authorization": "Bearer ${GENRANK_API_KEY}" } },
 "status": 304,
 "fetched_at": "2026-12-27 22:23:46 KST",
 "response": {
  "meta": { "api_version": "v2", "language": "ko", "methodology_version": "7.3", "week_start": "2026-12-27", … },
  "week_start": "2026-12-27",
  "rankings": [
   { "slug": "레고", "name": "레고", "rank": 1, "score": 132.0094, "previous_rank": 1 },
   { "slug": "스마트베어-튤립-사운드북", "name": "스마트베어 튤립 사운드북", "rank": 2, "score": 116.9478, "previous_rank": 2 },
   …
```
`GET /runs` 응답(2026-12-27 22:23 KST, [`data/raw/runs.json`](data/raw/runs.json)): `{"week_start":"2026-12-27","status":"completed","questions_total":500,"completed_at":"Sun 2026-12-27 10:15 PM KST", …}`. 직접 실행: `GENRANK_API_KEY=grk_... node scripts/fetch-data.mjs` (새 주가 없으면 `/runs` 한 건만 부르고 끝, `--force` 전체, `--only=products-baby-toys` 한 카테고리).

AI 답에는 리콜·인증 같은 안전 정보가 거의 나오지 않습니다. 그래서 GenRank.com의 AI 추천 순위에 **국가기술표준원 리콜 공개 파일**과 **미국 CPSC 리콜 API**를 붙였습니다. AI 추천 비교 서비스가 아니라, "AI가 다 추천하는데 리콜 기록이 있는 브랜드"를 날짜·원문 링크와 함께 찾아 주는 **구매 전 안전 점검표**입니다.

> 순위는 **AI 답변에 자주 나온 순서**이지 품질·판매량·안전성 순위가 아닙니다. 리콜 기록은 그 브랜드의 특정 모델·제조 시기에 대한 공식 조치이며 지금 파는 다른 제품이 위험하다는 뜻이 아니고, 기록이 없다는 것도 안전을 보증하지 않습니다. 화면에도 그렇게 적습니다.

## 이 서비스에서만 보이는 것 (GenRank.com 2026-53 주 · 리콜 자료 2026-12-27 조회)
- **AI가 입을 모았다고 리콜 이력이 적지 않았습니다.** AI 6곳이 모두 추천한 항목 43개 중 11개(26%), 5곳 이하가 추천한 항목 37개 중 8개(22%)가 리콜 기록이 있는 브랜드였습니다.
- **AI 답의 근거에 공공기관 자료는 거의 없습니다.** 이번 주 AI 답변 336개(출처 자료가 있는 7개 카테고리) 중 공공기관 자료를 인용한 답은 14개(4%), 쇼핑몰을 인용한 답은 112개(33%)였습니다(`/categories/{key}/citations`).
- 유모차·카시트: AI 5곳이 추천한 **Joolz Aer 2** — 2026-06-18 미국 CPSC가 *Aer2 유모차용 카시트 어댑터*를 리콜(낙상 위험). 유모차 본체는 대상이 아닙니다.
- 수유·이유: AI 6곳이 모두 추천한 **베이비브레짜** — 2026-11-05 CPSC *SuperFast Sterilizer Dryer*(젖병 소독기) 리콜(과열·화상 위험).
- 유아동 의류: AI 6곳이 모두 추천한 **탑텐키즈** 등에 국표원 안전성조사 리콜 기록(2019~2022).
- 장난감: AI 6곳이 모두 추천한 **피셔프라이스** — CPSC 아이 관련 리콜 44건(최근 2025-04).
- 스킨케어·목욕: 상위 10개 모두 일치 기록 없음(이것도 그대로 표시).

## 화면
- **첫 화면 = 점검 도구**: 한 줄 설명과 이번 주 숫자 바로 아래 **"지금 사려는 것"** 입력칸. 브랜드 79개·카테고리 8개를 자동완성하고, 고르면 그 자리에서 **점검 결과 카드**(AI n/6곳, 카테고리 순위, 리콜 판정 도장, 가장 최근 기록)를 보여 줍니다. 입력하지 않아도 "이번 주 먼저 볼 결과" 카드가 미리 들어 있고, "바로 눌러 보기" 이름을 누르면 됩니다. `?q=베이비브레짜`처럼 주소로도 열립니다.
- **모든 결과 카드의 다음 행동 4개**: `GenRank에서 AI 답변 보기 ↗`(GenRank.com 브랜드 페이지) · `리콜 원문 보기 ↗`(CPSC 공지·공공데이터포털 원자료) · `＋ 후보에 담기` · `공유`. 모두 보통 링크라 자바스크립트 없이도 열립니다(후보 담기는 `list/?add={slug}`, 공유는 그 브랜드 페이지 주소. JS가 있으면 이 기기 저장·공유 시트/링크 복사).
- **카테고리별 점검표**(첫 화면): 8개 카테고리를 영수증처럼 한 줄씩 — 리콜 기록 n/10, 이번 주 핵심 발견, 점검표 열기 · GenRank.com 순위 · 그 주 에디션 링크.
- **다음 주에 다시 볼 이유**(첫 화면): 마지막 갱신·다음 갱신 시각, 최근 90일 안에 나온 리콜 기록, 이번 주 상위 10에 새로 든 곳. 후보에 담아 두면 다음 주에 `/list/`에서 "저장할 때 n위 → 지금 m위", 저장 뒤 새 리콜을 표시합니다.
- **카테고리 페이지** `/c/{key}/`: 구매 전 점검표(리콜 기록 → AI 6곳이 다 말한 곳 → 한 번 더 볼 곳) → 상위 10개(AI 6곳 언급률 칸, 4주 순위, 안전 이력, 다음 행동 4개) → **AI에게 이렇게 물었어요**(GenRank.com 질문 페이지 링크) → AI 답의 인용 출처.
- **브랜드 페이지** `/b/{slug}/` (79개): 점검 결과 카드, AI별 언급, 8주 순위표, 안전 이력 전체.
- **내 후보** `/list/`: 이 기기에 저장한 후보, `?p=` 공유 링크, 다음 주 변화 표시.

## 화면 상태 처리 (빈 결과·느린 응답·오류)
결과가 아닌 모든 상태를 화면에 글로 알리고, 다음에 할 일을 버튼·링크로 줍니다. 상태 화면은 한 파일 [`assets/states.js`](assets/states.js)의 함수 네 개가 그립니다.

| 상태 | 언제 | 화면에 보이는 것 | 코드 |
|---|---|---|---|
| **빈 결과** | 검색어가 브랜드 79개·카테고리 8개 어디에도 안 맞을 때 | 「○○」은(는) 이번 주 AI 추천 상위 10에 없어요 + 리콜과는 상관없다는 설명 + 비슷한 이름 + 카테고리 8개 버튼 + 소비자24에서 그 이름으로 리콜 찾기 | [`renderEmptyState`](assets/states.js#L65) ← [`app.js` none()](assets/app.js#L163) |
| **빈 결과** (내 후보) | 저장한 후보가 0개 | 아직 저장한 후보가 없어요 + 찾으러 가기 버튼 | [`app.js`](assets/app.js#L264) |
| **느린 응답** | 점검 자료(`data/site.json`)가 150ms 안에 안 올 때 | 즉시 스켈레톤 → 0.6초 뒤 "불러오는 중이에요…" → 4초 뒤 "연결이 느려요, 카테고리 점검표를 먼저 보세요" | [`renderLoadingState`](assets/states.js#L46) ← [`withLoading()`](assets/app.js#L171), [내 후보](assets/app.js#L228) |
| **오류** | 오프라인 · 10초 시간 초과 · HTTP 오류 · 깨진/빈 JSON | 원인별 한 줄 설명(`offline`/`timeout`/`http`/`data`) + **다시 시도** 버튼 + 카테고리 점검표 링크 | [`renderErrorState`](assets/states.js#L81), [`classifyError`](assets/states.js#L24) ← [`getJSON()`](assets/app.js#L16), [`checkSite()`](assets/app.js#L30) |
| **오래된 자료** | 측정 주가 14일(`STALE_DAYS`) 넘게 지났거나, 측정 주 정보가 없을 때 (방문자 기기 시각으로 계산, 주간 갱신이 멈춰도 뜸) | 화면 위 노란 "자료 안내" 띠 + 갱신 기록 링크 | [`renderStaleNotice`](assets/states.js#L106) ← [`app.js`](assets/app.js#L40), 자리 `#dataState` ([`build.mjs`](scripts/build.mjs#L199)) |
| **빠진 자료** | 이번 주 GenRank.com 응답이 빈 카테고리 | 지난 주 자료로 보여 준다는 안내, 지난 자료도 없으면 첫 화면 점검표에 "잠시 뺐어요" 줄 | [`build.mjs` data health](scripts/build.mjs#L88), [빈 줄](scripts/build.mjs#L412) |

**GenRank.com API 클라이언트 쪽 (빌드 로그)** — 브라우저는 API를 부르지 않으므로, API의 빈 응답·오류는 주간 수집 단계에서 처리하고 로그로 남깁니다.
- [`src/genrank-api.mjs`](src/genrank-api.mjs): 429/503은 `Retry-After`만큼 기다려 재시도, 네트워크 오류는 3회 재시도, 일일 한도 초과(`QUOTA_EXCEEDED`)와 그 밖의 4xx는 `{status} {code} {error} on {path}` 오류로 멈춤.
- [`scripts/fetch-data.mjs`](scripts/fetch-data.mjs#L23) `fetchCategorySafe()`: 카테고리마다 따로 잡아서, **빈 결과**(rankings 0개, [L43](scripts/fetch-data.mjs#L43))나 **오류**가 나면 지난 주 파일을 그대로 두고 `[GenRank.com API] EMPTY|ERROR {key}: … -> kept previous snapshot (week …)`를 출력, `data/api-status.json`에 기록. 모든 카테고리가 실패하면 `data/manifest.json`을 건드리지 않고 종료([L119](scripts/fetch-data.mjs#L119)).
- [`scripts/build.mjs`](scripts/build.mjs#L88): `data/api-status.json`과 스냅샷을 읽어 `[data health] 8 categories with data, 0 empty/kept, api errors 0` 줄을 빌드 로그에 찍고, 결과를 `data/site.json`의 `health`와 페이지 `<body data-health>`에 넣어 화면 안내로 이어 줍니다.
- 테스트: [`scripts/test-calc.mjs`](scripts/test-calc.mjs) 마지막 블록이 상태 함수 4개, 오류 분류, 자료 나이 계산, `#dataState` 자리를 확인합니다.

| 빈 결과 | 오류 + 다시 시도 | 느린 응답 | 오래된 자료 |
|---|---|---|---|
| <img src="docs/screenshots/mobile-3-empty.png" width="180" alt="빈 결과 화면"> | <img src="docs/screenshots/mobile-4-error.png" width="180" alt="오류 화면"> | <img src="docs/screenshots/mobile-5-slow.png" width="180" alt="느린 응답 화면"> | <img src="docs/screenshots/mobile-6-stale.png" width="180" alt="오래된 자료 안내"> |

## 모바일 디자인
휴대폰(360–430px)을 먼저 정하고 넓은 화면으로 늘렸습니다. 색·글자 크기·간격·터치 크기는 모두 [`assets/style.css`](assets/style.css#L8) 맨 위 `:root` 토큰 한 곳에서 정하고, 나머지 규칙은 토큰만 씁니다.

| 토큰 | 값 | 쓰임 |
|---|---|---|
| `--paper` / `--slip` / `--ink` | `#f3efe4` / `#fffefa` / `#1a1915` | 종이 바탕 · 점검표 카드 · 먹색 글자와 테두리 |
| `--red` / `--amber` / `--green` | `#b3301a` / `#8a5a00` / `#2d6436` | 판정 도장: 리콜 기록 / 오래되었거나 관련 기록 / 일치 기록 없음 (모두 바탕과 명도 대비 4.5:1 이상) |
| `--sans` | Pretendard Variable (SIL OFL 1.1, jsDelivr CDN, dynamic subset) | 본문 한글 글꼴 |
| `--head` | Noto Sans KR 800 서브셋 (SIL OFL 1.1, 저장소 안 `assets/fonts/`) | 제목·제품명·순위 숫자 |
| `--fs-xs … --fs-2xl` | 12 · 13 · 14.5 · 16 · 18 · 22 · 26px | 글자 크기 단계 (휴대폰 최소 12px, 입력칸 16px로 iOS 확대 방지) |
| `--lh-tight` / `--lh-text` | 1.3 / 1.6 | 제목 / 본문 줄 간격 |
| `--s1 … --s7` | 4 · 8 · 12 · 16 · 24 · 32 · 48px | 4px 단위 간격 |
| `--tap` | 44px | 버튼·칩·탭·링크 버튼 최소 터치 높이 (작은 글자 링크도 44px 터치 영역) |
| `--measure` | 34em | 문단 최대 줄 길이 |
| `--gutter` | `max(16px, env(safe-area-inset-*))` | 노치·둥근 모서리 안전 여백 (`viewport-fit=cover`), 하단은 `safe-area-inset-bottom` |

- **결과 화면 정보 순서**: 무엇을 점검했는지(카테고리 · 측정 주) → 제품명 → AI 추천 n/6곳과 순위 → 리콜 판정 도장 → 근거 한 문장 → 다음 행동 4개(2×2 버튼, 각 44px 이상). 휴대폰에서 스크롤 없이 한 카드에 들어옵니다.
- **가로 스크롤 없음**: 긴 영문 제품명·URL은 `overflow-wrap: anywhere`, 표는 자체 가로 스크롤, `html, body { overflow-x: clip }`. 360 · 390 · 430px에서 홈·카테고리·브랜드·내 후보 페이지 모두 `scrollWidth == 화면 폭`을 헤드리스 Chromium으로 확인했습니다.
- 스크린숏(390×844, 2배율, [`scripts/mobile-screenshots.py`](scripts/mobile-screenshots.py)로 다시 만들 수 있음):

| 첫 화면 | 점검 결과 | 빈 결과 |
|---|---|---|
| <img src="docs/screenshots/mobile-1-home.png" width="240" alt="휴대폰 첫 화면"> | <img src="docs/screenshots/mobile-2-result.png" width="240" alt="휴대폰 점검 결과"> | <img src="docs/screenshots/mobile-3-empty.png" width="240" alt="휴대폰 빈 결과"> |

## GenRank.com 연결
데이터를 보여 주는 모든 블록에 GenRank.com 페이지 링크와 측정 주(예: `GenRank.com 2026-53 주`)를 붙입니다. 쓰는 주소(2026-12-27 GenRank.com에서 직접 열어 확인):

| 화면의 데이터 | GenRank.com 페이지 |
|---|---|
| 카테고리 순위·핵심 발견 | `https://www.genrank.com/ko-kr/c/{key}` |
| 그 주 측정분(측정 주 표시) | `https://www.genrank.com/ko-kr/w/{YYYY-WW}/c/{key}` (주 시작 일요일 다음 월요일의 ISO 주차, `scripts/weeks.mjs`) |
| 브랜드 행·결과 카드·리콜 행 | `https://www.genrank.com/ko-kr/e/{slug}` |
| 질문 목록 | `https://www.genrank.com/ko-kr/q/{slug}` |
| 인용 출처 | `https://www.genrank.com/ko-kr/sources` |
| 첫 화면 숫자 | `https://www.genrank.com/ko-kr/c/products-baby` |

`scripts/test-calc.mjs`가 홈·카테고리·브랜드 페이지 88개의 `data-block` 445개가 하나도 빠짐없이 GenRank.com 링크를 갖는지 검사합니다.

## 데이터
### GenRank.com API v2 (출처: GenRank.com)
| 화면 | 엔드포인트 |
|---|---|
| 카테고리 이름·형제 카테고리 | `GET /categories/{key}` |
| 순위·지난주 순위 | `GET /categories/{key}/rankings` |
| AI 서비스별 언급(4주) | `GET /categories/{key}/matrix` |
| 8주 순위 변화 | `GET /categories/{key}/history` |
| 인용 출처(공공기관·쇼핑몰 비율) | `GET /categories/{key}/citations` |
| 질문 목록 | `GET /categories/{key}/questions` |
| AI 서비스 목록 | `GET /models` |
| 측정 완료 여부(갱신 판단) | `GET /runs` |

모든 요청에 `language=ko`. 키는 서버(스크립트)에서만 쓰고 저장소·브라우저에는 없습니다. 새 주가 나온 주에만 약 50건(하루 100건·월 1,000건 한도 안), ETag/304, 분당 10건 이하. 브라우저는 매주 만든 `data/site.json`만 읽습니다.

### 안전 이력 자료 (개인 API 키 없이 쓸 수 있는 공식 자료만)
| 자료 | 범위 | 이용 조건 |
|---|---|---|
| 국가기술표준원 제품안전 **국내리콜정보** (공공데이터포털 파일데이터 [15040696](https://www.data.go.kr/data/15040696/fileData.do)) | 등록일 2019-10-22 ~ 2022-07-26, 881건 | 이용허락범위 제한 없음, 무료, 로그인 없이 내려받기 |
| 국가기술표준원 제품안전 **국외리콜정보** ([15040707](https://www.data.go.kr/data/15040707/fileData.do)) | 공표일 2019-10-01 ~ 2021-07-14, 2,566건 | 이용허락범위 제한 없음 |
| 미국 CPSC **Recalls API** ([안내](https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information)) | 전체 기간, 매주 조회 | 공개 API, 키 없음(미국 연방정부 공개 자료) |

두 국표원 CSV는 공공데이터포털 다운로드 버튼으로 받은 원본을 UTF-8로 바꿔 `data/safety/sources/`에 넣었습니다. 국표원 공개 파일이 2022-07에서 멈춰 있어, 그 뒤 국내 리콜은 화면에서 [소비자24 리콜정보](https://www.consumer.go.kr/)로 안내합니다.

**이름 맞추기 규칙** (`data/safety/brands.json`, `scripts/safety-match.mjs`): GenRank 항목 이름에서 브랜드를 찾고(예: "조이로 JR2"는 조이(Joie)가 아님), 국표원 자료는 브랜드명이 **정확히 같을 때**만(일부는 접두어, 예: 탑텐→탑텐키즈), CPSC는 제목과 URL·회사명 **양쪽에 단어 단위로** 브랜드가 있을 때만 같은 브랜드로 봅니다. 동명이인 회사(예: 운동기구 회사 Cybex International)는 제외합니다. 같은 회사의 다른 브랜드 기록, 아이 용품이 아닌 기록(예: 이케아 마늘 다지기)은 따로 표시하고, 일치하지 않으면 "일치 기록 없음"으로 적습니다.

## 갱신 (매주, 저장소에서 확인 가능)
| 언제 (KST) | 무엇이 | 하는 일 |
|---|---|---|
| 매주 월 06:00 | 예약 작업(Hark)이 `scripts/refresh.sh --push` 실행 | `/runs`로 새 주 측정이 끝났는지 보고, 끝났으면 GenRank.com 데이터를 다시 받음 → CPSC 재조회 → 페이지·공유 그림 재생성 → 테스트 → `data: weekly refresh …` 커밋·push (API 키가 이 작업에만 있음) |
| 매주 월 07:00 | GitHub Actions 예약 실행(`.github/workflows/pages.yml`) | 시크릿 `GENRANK_API_KEY`가 있으면 "GenRank.com API fetch" 단계로 GenRank.com 갱신 → CPSC 리콜 재조회 → 대조·페이지 재생성 → 테스트 → `data: weekly recall refresh …` 커밋 → Pages 배포 |
| push할 때마다 | GitHub Actions | 테스트 후 Pages 배포 |

갱신할 때마다 [`data/refresh-log.json`](data/refresh-log.json)에 한 줄(시각, 실행 주체, GenRank.com 주·에디션, 새 주 여부, CPSC 조회일)이 쌓이고, 화면 상단 "다음 주에 다시 볼 이유"와 바닥글에 **마지막 갱신 / 다음 갱신** 시각으로 보입니다. 저장소에 `GENRANK_API_KEY` 시크릿을 넣으면 Actions 예약 실행이 GenRank.com 갱신까지 직접 합니다.

## 구조
```
src/genrank-api.mjs        GenRank.com API v2 클라이언트 (fetch, Bearer 인증, 재시도, ETag, data/raw/ 원본 저장)
scripts/fetch-data.mjs     GenRank.com API → data/ (src/genrank-api.mjs 사용) (먼저 /runs 확인, 새 주가 없으면 아무것도 안 받음; --questions 질문만)
scripts/fetch-safety.mjs   브랜드 사전 × 국표원 CSV × CPSC API → data/safety/safety.json
scripts/log-refresh.mjs    data/refresh-log.json에 갱신 기록 한 줄 추가
scripts/weeks.mjs          GenRank.com 주차(에디션) 이름, 다음 갱신일
scripts/build.mjs          정적 페이지(홈, /c/*, /b/*, /list), data/site.json, sitemap.xml, robots.txt, JSON-LD
scripts/make-assets.py     og/*.png 공유 그림, 제목용 글꼴 서브셋 (Pillow, fontTools)
scripts/refresh.sh         위 단계를 순서대로 + 테스트 (+ --push)
scripts/test-calc.mjs      계산·이름 맞추기·문구·빌드 결과·GenRank.com 링크·메타 테스트
assets/app.js              "지금 사려는 것" 검색, 후보 저장·공유, 읽는 법 (브라우저는 API를 부르지 않음)
assets/states.js           화면 상태: 빈 결과 · 느린 응답 · 오류 · 오래된 자료 (renderEmptyState 등)
assets/style.css           디자인 토큰(:root) + 모바일 우선 스타일
docs/screenshots/          휴대폰 390×844 스크린숏
```

## 검색 노출
모든 페이지를 정적 HTML로 미리 만들어 첫 HTML에 순위·합의도·리콜 기록이 들어 있습니다. 페이지마다 고유한 title·description·canonical·og:image(실제 문구로 만든 1200×630 PNG), JSON-LD(홈 `WebSite`+`Dataset`, 카테고리 `ItemList`+`BreadcrumbList`, 브랜드 `WebPage`+`BreadcrumbList`), `sitemap.xml`(88개 주소), `robots.txt`.

## 실행
```bash
cp .env.example .env                 # GENRANK_API_KEY=grk_... (저장소에 올리지 않음)
export $(cat .env)
scripts/refresh.sh                   # 받기 → 대조 → 기록 → 페이지 생성 → 테스트
python3 -m http.server 8000          # http://localhost:8000
node scripts/test-calc.mjs           # 테스트만
```

## 디자인·글꼴·라이선스
"구매 전 안전 점검표" 콘셉트: 영수증처럼 점선 이음줄과 절취선, 판정마다 도장 하나(빨강 = 리콜 기록, 황색 = 오래되었거나 관련 기록, 초록 = 일치 기록 없음). 휴대폰 360·390·430px과 데스크톱에서 확인했습니다(자세히는 "모바일 디자인"). 코드 MIT. 데이터는 GenRank.com 이용약관(출처 표기 "출처: GenRank.com", 지수 재배포 금지 — 카테고리별 상위 10개만 씀)을 따릅니다. 제목 글꼴은 Noto Sans KR(SIL OFL 1.1, `assets/fonts/OFL-NotoSansKR.txt`) 서브셋, 본문 글꼴은 Pretendard(SIL OFL 1.1, jsDelivr CDN), 공유 그림 글자는 Pretendard(SIL OFL 1.1)로 그렸습니다. 이 서비스는 GenRank.com·국가기술표준원·CPSC가 운영하거나 보증하지 않습니다.

## AI 사용 고지
[AI_USAGE.md](AI_USAGE.md) 참고.
