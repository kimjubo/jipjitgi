# 집짓기 설계실 — 공통 계약서 (모든 에이전트 필독)

목표: 대한민국에서 건축주가 스스로 집을 짓도록, 설계사무소가 하는 일(법규 검토→설계→도면→서류→물량→예산→공정→시공관리)을 최대한 대체하는 상세하고 친절한 웹앱. 사용자는 건축 초보. 결과물은 전문가가 봐도 부끄럽지 않은 수준.

## 구조
빌드 없음. 순수 ES 모듈. 프레임워크·외부 CDN 금지(three, jspdf는 vendor/에 있음. `import * as THREE from 'three'`). 번들/압축 금지, 읽히는 코드. 파일당 600줄 안팎, 넘으면 `js/<화면>/` 하위 모듈로 분리.
- `js/core/model.js` 집 모델+derive() · `store.js` 상태 · `ui.js` 부품(h, icon, btn, field, modal, toast, badge, note, segmented, pageHead, fmt, esc) · `files.js` saveFile/csv/copy. **먼저 이 네 파일을 읽어라.** core와 app.js, css/app.css는 수정 금지(버그를 찾으면 보고만).
- `js/views/<id>.js` : `export function mount(root, ctx)` → 정리함수 반환. ctx={store, project, derived, go(id)}. 모델이 바뀌면 `store.subscribe(fn)`로 다시 그림(정리함수에서 해제). `setExt` 도 subscribe를 부르니 입력 포커스를 날리지 않게 주의(자기 라벨 'ext:키'는 무시하는 식).
- `css/<id>.css` 자동 로드. 모든 선택자는 `.v-<id>` 로 시작. 색은 app.css 변수만 사용(라이트/다크 둘 다 읽혀야 함).
- 화면별 저장은 `store.ext(키, 기본값)` / `store.setExt(키, o=>{...}, 기본값)`.
- 자기에게 배정된 파일만 만들고 고친다. 다른 에이전트가 동시에 작업 중이다. 남의 모듈이 아직 없으면 `try{ await import() }catch{}`로 버티고 계약된 시그니처를 믿어라.

## 엔진 시그니처 (순수 함수, DOM 금지, node에서 테스트 가능)
- `js/engine/rules.js` `checkRules(project, d)` → `[{id, group, title, status:'ok'|'warn'|'fail'|'info', value, limit, why, fix, law}]` ; `ZONES` = {용도지역:{bcr, far, note}} ; `permitPath(project,d)` → {type:'건축신고'|'건축허가', reasons:[], needArchitect:true, supervision:'...', selfBuild:{ok, why}, steps:[...]}
- `js/engine/boq.js` `computeBOQ(project, d)` → `[{id, stage, group, name, spec, unit, qty, waste, orderQty, orderUnit, price, amount, labor, laborAmount, lead, where, tip, formula}]` ; price=자재 단가(원/orderUnit 부가세 별도), amount=자재 합, labor=시공 인건비 단가(원/unit), lead=주문 후 도착 일수, where=구매처 종류, formula=수량 산출 근거 문자열. stage는 아래 STAGES id. id는 고정 문자열(재계산해도 같아야 함). store.ext('materials').prices[id] 가 있으면 화면에서 단가를 덮어씀: `applyPrices(boq, prices)` 도 export.
- `js/engine/cost.js` `computeCost(project, d, boq)` → {groups:[{id,name,amount,items:[{name,amount,basis}]}], direct, indirect, taxes, total, contingency, perPyeong, land}
- `js/engine/schedule.js` `computeSchedule(project, d, opts?)` → `[{id, stage, name, days, start:Date, end:Date, deps:[id], who, weather, hold(검측 필요 여부), critical, tip}]`
- `js/engine/structure.js` `checkStructure(project,d)` → rules와 같은 형식의 배열 + `members(project,d)` → {joist, rafter, header:[], footing...} ; `js/engine/energy.js` `uValue(layers, kind)`, `checkEnergy(project,d)` → 같은 배열, `heatLoad(project,d)`
- `js/data/stages.js` `STAGES` = [{id,name,...}] id 고정: 'prep','permit','site','foundation','frame','roof','window','mep','insul','exterior','interior','finish','civil','approval'
- `js/data/templates.js` `TEMPLATES` = [{id,name,desc,tags,house}] ; house는 defaultProject().house 와 같은 형태
- `js/drawings/index.js` `allSheets(project,d)` → `[{id, no:'A-101', title, scale:'1:50', w:420, h:297, svg:'<svg …>'}]` (A3 가로, viewBox 단위 mm). 하위: `frame.js`(도곽·표제란·치수선·해칭 공용), `site.js`, `plans.js`, `elevations.js`, `sections.js`, `structure.js`, `mep.js`, `details.js`, `schedules.js` 각각 `sheets(project,d)` 를 export.
- `js/data/laws.js` `LAWS` = [{id, law, article, title, text(원문), kid(12살 설명), url, asOf, verified:true|false, tags}]

