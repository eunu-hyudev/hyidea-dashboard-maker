# HY IDEA DASHBOARD MAKER — 작업 노트 (HANDOFF)

> 최종 갱신: 2026-12-01 · 위치: `~/toys/dashboard-maker`
> 기능 사용법은 `README.md`, 이 문서는 **무엇을 왜 그렇게 만들었는지 + 이어서 작업할 때 알아야 할 것**.

---

## 0. 한 줄 요약
엑셀/CSV를 브라우저에서 열어 **개인정보 검사 → 차트 구성 → 집계값만 든 대시보드 HTML 내보내기**를 하는 단일 파일 앱.
서버 없음(더블클릭 실행), 원본 행 데이터는 PC 밖으로 나가지 않음. 라이브러리는 CDN(React 18, Recharts 2.12.7, SheetJS 0.18.5, Babel standalone, Tailwind CDN).

## 1. 구조
| 파일 | 역할 |
|---|---|
| `src/core.js` | 순수 로직(UMD: 브라우저 `window.DMCore`, node `require`). 개인정보 규칙·마스킹·집계·KPI·내보내기 점검 |
| `src/viewer.jsx` | 차트 렌더러 + 공통 부품(`window.DV`). **앱과 내보낸 HTML이 같은 코드를 씀** → 원본 데이터 의존 금지 |
| `src/app.jsx` | 앱 화면(업로드 → 개인정보 검사 → 대시보드 → 내보내기) |
| `build.py` | src 3개 + `resource/LOGO.svg`(data URI) → `index.html`. 내보내기 템플릿(`EXPORT_TEMPLATE`)에 core·viewer·로고 내장 |
| `index.html` | 빌드 결과물. **직접 수정 금지** — src 수정 후 `python3 build.py` |
| `tests/` | Playwright 브라우저 테스트 3종(e2e, charts, charts2) + 가짜 개인정보 샘플 생성기 |
| `sample/` | `샘플_학생현황_가짜개인정보.xlsx` (전부 가짜 값) |
| `resource/LOGO.svg` | 한양대·한양IDEA센터 로고(남색) |

테스트 실행 (playwright는 다른 프로젝트 것을 빌려 씀, `~` 대신 `$HOME`):
```bash
export PW=$HOME/toys/survey-gamified-next/node_modules/playwright
node tests/e2e.js && node tests/charts.js && node tests/charts2.js
```

## 2. 핵심 데이터 흐름
1. SheetJS로 읽기 → `guessHeaderRow`(앞 10행 중 문자열 셀 최다 행) → `aoaToRows`
2. `scanPII(columns, rows)` → 열마다 high/caution/none + 근거·마스킹 예시 → 사용자가 제외/마스킹/무시 선택 → `applyActions`
3. `profileColumns` → `autoCharts`(분류열 도넛/가로막대, 연도형 열 추이, 분류 2개면 히트맵)
4. 차트별 `aggregate(rows, cfg)` →
   - `{kind:"1d", items:[{name,value,count}]}` 또는
   - `{kind:"stack", rows:[{name,[cat]:v,__total}], cats}` (묶어 보기 / 여러 값 함께 보기 `multi`)
   - 공통: `rowCount`, `countSum`(검증: 합=행 수), `measure`, `valueCol`, `hidden`(숨긴 칸 수)
5. 내보내기: payload(제목·KPI·차트별 `res`·`colors`) → `exportCheck` 최종 점검 창 → 템플릿에 JSON 삽입 → 다운로드

차트 설정(cfg) 필드: `id,title,type,x,group,measure,measures[],valueCol,topN,sort,wide,colors{},measure2,valueCol2,sx,sy`
설정 저장 파일: `{version:1,title,note,charts,filters,kpis,actions}` — 다음 달 같은 양식 파일에 재사용.

## 3. 확정된 규칙·결정 (바꾸려면 사용자 확인)
- **개인정보**
  - 값 패턴 8종(`VALUE_PATTERNS`): 주민/외국인등록번호(날짜·성별자리 검증), 카드(Luhn), 휴대전화, 유선전화, 이메일, 계좌(10~14자리), 여권, 상세주소. 이름은 컬럼명 + "성씨+2~3자 한글" 비율.
  - 기본 조치: 높음=제외, 주의=마스킹.
  - 내보내기 전 **최종 점검 창 필수**(값 패턴·이름형 항목·'무시' 열 사용 여부). 의심 시 버튼이 "그래도 내보내기"(빨강).
  - 내보낸 HTML에도 core가 내장되어 **열 때마다 자동 재검사** → 상단 배지, "다시 검사"는 화면 글자까지.
- **소수 칸 보호**: 산점도는 분류별 평균만·3건 미만 분류 제외. 중앙값·최대·최소는 숫자 값 3건 미만 칸 숨김(`STAT_MIN_N=3`).
  (평균·합계는 아직 숨김 없음 — 적용 여부 사용자 결정 대기)
