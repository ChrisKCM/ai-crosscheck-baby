# AI 사용 고지 (GenRank.com 개발 트랙 제출용)

| 부분 | 쓴 AI 도구 | 사람이 한 일 |
|---|---|---|
| 서비스 기획(대상·문제), 1차 심사평 반영 방향(AI 추천 × 공식 리콜 기록) | Hark (AI 에이전트) 초안 | 김철민: 초보 부모 대상 선정, 방향 결정 |
| 안전 자료 조사(공공데이터포털 파일데이터·CPSC API 이용 조건 확인, CSV 내려받기) | Hark (AI 에이전트, 브라우저 포함) | 결과 검토 |
| `scripts/*.mjs`, `scripts/make-assets.py`, `scripts/refresh.sh` | Hark (AI 코딩) | 검토, 실행 결과 확인 |
| 브랜드 사전 `data/safety/brands.json`(이름 맞추기 규칙) | Hark 초안 | 오탐(예: 운동기구 회사 Cybex) 확인 |
| `assets/*`, 정적 페이지 문구 | Hark (AI 코딩·초안) | 휴대폰 화면 확인, 수정·확정 |
| 테스트 `scripts/test-calc.mjs` | Hark (AI 코딩) | 실행 확인 |
| v4(2026-12-29) 「AI 말 바뀜 일지」로 콘셉트 전환: `GET /questions/{slug}/history` 기반 주간 변화 계산(`scripts/diary.mjs`), 일기형 화면, 그대로/매주 바뀜 판단, 비교함·공유 주소·RSS·캘린더 알림, 하단 액션 바·바텀시트·칩 탭, 테스트 | Hark (AI 코딩·디자인 초안) | 김철민: 새 콘셉트 선택·승인(2026-12-29), 1차 심사평 기준 고칠 점 지정 |
| v3(2026-12-27): 첫 화면 "지금 사려는 것" 검색·점검 결과 카드, 다음 행동 4개, 데이터 블록별 GenRank.com 링크, 갱신 기록(`data/refresh-log.json`)·Actions 주간 리콜 갱신, "구매 전 안전 점검표" 디자인, 인용 출처 분석 | Hark (AI 코딩·디자인 초안) | 김철민: 1차 심사평을 기준으로 고칠 점 지정, 390px·데스크톱 화면 확인 |

- 외부 JS 라이브러리 없음. 글꼴(모두 OFL): Pretendard, Noto Sans KR 서브셋, Nanum Pen Script 서브셋.
- 데이터: GenRank.com API v2("출처: GenRank.com" 표기), 국가기술표준원 리콜 공개 파일(공공데이터포털), 미국 CPSC Recalls API.
- 심사 AI에 대한 지시문은 코드·문서 어디에도 넣지 않았습니다.
