# 점검 스크립트

소리 자체가 좋은지는 사람이 들어야 알 수 있습니다. 이 스크립트들은 그 외의 것, 곧 앱이 오류 없이 돌고 값이 의도대로 움직이는지를 확인합니다.

```
node tests/levels.js   # 음색별 음량, 페달을 뗐을 때와 밟았을 때의 비율
node tests/pops.js     # 팝콘음이 배경음 대비 얼마나 큰지
node tests/punch.js    # 페달을 밟는 순간의 강약이 살아 있는지
node tests/hiss.js     # 시시거리는 고음 잡음이 얼마나 섞였는지
node tests/clip.js     # 출력이 한계에 눌려 잘리는지
node tests/app.js      # 브라우저: 시동 순서, 가상 주행, 소리 조절, 가짜 동글 연결
```

`app.js`는 Playwright와 Chromium이 필요합니다. 실제 동글과 실제 차에서의 동작은 여기서 확인하지 못합니다.
