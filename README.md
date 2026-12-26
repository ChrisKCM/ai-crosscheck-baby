# 육아템 AI 크로스체크

**아기용품을 처음 사는 초보 부모가, ChatGPT·네이버 AI·Gemini 등에 물어본 추천이 서로 달라 헷갈릴 때 "AI 6곳 중 몇 곳이 같은 브랜드를 말했는지"를 한 화면에서 확인하는 웹 서비스입니다.**

지금은 부모가 AI 서비스를 하나씩 열어 같은 질문을 반복하고, 답을 메모장에 옮겨 비교합니다. 이 서비스는 GenRank.com이 매주 AI 서비스 6곳에 같은 질문을 던져 집계한 데이터를 겹쳐 보여 줘서, 그 비교를 몇 초로 줄이고 "6곳 모두 말하는 브랜드 / 일부 AI만(6곳 중 4곳 이하) 말하는 브랜드 / 이번 주 오른 브랜드 / AI가 근거로 삼은 출처 종류"를 구분해 줍니다. 후보를 저장해 두면 다음 주에 다시 열었을 때 저장한 뒤 순위가 어떻게 바뀌었는지 알려 줍니다.

> 순위는 **AI 답변에 자주 나온 순서**이지 품질·판매량·안전성 순위가 아닙니다. 화면에도 그렇게 적습니다.

## 화면
- **카테고리 칩**: 유아 가구·아기침대 / 베이비 모니터·안전용품 / 유아동 의류 / 베이비 스킨케어·목욕용품 (+ 같은 상위 카테고리의 형제 카테고리 자동 추가, 최대 8개)
- **한 줄 요약 + 숫자 3개**: AI 6곳 모두 언급 / 일부 AI만 언급(6곳 중 4곳 이하, 2곳 이상이 언급 안 함) / 지난주보다 상승. 요약 문장은 6곳 모두 언급한 브랜드 수와 순위 상위 3개를 함께 적습니다.
  - 기준을 4곳 이하로 잡은 이유: 2026-12-20 주 실제 데이터에서 상위 10개 브랜드는 모두 AI 3곳 이상이 언급했고, "3곳 이하"로 잡으면 8개 카테고리 중 5개가 0개였습니다. "4곳 이하"는 7개 카테고리에서 1개 이상을 구분합니다.
- **합의도 표**: 브랜드마다 AI 서비스 6칸(최근 4주 언급률, `/categories/{key}/matrix`), ●n/6 배지, 언급률 차이가 큰 경우 "AI마다 의견 갈림", 지난주 대비 ▲▼(`previous_rank`), 최근 8주 순위 스파크라인(`/history`)
- **AI는 무엇을 보고 답했을까**: 인용 출처 종류 비율(쇼핑몰·커뮤니티·언론…)과 상위 도메인(`/citations`), 비율에 따른 확인 팁
- **내 후보 리스트**: 이 기기(localStorage)에만 저장, 저장 당시 순위 대비 변화 표시
- 하단: 측정 주, 합의도 집계 기간, 방법론 버전, **출처: GenRank.com**
- 로딩 스켈레톤, 빈 결과, 네트워크 오류(다시 시도 버튼), 10초 타임아웃 처리. 휴대폰 390px 기준으로 확인.

## 쓰는 GenRank.com 데이터 (API v2)
| 화면 | 엔드포인트 |
|---|---|
| 카테고리 이름·형제 카테고리 | `GET /categories/{key}` |
| 순위·지난주 순위 | `GET /categories/{key}/rankings` |
| AI 서비스별 언급(합의도) | `GET /categories/{key}/matrix` |
| 8주 순위 변화 | `GET /categories/{key}/history` |
| 인용 출처 | `GET /categories/{key}/citations` |
| AI 서비스 목록·측정 상태 | `GET /models`, `GET /runs` |

순위 변화 + AI 서비스별 차이 + 출처, 세 갈래를 엮습니다.

## 구조 (API 키는 브라우저에 없음)
```
scripts/fetch-data.mjs   서버/Actions에서 키로 API를 읽어 data/에 주간 스냅샷 저장 (ETag·304, 분당 10건 이하로 간격 조절)
data/manifest.json       카테고리 목록·측정 주·AI 서비스 목록
data/categories/*.json   카테고리별 rankings·matrix·history·citations 묶음
index.html, assets/      정적 사이트 (GitHub Pages)
assets/calc.js           계산 함수(합의도·언급률·순위 변화·출처 비율) — scripts/test-calc.mjs로 테스트
.github/workflows/       매주 월요일 06:00 KST 데이터 갱신 + Pages 배포
```
API 호출량: 카테고리 8개 기준 주 1회 약 42건 (하루 100건·월 1,000건 한도 안). API 문서가 "브라우저에서 직접 부르지 말 것(CORS 없음, 키 노출)"이라고 하므로 이 구조를 택했습니다. 지수 전체가 아니라 육아 카테고리 몇 개의 상위 10개만 담습니다.

## 실행
```bash
# 1) 키 없이 화면 확인 (예시 데이터, 화면에 '예시 데이터' 배너가 뜸)
node scripts/make-mock.mjs
python3 -m http.server 8000   # http://localhost:8000

# 2) 실제 데이터
cp .env.example .env          # GENRANK_API_KEY=grk_... (저장소에 올리지 않음)
export $(cat .env) && node scripts/fetch-data.mjs
node scripts/test-calc.mjs
```
GitHub Pages: 저장소 Settings → Secrets → `GENRANK_API_KEY` 등록, Settings → Pages → Source "GitHub Actions". 워크플로가 매주 데이터를 받아 배포합니다(수동 실행도 가능).

## AI 사용 고지
[AI_USAGE.md](AI_USAGE.md) 참고. 요약: 기획·코드·문구 초안은 AI 코딩 도구(Hark)로 만들고, 만든 사람이 검토·수정했습니다.

## 라이선스
코드 MIT. 데이터는 GenRank.com 이용약관 3조(출처 표기 "출처: GenRank.com", 지수 재배포 금지)를 따릅니다. 이 서비스는 GenRank.com이 운영하거나 보증하지 않습니다.
