# 육아템 AI 크로스체크 — AI 추천 × 공식 리콜 기록

**아기용품을 사기 직전의 초보 부모가, AI 6곳(ChatGPT·네이버 AI 브리핑·네이버 AI탭·Claude·Gemini·구글 AI 개요)이 추천한 브랜드에 리콜 기록이 있는지 카테고리 하나 고르면 바로 확인하는 웹 서비스입니다.**

👉 https://chriskcm.github.io/ai-crosscheck-baby/

AI 답에는 리콜·인증 같은 안전 정보가 거의 나오지 않습니다(2026-12-27 주 AI 답변이 인용한 출처 중 공공기관은 1~4%). 그래서 GenRank.com의 AI 추천 순위에 **국가기술표준원 리콜 공개 파일**과 **미국 CPSC 리콜 API**를 붙여, "AI가 다 추천하는데 리콜 기록이 있는 브랜드"를 날짜·원문 링크와 함께 보여 줍니다.

> 순위는 **AI 답변에 자주 나온 순서**이지 품질·판매량·안전성 순위가 아닙니다. 리콜 기록은 그 브랜드의 특정 모델·제조 시기에 대한 공식 조치이며 지금 파는 다른 제품이 위험하다는 뜻이 아니고, 기록이 없다는 것도 안전을 보증하지 않습니다. 화면에도 그렇게 적습니다.

## 이번 주에 찾은 것 (GenRank.com 2026-12-27 주 · 리콜 자료 2026-12-27 조회)
- AI 6곳이 **모두** 추천한 육아템 43개 중 **11개**는 2017년 이후 아이 관련 리콜 기록이 있는 브랜드입니다.
- 유모차·카시트: AI 5곳이 추천한 **Joolz Aer 2** — 2026-06-18 미국 CPSC가 *Aer2 유모차용 카시트 어댑터*(액세서리)를 리콜(낙상 위험). 유모차 본체는 대상이 아닙니다.
- 수유·이유: AI 6곳이 모두 추천한 **베이비브레짜** — 2026-11-05 CPSC *SuperFast Sterilizer Dryer*(젖병 소독기) 리콜(과열·화상 위험).
- 유아동 의류: AI 6곳이 모두 추천한 **탑텐키즈·아가방·뉴발란스키즈·에뜨와**에 국표원 안전성조사 리콜 기록(2019~2022, 유해물질·질식 등).
- 장난감: AI 6곳이 모두 추천한 **피셔프라이스** — CPSC 아이 관련 리콜 44건(최근 2025-04).
- 스킨케어·기저귀: 상위 10개 모두 2017년 이후 기록과 이름이 맞지 않음(이것도 그대로 표시).
- AI 답변이 인용한 출처 중 공공기관은 카테고리별 1~4%였습니다.

## 화면
- **첫 화면**: 한 줄 설명 + 이번 주 발견 1문장 + 카테고리 8개 카드(카드마다 그 카테고리의 핵심 발견). 읽지 않고 카드만 눌러도 됩니다.
- **카테고리 페이지** `/c/{key}/`: **먼저 확인할 것** 카드(리콜 기록 → AI 6곳이 다 말한 곳 → 한 번 더 볼 곳) → 상위 10개 목록. 브랜드마다 AI 6곳 언급률 칸(숫자 표시), 4주 순위(예: 4→3→2→2위), 안전 이력(펼치면 기록·원문 링크), **GenRank.com에서 보기**, 브랜드 정리 페이지, ＋ 후보. 데이터 블록마다 측정 주·집계 기간·안전 자료 기준일을 붙입니다.
- **브랜드 페이지** `/b/{slug}/` (79개): 순위, AI별 언급, 8주 순위표, 안전 이력 전체, GenRank.com 브랜드·카테고리 링크.
- **내 후보** `/list/`: 이 기기에 저장한 후보를 모아 보고, `?p=` 링크로 공유. 다음 주에 열면 "저장할 때 n위 → 지금 m위", 저장 뒤 새 리콜 기록을 표시합니다.
- 모든 페이지는 정적 HTML로 미리 만들어 첫 HTML에 순위·합의도·리콜 기록이 들어 있습니다. 페이지별 title·description·og:image(실제 문구로 만든 1200×630 PNG), `sitemap.xml`, `robots.txt`.
- 빈 결과·느린 응답(10초 타임아웃)·오류는 후보 페이지에서 안내와 다시 시도 버튼으로 처리합니다. 휴대폰 390px 기준으로 확인.

## 데이터
### GenRank.com API v2 (출처: GenRank.com)
| 화면 | 엔드포인트 |
|---|---|
| 카테고리 이름·형제 카테고리 | `GET /categories/{key}` |
| 순위·지난주 순위 | `GET /categories/{key}/rankings` |
| AI 서비스별 언급(4주) | `GET /categories/{key}/matrix` |
| 8주 순위 변화 | `GET /categories/{key}/history` |
| 인용 출처 | `GET /categories/{key}/citations` |
| AI 서비스 목록 | `GET /models` |
| 측정 완료 여부(갱신 판단) | `GET /runs` |

