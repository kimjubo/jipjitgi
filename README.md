# 집짓기 설계실

대한민국에서 건축주가 직접 집을 짓도록 돕는 웹앱.

**바로 쓰기: https://kimjubo.github.io/jipjitgi/**

집 하나를 그리면 법규 검토, 도면, 3D, 구조·단열 검토, 서류 초안, 자재 목록, 예산, 공정표가 같이 따라온다. 시공 매뉴얼과 현장 일지도 들어 있다.

## 꼭 알아 둘 것

- 건축사를 대신하지 못한다. 새로 짓는 살림집은 신고 대상이어도 설계는 건축사가 해야 한다(건축법 제23조). 이 앱은 건축사에게 줄 자료를 잘 준비하게 돕는 도구다.
- 구조 검토는 어림 계산이다. 구조계산서가 아니다.
- 법 조문 68개는 2026-12-30에 국가법령정보센터 현행 전문과 대조했다. 시·군 조례는 들어 있지 않다.
- 자재 단가는 대부분 추정값이다. 견적을 받아 고쳐 써야 한다.

## 저장

입력한 내용은 지금 쓰는 브라우저에만 저장된다. 다른 기기로 옮기려면 프로젝트 파일로 내보내서 불러오면 된다. AI 상담은 claude.ai 안에서만 된다.

## 돌려 보기

빌드 과정이 없다. 폴더에서 `python3 -m http.server`를 켜고 브라우저로 연다.

`실제 땅에 세우기` 화면만 카카오 지도 서버를 부른다. 주소를 찾으면 그 주소가 카카오로 간다. 지도 열쇠(`js/place/kakao.js`)는 `kimjubo.github.io`에서만 듣는 공개용 JavaScript 키라, 다른 주소에 올리려면 카카오 개발자 사이트에서 자기 키를 받아 바꿔 넣어야 한다.

검사는 `node test/model.mjs`처럼 하나씩 돌린다. 화면 검사(`plan-ui`, `persist`, `shot`)에는 Playwright가 필요하다. `consistency`는 `0/8`부터 `7/8`까지 나눠 돌릴 수 있다. 코드 규칙은 `CONTRACT.md`에 있다.

## 같이 쓴 것

- [three.js](https://threejs.org) (MIT, `vendor/three.LICENSE.txt`)
- [jsPDF](https://github.com/parallax/jsPDF) (MIT, `vendor/jspdf.LICENSE.txt`)

## 라이선스

MIT. 자세한 내용은 [LICENSE](LICENSE)에 있다.
