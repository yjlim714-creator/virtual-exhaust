# 가상 배기음

OBD2 동글로 읽은 RPM에 맞춰 폰에서 배기음을 합성해 차 스피커로 내는 웹앱입니다.

- 앱 주소: https://yjlim714-creator.github.io/virtual-exhaust/
- 안드로이드 크롬에서 열어야 블루투스(BLE) 동글 연결이 됩니다.
- 동글 없이도 가속 패드로 가상 주행 소리를 들어볼 수 있습니다.

## 구성

`index.html` 한 파일에 화면, 소리 합성(`EngineDSP`), 가상 주행, 동글 연결이 모두 들어 있습니다. 빌드 과정은 없습니다.

## 실차 연결

1. BLE를 지원하는 ELM327 호환 동글을 OBD2 단자에 꽂고 시동을 겁니다.
2. 폰 소리를 차량 오디오로 연결합니다(지연을 줄이려면 AUX 유선).
3. 앱에서 "시동 걸기"와 "동글 연결"을 누릅니다.

실차 연결은 모의 동글로만 시험했고, 실제 동글과 차량에서는 아직 검증하지 않았습니다.

## 출처

엔진음 생성 방식(실린더별 흡기·배기 도파관 모델)은 DasEtwas의 [enginesound](https://github.com/DasEtwas/enginesound)를 바탕으로 옮긴 것입니다.
enginesound: Copyright (c) 2020 DasEtwas, MIT License.