모든 요청에 `language=ko`. 키는 서버(스크립트)에서만 쓰고 저장소·브라우저에는 없습니다. 주 1회 약 42건(하루 100건·월 1,000건 한도 안), ETag/304, 분당 10건 이하.

### 안전 이력 자료 (개인 API 키 없이 쓸 수 있는 공식 자료만)
| 자료 | 범위 | 이용 조건 |
|---|---|---|
| 국가기술표준원 제품안전 **국내리콜정보** (공공데이터포털 파일데이터 [15040696](https://www.data.go.kr/data/15040696/fileData.do)) | 등록일 2019-10-22 ~ 2022-07-26, 881건 | 이용허락범위 제한 없음, 무료, 로그인 없이 내려받기 |
| 국가기술표준원 제품안전 **국외리콜정보** ([15040707](https://www.data.go.kr/data/15040707/fileData.do)) | 공표일 2019-10-01 ~ 2021-07-14, 2,566건 | 이용허락범위 제한 없음 |
| 미국 CPSC **Recalls API** ([안내](https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information)) | 전체 기간, 매주 조회 | 공개 API, 키 없음(미국 연방정부 공개 자료) |

두 국표원 CSV는 공공데이터포털 다운로드 버튼으로 받은 원본을 UTF-8로 바꿔 `data/safety/sources/`에 넣었습니다(포털이 스크립트 다운로드 주소를 주지 않음). 국표원 공개 파일이 2022-07에서 멈춰 있어, 그 뒤 국내 리콜은 화면에서 [소비자24 리콜정보](https://www.consumer.go.kr/)로 안내합니다.

**이름 맞추기 규칙** (`data/safety/brands.json`, `scripts/safety-match.mjs`): GenRank 항목 이름에서 브랜드를 찾고(예: "조이로 JR2"는 조이(Joie)가 아님), 국표원 자료는 브랜드명이 **정확히 같을 때**만(일부는 접두어, 예: 탑텐→탑텐키즈), CPSC는 제목과 URL·회사명 **양쪽에 단어 단위로** 브랜드가 있을 때만 같은 브랜드로 봅니다. 동명이인 회사(예: 운동기구 회사 Cybex International)는 제외 목록에 둡니다. 같은 회사의 다른 브랜드 기록은 "같은 회사 다른 브랜드", 아이 용품이 아닌 기록(예: 이케아 마늘 다지기)은 "아이 용품 아님"으로 따로 표시합니다. 일치하지 않으면 "일치 기록 없음"으로 정직하게 적습니다.

## 구조
```
scripts/fetch-data.mjs     GenRank.com API → data/ (먼저 /runs 확인, 새 주가 없으면 아무것도 안 받음)
scripts/fetch-safety.mjs   브랜드 사전 × 국표원 CSV × CPSC API → data/safety/safety.json
scripts/build.mjs          정적 페이지(홈, /c/*, /b/*, /list), data/site.json, sitemap.xml, robots.txt
scripts/make-assets.py     og/*.png 공유 그림, 제목용 글꼴 서브셋 (Pillow, fontTools)
scripts/refresh.sh         위 단계를 순서대로 + 테스트 (+ --push)
scripts/test-calc.mjs      계산·이름 맞추기·문구·빌드 결과 테스트
assets/app.js              후보 저장·공유 링크·읽는 법 (브라우저는 API를 부르지 않음)
```

## 갱신 (매주)
GenRank.com은 매주 일요일 측정합니다. **매주 월요일 아침(KST) 예약 작업(Hark)이 `scripts/refresh.sh --push`를 실행**해 `/runs`로 새 주 측정이 끝났는지 확인하고, 끝났으면 GenRank.com 데이터와 CPSC 리콜을 다시 받아 페이지를 다시 만들고 push합니다. push하면 GitHub Actions가 테스트 후 Pages에 배포합니다. 저장소에 `GENRANK_API_KEY` 시크릿을 넣으면 같은 갱신을 Actions 예약 실행(월 06:00 KST)이 직접 합니다.

## 실행
```bash
cp .env.example .env                 # GENRANK_API_KEY=grk_... (저장소에 올리지 않음)
export $(cat .env)
scripts/refresh.sh                   # 받기 → 대조 → 페이지 생성 → 테스트
python3 -m http.server 8000          # http://localhost:8000
node scripts/test-calc.mjs           # 테스트만
node scripts/fetch-data.mjs --only=products-baby-toys   # 일부 카테고리만 (분당 10건 한도에 맞춰 나눠 받기)
```

## 글꼴·라이선스
코드 MIT. 데이터는 GenRank.com 이용약관(출처 표기 "출처: GenRank.com", 지수 재배포 금지 — 카테고리별 상위 10개만 씀)을 따릅니다. 제목 글꼴은 Noto Sans KR(SIL OFL 1.1, `assets/fonts/OFL-NotoSansKR.txt`) 서브셋, 공유 그림 글자는 Pretendard(SIL OFL 1.1)로 그렸습니다. 이 서비스는 GenRank.com·국가기술표준원·CPSC가 운영하거나 보증하지 않습니다.

## AI 사용 고지
[AI_USAGE.md](AI_USAGE.md) 참고.
