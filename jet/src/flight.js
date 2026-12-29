import { height, pathD } from './terrain.js';
import { clamp, smooth } from './noise.js';
// 비행 모델: 키는 '각도'가 아니라 '각속도'를 준다. 손을 떼면 그때의 기수와 기울기가 그대로 남는다.
//  chi 기수 방향(월드 기준), theta 기수 높낮이, bank 기울기(오른쪽 +)
//  기울이면 그쪽으로 천천히 선회하고, 기울인 채 당기면 급선회한다.
export const ROLL = 2.7, PITCH = .92, YAW = .32, TURN = .4;
export const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const attitude = { chi: 0, theta: 0, bank: 0, wr: 0, wp: 0, wy: 0, turn: 0, cushion: 0, off: 0 };

export function steer(A, P, inp, dt) {
  const v = P.speed, ease = (now, want) => now + (want - now) * (1 - Math.exp(-dt * (Math.abs(want) < Math.abs(now) ? 16 : 9)));
  let ix = inp.x, iy = inp.y;
  if (inp.level) { ix = clamp(-wrap(A.bank) * 1.8 - A.wr * .12, -1, 1); iy = clamp(-A.theta * 3 * Math.cos(A.bank), -1, 1); }
  A.wr = ease(A.wr, ix * ROLL); A.wp = ease(A.wp, iy * PITCH); A.wy = ease(A.wy, (inp.z || 0) * YAW);
  A.bank = wrap(A.bank + A.wr * dt);
  const S = Math.sin(A.bank), C = Math.cos(A.bank), k = 1 / Math.max(.5, Math.cos(A.theta));
  A.turn = (A.wp * S + A.wy * C) * k + TURN * S; A.chi += A.turn * dt; A.theta += (A.wp * C - A.wy * S) * dt;

  // 세상이 앞으로만 이어지므로 되돌아가기·완전 수직은 부드럽게 막는다
  const course = Math.atan(pathD(P.s)), rel = wrap(A.chi - course);
  if (Math.abs(rel) > 1.05) A.chi -= (rel - Math.sign(rel) * 1.05) * Math.min(1, dt * 5);
  if (Math.abs(A.theta) > 1.05) A.theta -= (A.theta - Math.sign(A.theta) * 1.05) * Math.min(1, dt * 5);
  A.off = smooth(Math.abs(P.u), 250, 420); if (A.off > 0) A.chi += wrap(course - Math.sign(P.u) * .3 - A.chi) * A.off * Math.min(1, dt * 2.6);

  const g = Math.max(0, height(P.x, P.s)), h = P.y - g; if (h > 330 && A.theta > -.06) A.theta -= (A.theta + .06) * smooth(h, 330, 430) * Math.min(1, dt * 3);
  // 지면 효과: 얕은 각도로 내려오면 바닥 바로 위에서 떠받친다. 급강하는 받쳐 주지 못한다
  const cx = Math.sin(A.chi), cs = Math.cos(A.chi), ct = Math.cos(A.theta), L = 8 + v * .13, sl = (Math.max(0, height(P.x + cx * L, P.s + cs * L)) - g) / L, dive = Math.atan(sl) - A.theta;
  let vy = v * Math.sin(A.theta); A.cushion = 0;
  if (C > .15 && dive < DIVE && sl < .75) {
    const skim = 4.4 + 5 * Math.abs(S), min = -(h - skim) * 3.6 + clamp(sl, -.4, .75) * v; if (h < 60 && vy < min) { A.cushion = smooth(h, 24, 5); vy = h < skim + 12 ? min : Math.max(vy, min); A.theta += dive * A.cushion * Math.min(1, dt * (iy < -.2 ? 1 : 3.2)); }
  }
  return { vx: v * cx * ct, vs: v * cs * ct, vy };
}
export const DIVE = .36;
export const slopeAlong = (A, x, s) => { const c = Math.sin(A.chi), n = Math.cos(A.chi); return (Math.max(0, height(x + c * 14, s + n * 14)) - Math.max(0, height(x, s))) / 14; };
// 기체 좌표(오른쪽 a, 위 h, 앞 f)를 월드로 옮기는 축
export function axes(A) {
  const c = Math.cos(A.chi), n = Math.sin(A.chi), t = Math.cos(A.theta), q = Math.sin(A.theta), C = Math.cos(A.bank), S = Math.sin(A.bank), u = [-n * q, t, -c * q], r = [c, 0, -n];
  return { f: [n * t, q, c * t], r: r.map((v, i) => v * C - u[i] * S), u: u.map((v, i) => v * C + r[i] * S) };
}
