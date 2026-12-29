import * as THREE from 'three';
import { zoneAt, zoneStart, zoneType, zoneLoop } from './terrain.js';
// 구간별 시간대와 빛. [첫 바퀴, 두 번째 바퀴]를 번갈아 쓴다
const P = (el, az, sun, zen, hor, glow, fog, night, stars, cloud, ex) => ({ el, az, sun, zen, hor, glow, fog, night, stars, cloud, ex });
const PAL = [
  [P(17, 24, [4.3, 3.0, 1.85], [.085, .2, .47], [.5, .52, .58], [.8, .46, .22], .00017, 0, 0, .55, .94),
   P(36, 20, [.3, .44, .78], [.007, .017, .05], [.035, .075, .13], [.05, .08, .13], .0002, .8, 1, .25, 1.45)],
  [P(27, -20, [4.4, 3.9, 3.1], [.045, .17, .5], [.42, .6, .78], [.62, .52, .38], .00015, 0, 0, .5, .85),
   P(5, 10, [4.2, 1.7, .6], [.075, .11, .3], [.95, .45, .24], [1.7, .62, .16], .00019, .35, 0, .8, .9)],
  [P(6, 15, [4.1, 1.75, .72], [.065, .085, .25], [.72, .34, .25], [1.1, .42, .16], .00021, .8, .1, .6, 1.02),
   P(30, -30, [.3, .42, .75], [.008, .012, .035], [.07, .055, .12], [.04, .05, .1], .00021, 1.1, .6, .4, 1.15)],
  [P(21, -27, [4.8, 3.35, 1.9], [.11, .23, .45], [.78, .52, .32], [.75, .42, .18], .00023, 0, 0, .2, .74),
   P(7, 26, [3.7, 1.7, .95], [.09, .1, .27], [.72, .36, .36], [1.4, .5, .3], .00022, .2, .3, .55, 1)],
];
const dir = p => { const e = p.el * Math.PI / 180, a = p.az * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
for (const z of PAL) for (const p of z) p.dir = dir(p);
// s 지점의 해 방향. 지형 그림자를 미리 구울 때도 같은 값을 쓴다
export function sunAt(s, out = new THREE.Vector3()) { const [A, B, t] = blend(s); return out.copy(A.dir).lerp(B.dir, t).normalize(); }
function blend(s) {
  const i = zoneAt(s), e = zoneStart(i + 1), b = zoneStart(i), W = 1100; let j = i, t = 0;
  const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  if (e - s < W) { j = i + 1; t = sm((s - e + W) / (2 * W)); } else if (i > 0 && s - b < W) { j = i - 1; t = 1 - sm((s - b + W) / (2 * W)); }
  const get = k => PAL[zoneType(k)][zoneLoop(k) % 2]; return [get(i), get(j), t];
}
export function applySky(U, s) {
  const [A, B, t] = blend(s), m = (a, b) => a + (b - a) * t, V = (u, k) => u.value.set(m(A[k][0], B[k][0]), m(A[k][1], B[k][1]), m(A[k][2], B[k][2]));
  U.uSun.value.copy(A.dir).lerp(B.dir, t).normalize(); V(U.uSunCol, 'sun'); V(U.uZen, 'zen'); V(U.uHor, 'hor'); V(U.uGlow, 'glow');
  const z = U.uZen.value, h = U.uHor.value, c = U.uSunCol.value; U.uAmbS.value.set(z.x * .75 + h.x * .36, z.y * .75 + h.y * .36, z.z * .75 + h.z * .36); U.uAmbG.value.set(h.x * .16 + c.x * .035, h.y * .15 + c.y * .03, h.z * .13 + c.z * .025);
  U.uFog.value = m(A.fog, B.fog); U.uNight.value = m(A.night, B.night); U.uStars.value = m(A.stars, B.stars); U.uCloud.value = m(A.cloud, B.cloud);
  return m(A.ex, B.ex);
}