- **값(measure)**: 건수·합계·평균·중앙값·최대·최소. 평균 이후 4개는 더할 수 없으므로 누적·100%·총계·비율 표시 안 함(`additive()`).
- **여러 값 함께 보기**: 한 숫자 열의 통계 2개 이상을 색 계열로 나란히. 가능한 종류 막대·가로막대·선·레이더·표(`MULTI_TYPES`), 묶어 보기와 동시 사용 불가. 정렬은 맨 앞 값 기준.
- **차트 18종**, 종류 선택은 그룹(막대형 / 원형·비율 / 선·추이 / 분포·관계 / 표)으로 묶어 표시. 묶어 보기 필수 종류(`GROUP_TYPES`: 묶은막대·100%누적·히트맵), 묶어 보기 불가 종류(`NO_GROUP_TYPES`)는 칸 자체를 숨김.
- **옵션 화면 3줄**: ① 차트 종류·제목(+한 줄 설명) ② 무엇을 그릴까(항목·묶어 보기·값) ③ 어떻게 보여줄까(상위N·정렬·넓게). 칸 이름은 차트 모양에 맞춰 바뀜(`fieldNames(type)` in app.jsx).
- **색**: 범주 8색(채도 낮춤, 색약 구분 검증 통과: CVD ΔE≥8.6) + 보조 6색. 막대도 항목마다 다른 색 + 옅은 그라데이션(사용자 요청). 깔때기·원형막대·트리맵은 남색 농도. 파이 비율은 조각 바깥 + 지시선.
- **색 직접 변경**: 막대·조각·누적 구간·범례 클릭 → 색 창(18색·직접 고르기·기본 색으로). `chart.colors`에 저장 → 설정 파일·내보낸 HTML 반영. 내보낸 파일은 보기 전용(색 창 없음). 히트맵은 제외.
- **축 눈금**: 1만 이상은 "만", 1억 이상은 "억"으로 축약(툴팁·라벨은 전체 숫자).
- **이름**: 화면 제목 "HY IDEA DASHBOARD MAKER". 폴더명은 `dashboard-maker` 유지.
- **로고**: `resource/LOGO.svg`를 흰 배지 안에 표시(남색 로고라 남색 띠 위에서 안 보이므로).
- **알려진 경고(수용)**: 파레토·복합 차트는 이중 축 — 데이터 시각화 원칙상 비권장이나 사용자 요청으로 유지.

## 4. 2026-12-01 작업 이력 (요청 순서)
| # | 요청 | 결과 | 백업 |
|---|---|---|---|
| 1 | 로고 붙이기 · 파이 비율 바깥 · 차트 종류 확대 | 로고 내장, 바깥 비율+지시선, 9→18종 | `*.bak_1201b` |
| 2 | 종류 그룹화 · 색 세련되게 · 내보내기 개인정보 재확인 · 옵션 3줄+직관적 명칭 | optgroup, 8색 검증 팔레트, 최종 점검 창+내보낸 파일 배지, `fieldNames` | `*.bak_1201c` |
| 3 | 막대도 색 다르게 | 항목별 색 + 그라데이션 | `*.bak_1201d` |
| 4 | 값에 중앙값·최대·최소 | + 3건 미만 숨김, KPI 동일, 축 만·억 표기(잘림 버그 수정) | `*.bak_1201e` |
| 5 | 이름 변경 | HY IDEA DASHBOARD MAKER | — |
| 6 | 차트 클릭으로 색 변경 | 색 창, `colors` 저장·내보내기 반영 | `*.bak_1201f` |
| 7 | 여러 값 함께 보기 | `measures[]`, `res.multi` | `*.bak_1201g` |

(그 이전 1차 버전은 Slack 대화로 만든 것 — `*.bak_1201`)

## 5. 남은 일 / 미결
- [ ] 평균·합계에도 3건 미만 숨김 적용할지 (사용자 결정)
- [ ] 파레토·복합(이중 축) 유지 여부
- [ ] 망분리 PC용 오프라인판(라이브러리 내장)
- [ ] 다음 단계: **기초통계표 · 회귀/예측/분류 분석** 확장 → 검토안은 `~/toys/dashboard-maker-analytics/` (에이전트 '통계냥')

## 6. 주의
- `viewer.jsx`는 내보낸 파일에 텍스트 그대로 복사됨 → `</script` 문자열 금지(빌드가 검사), 원본 행 참조 금지.
- Recharts 애니메이션 중 스크린샷을 찍으면 막대가 한쪽에 몰려 보임 → 확인 캡처는 2~4초 대기 후.
- HWP처럼 `\\wsl` 경로 문제는 없음. 브라우저에서 `index.html` 직접 열기.
