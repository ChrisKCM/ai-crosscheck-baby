# 육아템 AI 말 바뀜 일지 — AI가 추천한 육아템, 다음 달에도 추천할까?

**장바구니에 담은 육아템 브랜드를 고르면, AI 6곳(ChatGPT·네이버 AI 브리핑·Claude·Gemini·구글 AI 개요·네이버 AI탭)이 7주 동안 그 브랜드에 대해 한 말을 "AI 6명 단톡방"처럼 다시 보여 주고, 같은 처지였던 브랜드들의 실제 기록으로 "다음 달 예보"(4주 뒤에도 AI 추천이 남을 확률)를 알려 주는 휴대폰 웹입니다.** 데이터: GenRank.com API `GET /questions/{slug}/history` (육아템 질문 67개 × AI 6곳 × 주별).

👉 https://chriskcm.github.io/ai-crosscheck-baby/

| 첫 화면 | 단톡방 다시보기 + 다음 달 예보 | 이 기록에서만 보이는 사실 | 브랜드 페이지 |
|---|---|---|---|
| <img src="docs/screenshots/mobile-1-home.png" width="190" alt="첫 화면: 질문 한 줄, 젖병소독기 주문 전날 밤 예시, 예시 브랜드 3개와 단톡방"> | <img src="docs/screenshots/mobile-0-chat.png" width="190" alt="단톡방: AI가 주마다 넣고 뺀 말풍선, 끝에 다음 달 예보"> | <img src="docs/screenshots/mobile-10-facts.png" width="190" alt="발견 4가지: 추천 AI 수별 4주 생존율 표"> | <img src="docs/screenshots/mobile-5-brand.png" width="190" alt="브랜드 페이지의 단톡방"> |

## 누가, 언제 여나
- **쓰는 사람**: 아기 용품을 AI에게 물어보고 고른 부모. **여는 순간**: 결제 직전, 장바구니에 브랜드 두세 개를 놓고 고민하는 밤.
- **문제**: AI 답은 같은 질문에도 매주 바뀝니다. 오늘 AI가 추천한 브랜드가 다음 주에도, 다음 달에도 추천받을지 부모는 알 수 없습니다. 한 번 물어본 답만으로는 "AI가 오래 일관되게 추천한 것"과 "이번 주 우연히 한 번 나온 것"을 구별할 수 없습니다.
- **예 (실제 데이터, GenRank.com 2026-53 주)**: 젖병소독기 주문 전날 밤. **유팡 시그니처2 플러스**는 이번 주 AI 4곳, **필립스 아벤트 스팀 건조 일체형 소독기**는 AI 1곳이 추천했습니다(지난주엔 6곳·5곳). 첫 화면에서 두 브랜드를 눌러 보면 단톡방이 재생되고, 끝에 예보가 나옵니다: 유팡 = "이번 주 AI 4곳이 추천한 브랜드 101개 중 92%가 4주 내내 추천이 이어졌어요" / 필립스 = "AI 1곳이 추천한 브랜드 505개 중 53%". → 유팡 쪽 추천이 더 오래 갈 근거가 있고, 필립스는 GenRank 원문에서 AI가 왜 뺐는지 확인해 볼 차례입니다.
- **첫 행동**: 설명을 읽지 않아도 첫 화면에 예시 브랜드 3개 버튼과 이미 재생된 단톡방이 있습니다. 다른 브랜드는 바로 아래 검색창에 이름을 넣으면 그 자리에서 단톡방이 열립니다(주소 `?b=` 로 공유 가능).
- **다시 찾아올 이유**: GenRank.com 새 측정이 나오는 매주 월요일 06:00(KST)에 단톡방에 그 주 메시지가 붙습니다. 비교함에 담아 두면 다시 열 때 "담을 때 AI n곳 → 지금 m곳", RSS·캘린더 알림도 있습니다.

## 실행 방법
**필요한 것**: Node.js 22 이상(외부 npm 패키지 없음, `npm install` 불필요), git. 선택: Python 3(로컬 미리보기·스크린숏·공유 그림), GenRank.com API 키(데이터를 새로 받을 때만).

