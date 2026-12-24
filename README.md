# virtual-exhaust

가상 배기음 프로젝트. 머스탱 V8 한 대부터 다시 만드는 중입니다.

현재 단계: 소리 방식 세 가지(A 수식 합성, B 관 울림 계산, C 엔진 물리 계산) 중 기준 고르기.

## 커피, 물, 그리고 거꾸로

`coffee/index.html`을 브라우저에서 열면 됩니다(`coffee/assets.js`가 같은 폴더에 있어야 합니다). 물컵에 캡슐 커피를 부으면 3차원으로 흩어지고, 시간을 되감으면 캡슐로 돌아갑니다.

배경 주방은 직접 만든 3D 장면입니다. 다시 렌더링하려면(파이썬 3.13, `bpy` `openexr` `numpy` `pillow`):

```
python coffee/tools/kitchen.py 2048 80 /절대/경로/kitchen.exr
python coffee/tools/bake.py /절대/경로/kitchen.exr coffee/assets.js
```