## 말투
화면 문구는 전부 짧은 반말/명사형("기초부터 확인해", "면적 초과. 방을 줄여"). 존댓말 금지. 단, 관공서 서류·계약서 본문은 공식 문체. 전문용어는 첫 등장 때 쉬운 말 괄호. 무게·크기는 감 오는 비교(예: 800kg=성인 10명). 이모지 금지.

## 정직
- 법: 신축 주택은 건축신고 대상이어도 원칙적으로 건축사가 설계도서를 작성해야 한다(건축법 제23조, 표준설계도서 등 예외). 앱은 '건축사에게 넘길 수준까지 만들고 비용·시간을 줄이는' 도구임을 해당 화면에서 분명히 한 번 말해라. 구조·전기·가스·소방·정화조처럼 자격자가 해야 하는 일은 표시.
- 모르는 숫자는 지어내지 말고 '기준값, 확인 필요'로 표시. 단가는 2026년 추정 범위의 대표값이고 수정 가능해야 함. 법 조문 원문은 확인한 것만 verified:true. 확인 못하면 요약으로 쓰고 verified:false.
- 후기·자격·실적 날조 금지.

## 디자인
회녹색 바탕+흰 종이 면+진초록 강조색(Jubonote 색). 색은 css/app.css 변수만 쓰고 분홍·파랑을 새로 넣지 마라. 도구 화면은 작업물이 화면의 주인공, 제목은 작게. 금지: 카드 왼쪽 강조선, 01/02/03 번호 장식, 이모지, 대문자 자간 라벨, 보라 그라데이션, 모든 걸 테두리 상자에 넣기. 본문 16px, 최소 13px. 터치 44px. 360px 폭에서 가로 넘침 0. 표는 `.scroll` 안에.
샌드박스 제약: alert/confirm/prompt/window.print/window.open/외부 fetch 금지. 다운로드는 files.js saveFile만. 사용자·AI 문자열은 textContent 또는 esc().
SVG 도면은 종이라서 항상 흰 바탕 검은 선.

## 검증
`node --check`, 엔진은 `node`로 기본 프로젝트+2층+L자 사례를 돌려 숫자를 손계산과 대조. 화면은 `node test/shot.mjs <id> 1280` 와 `390` 으로 찍고 **PNG를 Read로 직접 보고** 고쳐라(콘솔 오류 0, 넘침 0). 다크도 1회. 브라우저 동시 실행이 많으니 촬영은 필요한 만큼만.
최종 답은 짧게: 만든 파일, 다른 모듈에 알릴 점, 남은 문제.

- 예외 하나: `js/place/*`(실제 땅에 세우기)는 카카오 지도 SDK와 오버추어 건물 자료(`js/place/around.js`, PMTiles를 필요한 만큼만 읽음)를 부른다. `blocks.js`는 건물 생김새, `stage.js`의 `photoRoofs()`는 위성사진을 지붕 높이로 올린다. 읽기 시험은 `test/around.mjs`(`LIVE=1`이면 서버까지). 막힌 곳에서는 안내만 보인다. 시험은 `test/place.mjs`.

## 건물 종류·세대 (2027-01)
- `project.house.use` = `js/data/uses.js` USES 열쇠(house·duplex·multi·villa·shophouse·shopvilla·shop). `useOf(p)`, `useId(p)`, `isComplex(p)`. 옛 파일에는 없을 수 있으니 항상 이 함수로 읽는다.
- 세대는 저장하지 않는다. `js/core/units.js` `unitsOf(d)` 가 평면에서 집·가게·공용으로 나눈다. 경계는 현관문·유리문. 공용 계단·엘리베이터는 방 종류 `core`(공용 복도)에 오픈으로 잇는다. 집 안 계단은 그 집 것.
- 필로티 주차는 방이 아니다. 1층이 2층보다 작아 빈 자리가 `pilotiOf(d, unionRects)`. 연면적에 안 들어간다.
- 방 종류 shop(가게)·office(사무실)·core(공용 복도), 문 종류 '유리문'(가게 출입문)이 새로 생겼다.
- use 가 house 이면 모든 결과가 예전과 똑같아야 한다.