```bash
# 1) 받기
git clone https://github.com/ChrisKCM/ai-crosscheck-baby.git && cd ai-crosscheck-baby

# 2) 키 없이 바로: 저장된 API 응답(data/raw/)으로 모든 페이지 다시 만들기 + 테스트
node scripts/build.mjs          # → index.html, c/*, b/*, compare/, feed.xml, data/site.json, data/findings.json, sitemap.xml
node scripts/test-calc.mjs      # 일지·발견·단톡방 계산, 링크, 메타, API 원본, 키 노출, 화면 상태 테스트 (마지막 줄 "findings + chat tests passed")

# 3) 로컬에서 보기
python3 -m http.server 8000     # http://localhost:8000  (GitHub Pages와 같은 정적 파일)

# 4) GenRank.com에서 새로 받기 (키 필요, 저장소에 올리지 않음)
cp .env.example .env            # GENRANK_API_KEY=grk_... 를 적고
export $(cat .env)
node scripts/fetch-data.mjs --new-week   # API 1건: 새 주 측정이 끝났는지 확인 (NEW_WEEK / NO_NEW_WEEK)
scripts/refresh.sh              # 받기(새 주일 때만 ~140건) → 리콜 곁들임 → 페이지 생성 → 테스트. --push 를 붙이면 커밋·push
```
- 키가 없으면 `fetch-data.mjs`는 "GENRANK_API_KEY (grk_...) is not set … Nothing fetched; data/ left as it is."를 출력하고 기존 자료를 그대로 둡니다. API가 빈 응답·오류를 주면 그 분야는 지난 주 파일을 유지합니다(`data/api-status.json`).
- 휴대폰 스크린숏·가로 스크롤 검사(360/390/430px): `pip install playwright && python3 -m playwright install chromium` 후 `python3 -m http.server 8766 &` → `python3 scripts/mobile-screenshots.py` (`docs/screenshots/`).
- 공유 그림(og/*.png)·글꼴 서브셋: `pip install pillow fonttools brotli` 후 `python3 scripts/make-assets.py` (Pretendard·Noto Sans KR·Nanum Pen Script 경로는 환경 변수 `PRETENDARD_BOLD` 등으로 지정).
- 배포: `main`에 push하면 GitHub Actions(`.github/workflows/pages.yml`)가 빌드·테스트 후 GitHub Pages에 올립니다.

## 이 기록에서만 보이는 사실 (2026.11.15~12.27, 7주 · 질문 67개 · AI 6곳 · 브랜드-주 2,424개)
한 주 순위표나 "몇 번 바뀌었다"는 집계로는 안 보이고, 같은 브랜드를 7주 동안 AI별로 따라가야 보이는 것들입니다. 계산 코드 [`scripts/findings.mjs`](scripts/findings.mjs), 결과 [`data/findings.json`](data/findings.json), 원재료 [`data/raw/questions__*__history.json`](data/raw/) (GenRank.com API 응답 원본).

1. **몇 곳이 추천했나가 "다음 달"을 거의 정합니다.** 이번 주 AI 1곳만 추천한 브랜드는 그 뒤 4주 내내 AI 답에 계속 나온 비율이 **53.3%**(505개 중 269개)로 동전 던지기 수준, AI 4곳 이상이 추천한 브랜드는 **94.7%**(188개 중 178개)였습니다. 다음 주에 바로 사라진 비율은 21% 대 1.5%. AI 수별(1→6곳): 53 / 74 / 87 / 92 / 100 / 95%. 단톡방 끝의 "다음 달 예보"가 바로 이 표입니다.
   - 방법: 분야별로 브랜드마다 그 주 추천한 AI 수(분야 질문 중 하나라도 말함)를 세고, 11.15~11.29 주에서 출발해 다음 4주 모두 AI 1곳 이상이 말했는지 봤습니다(`survival()`).
2. **"AI 1곳만 추천"의 35%는 Claude였고, Claude 혼자 꺼낸 브랜드는 다른 AI가 잘 따라오지 않았습니다.** AI 1곳만 말한 브랜드-주 1,150건 중 407건이 Claude. 다음 주에 다른 AI도 말하기 시작한 비율은 Claude **17%**, Gemini **32%**, 네이버 AI탭 29%. ChatGPT 혼자 추천은 다음 주 34%가 사라졌습니다. → 장바구니 브랜드를 한 AI만 추천한다면, 어느 AI인지까지 보고 다른 AI 답도 확인하세요(`solo()`).
3. **분야마다 AI 말의 유통기한이 다릅니다.** 같은 질문·같은 AI·같은 브랜드를 이웃한 두 주에 비교하면 유아동 의류는 **24.1%**가 매주 바뀌었고, 모니터·안전용품은 **15.4%**, 스킨케어·목욕 15.5% (1.6배). 옷은 AI 추천을 반만 믿고, 안전용품은 상대적으로 오래 갑니다(`churn()`, 분야마다 2,880칸).
4. **갑자기 뜨는 브랜드는 예고가 없습니다.** AI 1곳 이하에서 3곳 이상으로 퍼진 브랜드 24개 중 8개는 그 전 주까지 아무 AI도 말하지 않다가 한 주 만에 3~4곳이 동시에 꺼냈습니다(예: [이케아 스니글라르](https://www.genrank.com/ko-kr/e/%EC%9D%B4%EC%BC%80%EC%95%84-%EC%8A%A4%EB%8B%88%EA%B8%80%EB%9D%BC%EB%A5%B4) 11.29 주 0→3곳). 그래서 "새 얼굴"은 몇 주 지켜본 뒤에 믿으라고 표시합니다(`firstMovers()`).

숫자는 매주 갱신 때 다시 계산되어 첫 화면·`data/findings.json`에 반영됩니다(위 숫자는 GenRank.com 2026-53 주 기준). 측정 주: [GenRank.com 2026-53 주 베이비 및 키즈](https://www.genrank.com/ko-kr/w/2026-53/c/products-baby-nursery).

## 왜 새로운가 (흔한 형식과 다른 점)
- **순위표·대시보드·점검 리포트·AI끼리 합의/불일치 비교 화면이 아닙니다.** 주인공은 브랜드 하나에 대한 AI 6곳의 7주짜리 "대화 기록"이고, 결과는 "다음 달에도 추천이 남을 확률"이라는 **예보**입니다. 이 예보는 다른 브랜드 2,424개 브랜드-주가 실제로 어떻게 되었는지(생존율)에서 나옵니다. 한 주치 순위나 변동 횟수를 다시 보여 주는 것과 결과가 다릅니다.
- **브랜드 담당자용 신호/잡음 판정(예: 주간 순위 변동 판정 리포트)과 다르게**, 쓰는 사람은 결제 직전의 부모이고, 화면은 표가 아니라 말풍선(누가 언제 넣고 뺐는지)과 한 문장의 예보, 그리고 비교함·공유·원문 확인 같은 바로 할 일입니다.
- 질문을 입력하는 챗봇이 아닙니다. 말풍선은 모두 GenRank.com이 매주 같은 질문을 AI 6곳에 물어 기록한 실제 답(`points[].mentioned`)을 주 순서대로 재생한 것입니다.
- 일기(분야별 주간 일지)와 리콜 기록(국표원·CPSC)은 곁들임입니다.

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
- **AI 6명 단톡방** ([`assets/chat.js`](assets/chat.js)): AI마다 고유 잉크색 동그라미(GPT·N브·Cl·Ge·G개·N탭), 넣으면 파란 펜 말풍선, 빼면 빨간 색연필 취소선 말풍선, 아무도 안 바꾼 주는 회색 한 줄(연속된 주는 "n주 내내"로 묶음). 말풍선은 HTML에 모두 들어 있고(자바스크립트·검색엔진 모두 읽음), 화면에 들어오면 0.26초 간격으로 재생되며 "결과 바로 보기"로 건너뜁니다. `prefers-reduced-motion`이면 재생 없이 바로 보입니다. 대화창은 안에서만 스크롤(최대 440px)하고 예보 쪽지는 그 아래 고정.
- **하단 고정 액션 바**: 비교함(n) · 공유 · 바뀌면 알림 (브랜드 페이지는 + 담기). safe-area 반영.
- **바텀시트**: 브랜드 이름을 누르면 그 자리에서 판단·7주 막대·이번 주 넣고 뺀 AI·리콜·다음 행동 4개. ESC·배경 누르기로 닫힘. 자바스크립트가 없으면 같은 링크가 브랜드 페이지로 열립니다.
- **가로 칩 탭**: 분야 8개, 칩 줄만 안에서 가로로 넘어가고 페이지는 가로 스크롤이 없습니다. 360·390·430px에서 홈·분야·브랜드·비교함 모두 `scrollWidth == 화면 폭`을 헤드리스 Chromium으로 확인([`scripts/mobile-screenshots.py`](scripts/mobile-screenshots.py)).
- **토큰**: 색·글자 크기·간격·터치 크기는 [`assets/style.css`](assets/style.css) 맨 위 `:root` 한 곳(`--paper/--page/--ink`, `--pen` 파랑, `--pencil` 빨강, `--green/--amber`, `--fs-xs…--fs-2xl` 12~27px, `--s1…--s7` 4px 단위, `--tap` 44px, `--barH` 하단 바).

| 분야별 주간 일기 | 브랜드 바텀시트 | 비교함 |
|---|---|---|
| <img src="docs/screenshots/mobile-2-diary.png" width="200" alt="장난감 분야 주별 일기"> | <img src="docs/screenshots/mobile-3-sheet.png" width="200" alt="브랜드 바텀시트"> | <img src="docs/screenshots/mobile-4-compare.png" width="200" alt="브랜드 2개 비교"> |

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
scripts/findings.mjs       이 기록에서만 보이는 사실: survival(AI 수별 4주 생존율 = 다음 달 예보), solo(혼자 추천), churn(분야별), firstMovers
assets/chat.js             AI 6명 단톡방 다시보기 + 다음 달 예보 (빌드와 브라우저가 함께 쓰는 순수 함수)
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
위의 [실행 방법](#실행-방법)을 보세요.

## 디자인·글꼴·라이선스
코드 MIT. 데이터는 GenRank.com 이용약관(출처 표기 "출처: GenRank.com", 지수 재배포 금지 — 점수는 쓰지 않고 질문별 언급 여부의 변화만 셉니다)을 따릅니다. 글꼴(모두 SIL OFL 1.1): 본문 Pretendard(jsDelivr CDN), 제목 Noto Sans KR 800 서브셋(`assets/fonts/OFL-NotoSansKR.txt`), 손글씨 Nanum Pen Script 서브셋(`assets/fonts/OFL-NanumPenScript.txt`), 공유 그림 Pretendard. 이 서비스는 GenRank.com·국가기술표준원·CPSC가 운영하거나 보증하지 않습니다.

## AI 사용 고지
[AI_USAGE.md](AI_USAGE.md) 참고.
