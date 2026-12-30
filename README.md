# virtual-exhaust

가상 배기음 프로젝트. 머스탱 V8 한 대부터 다시 만드는 중입니다.

현재 단계: 소리 방식 세 가지(A 수식 합성, B 관 울림 계산, C 엔진 물리 계산) 중 기준 고르기.

## race/ — ZERO LINE (제로 라인, 자동차 게임)

자동 가속하는 차로 왕복 4차선의 차들을 피해 최대한 멀리 가는 3인칭 게임입니다. 주제는 그래픽의 발전입니다. 속도가 오를수록 낙서 → 연필 스케치 → 색칠 → 팝아트 → 8비트 → 16비트 → 초기 3D → 애니 → HD 3D → 실사 → 4K → 리얼로 올라갑니다.

- 차, 공사 막이, 고깔, 길가에 부딪치면 속도를 잃고 그만큼 그래픽도 내려갑니다. 남은 속도가 32km/h 아래로 떨어질 충돌이면 끝납니다.
- 10초 동안 안 부딪치면 속도가 1.3배가 되고, 부딪치면 사라집니다.
- 4K와 리얼 단계는 PC에서 긴 변 3840픽셀, 휴대폰에서 화면 원래 해상도로 그리고, 기기가 버거우면 해상도를 스스로 낮춥니다.
- 조작: 좌우로 밀기 또는 기울이기로 조향, 가만히 누르면 브레이크. 키보드는 방향키와 스페이스, P는 일시정지.
- 실행: `python3 -m http.server` 후 `/race/` 열기. 빌드 과정은 없습니다. 휴대폰 기울기는 https에서만 됩니다.
- 난이도와 단계별 속도는 `race/game.js` 위쪽의 조정값, 화풍은 `race/shaders.js`, 거리는 `race/world.js`, 간판·사람·신호등·육교 같은 거리 소품은 `race/street.js`, 정밀 차량은 `race/cars.js`, 거리에 따라 모델을 성기게 바꾸는 일은 `race/lod.js`, 해상도 자동 조절은 `race/game.js`의 `adapt`에 있습니다.
- 엔진 소리는 이 저장소의 V8 물리 계산 합성기(C)를 씁니다. 3D 라이브러리는 three.js r170(MIT), 픽셀 글꼴은 Galmuri(OFL)입니다.
- 글꼴은 Nanum Pen Script와 Black Han Sans(OFL)를 `race/fonts/`에 넣어 인터넷 없이도 그려집니다.

## android/ — 플레이 스토어용 앱

`race/`를 통째로 담아 보여 주는 앱입니다. 인터넷 권한이 없습니다. 등록 문구와 그림은 `store/`에 있습니다.

- 빌드: `cd android && gradle bundleRelease` → `app/build/outputs/bundle/release/app-release.aab`
- 서명: `android/keystore.properties`에 storeFile, storePassword, keyAlias, keyPassword를 적습니다. 키와 비밀번호는 저장소에 올리지 않습니다.
- 업데이트를 올릴 때마다 `android/app/build.gradle`의 `versionCode`를 1씩 올립니다.
