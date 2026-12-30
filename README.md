# virtual-exhaust

차의 회전수를 읽어 폰에서 배기음을 만들어 내는 가상 배기음 웹앱입니다.
엔진을 계산으로 돌려 소리를 내며, 지금은 포드 코요테 5.0 V8과 람보르기니 6.5 V12 두 가지가 있습니다.
화면 위쪽의 엔진 이름을 누르면 엔진 선택 창이 열립니다.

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
| `src/thumbs/` | 엔진 선택 창에 쓰는 그림. 페이지의 3D 화면을 그대로 찍은 것 (`src/tests/shots.js`) |
| `src/build.js` | `node src/build.js` 로 `index.html` 을 다시 만듭니다 |
| `src/tests/` | 가짜 동글로 차량 연결을 시험하는 스크립트, 엔진별 토크·회전·소리 구성 확인 스크립트 |

## 엔진을 더할 때

1. `src/core.js` 의 `engines()` 에 엔진 수치(`coyoteDefaults()` 와 같은 꼴)를, `exhaustPresets()` 에 그 엔진의 배기 설정을 넣습니다.
2. `src/page.html` 의 `ENGINE_UI` 에 이름·기본 정보·배기 이름을, 3D 쪽 `VIEW` 에 모양(뱅크 각, 보어 간격, 흡기·배기 배치)을 넣습니다.
3. 페이지를 띄운 뒤 `node src/tests/shots.js <주소> src/thumbs` 로 선택 창 그림을 찍고 다시 빌드합니다.

## 알아 둘 점

- 엔진과 배기 이름(볼라 어택, 코르사 익스트림, 아크라포빅, 진타니 등)은 공개된 제원과 알려진 성격을 바탕으로 흉내 낸 설정이며, 해당 차나 제품의 녹음이 아닙니다.
- V12는 보어·스트로크·압축비·뱅크 각·점화 순서·회전 한계만 공개 제원이고, 캠·포트 유량·배기관 길이는 계산 토크와 출력이 공개 수치(720 N·m, 770마력) 근처에 오도록 잡은 추정값입니다.
- 배기관 안 연소의 속도·착화 온도 같은 상수는 추정값입니다.
- 실제 차와 실제 동글에서의 동작은 아직 확인 중입니다.

## 라이선스 고지

엔진 계산과 소리 가공은 [Engine Simulator](https://github.com/ange-yaghi/engine-sim)(MIT, © 2022 AngeTheGreat)를 옮긴 것이고,
3D는 three.js(MIT)로 그립니다. 전문은 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)에 있습니다.
