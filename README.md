# virtual-exhaust

가상 배기음 프로젝트. 머스탱 V8 한 대부터 다시 만드는 중입니다.

현재 단계: 소리 방식 세 가지(A 수식 합성, B 관 울림 계산, C 엔진 물리 계산) 중 기준 고르기.

## 커피, 물, 그리고 거꾸로

`coffee/index.html`을 브라우저에서 열면 됩니다(`coffee/assets.js`가 같은 폴더에 있어야 합니다). 물컵에 캡슐 커피를 부으면 3차원으로 흩어지고, 시간을 되감으면 캡슐로 돌아갑니다.

커피는 점이 아니라 이어진 얇은 막으로 그립니다. 막이 늘어나면 옅어지고 접히면 진해지며, 튄 방울이 제각기 가는 갈래를 만듭니다. 오래 섞여 계산 격자보다 가늘어진 커피의 결은 계산이 아니라 매끄러운 접힘으로 흉내 낸 것입니다.

배경 주방은 직접 만든 3D 장면입니다. 다시 렌더링하려면(파이썬 3.13, `bpy` `openexr` `numpy` `pillow`):

```
python coffee/tools/kitchen.py 2048 80 /절대/경로/kitchen.exr
python coffee/tools/bake.py /절대/경로/kitchen.exr coffee/assets.js
```

### 미리 렌더링한 시험판

`coffee/film/`은 같은 장면을 고해상도로 미리 계산해 영상으로 만든 시험판입니다(시점과 붓는 위치 고정, 되감기와 속도 조절 가능). `coffee/film/tools/`에 유체 계산(`sim.py`), 배경 렌더링(`plate.py`), 합성(`comp.py`)이 있습니다.
