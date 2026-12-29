# virtual-exhaust

차의 회전수를 읽어 폰에서 V8 배기음을 만들어 내는 가상 배기음 웹앱입니다.
지금은 포드 코요테 5.0 V8 한 대를 엔진 계산으로 돌려 소리를 냅니다.

- 차량용 주소: https://yjlim714-creator.github.io/virtual-exhaust/
- 안드로이드 폰의 크롬으로 열고, 블루투스(BLE) OBD 동글을 연결하면 실제 차의 회전수와 페달 값을 따라 소리가 납니다.
- 동글 없이도 화면의 스로틀로 엔진을 돌려 볼 수 있습니다.

## 구성

| 파일 | 내용 |
|---|---|
| `index.html`, `three.min.js` | 배포되는 페이지 |
| `src/core.js` | 엔진 계산과 소리 가공 |
| `src/page.html` | 화면, 3D, 차량 연결(ELM327 명령) |
| `src/ir/` | 배기 응답 녹음 3개 |
| `src/build.js` | `node src/build.js` 로 `index.html` 을 다시 만듭니다 |
| `src/tests/` | 가짜 동글로 차량 연결을 시험하는 스크립트 |

## 알아 둘 점

- 배기 이름(순정, 볼라 어택, 코르사 익스트림)은 알려진 성격을 흉내 낸 설정이며 해당 제품의 녹음이 아닙니다.
- 배기관 안 연소의 속도·착화 온도 같은 상수는 추정값입니다.
- 실제 차와 실제 동글에서의 동작은 아직 확인 중입니다.

## 라이선스 고지

엔진 계산과 소리 가공은 [Engine Simulator](https://github.com/ange-yaghi/engine-sim)(MIT, © 2022 AngeTheGreat)를 옮긴 것이고,
3D는 three.js(MIT)로 그립니다. 전문은 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)에 있습니다.
