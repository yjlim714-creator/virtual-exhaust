import { height, pathD } from './terrain.js';
import { clamp, smooth } from './noise.js';
import { PLANES } from './planes.js';
// 비행 모델: 키는 '각도'가 아니라 '각속도'를 준다. 손을 떼면 그때의 기수와 기울기가 그대로 남는다.
//  chi 기수 방향(월드 기준), theta 기수 높낮이, bank 기울기(오른쪽 +)
//  기울이면 그쪽으로 천천히 선회하고, 기울인 채 당기면 급선회한다.
export const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const attitude = { chi: 0, theta: 0, bank: 0, wr: 0, wp: 0, wy: 0, turn: 0, cushion: 0, off: 0, ld: 1, go: 0, lp: 0, rl: 0, m: PLANES[0] };

export function steer(A, P, inp, dt) {
  const M = A.m, v = P.speed, ease = (now, want) => now + (want - now) * (1 - Math.exp(-dt * (Math.abs(want) < Math.abs(now) ? 16 : 9)));
  let ix = inp.x, iy = inp.y;
  if (inp.level) { ix = clamp(-wrap(A.bank) * 1.8 - A.wr * .12, -1, 1); iy = clamp(-A.theta * 3 * Math.cos(A.bank), -1, 1); }
  A.wr = ease(A.wr, ix * M.roll); A.wp = ease(A.wp, iy * M.pitch); A.wy = ease(A.wy, (inp.z || 0) * M.yaw);
  A.bank = wrap(A.bank + A.wr * dt);
  const S = Math.sin(A.bank), C = Math.cos(A.bank), cT = Math.cos(A.theta), sg = cT < 0 ? -1 : 1;
  A.turn = (A.wp * S + A.wy * C) * sg / Math.max(.5, Math.abs(cT)) + M.turn * S * cT; A.chi += A.turn * dt;
  let dT = A.wp * C - A.wy * S;
  if (M.loop) { // 공중제비: 수직을 넘어가면 손을 놓아도 끝까지 돌아 앞을 보게 한다
    if (Math.abs(dT) > .3 && Math.abs(A.theta) < 1.5) A.ld = Math.sign(dT);
    if (Math.abs(A.theta) > 1.5) A.go = A.ld; else if (A.go && (inp.level || A.theta * A.go > -.06 || (Math.abs(iy) > .25 && dT * A.go < 0))) A.go = 0;
    if (A.go && Math.abs(iy) < .25) dT = A.go * M.pitch * 1.1;
    A.lp = A.lp * dT < 0 ? 0 : (A.lp + dT * dt) * Math.exp(-dt * (Math.abs(dT) < .2 ? 3 : 0)); A.rl = A.rl * A.wr < 0 ? 0 : (A.rl + A.wr * dt) * Math.exp(-dt * (Math.abs(A.wr) < .4 ? 3 : 0));
  }
  A.theta += dT * dt; if (M.loop) A.theta = wrap(A.theta);

  // 세상이 앞으로만 이어지므로 되돌아가기·완전 수직은 부드럽게 막는다
  const course = Math.atan(pathD(P.s)), rel = wrap(A.chi - course);
  if (Math.abs(rel) > 1.05) A.chi -= (rel - Math.sign(rel) * 1.05) * Math.min(1, dt * 5);
  if (!M.loop && Math.abs(A.theta) > 1.05) A.theta -= (A.theta - Math.sign(A.theta) * 1.05) * Math.min(1, dt * 5);
  A.off = smooth(Math.abs(P.u), 250, 420); if (A.off > 0) A.chi += wrap(course - Math.sign(P.u) * .3 - A.chi) * A.off * Math.min(1, dt * 2.6);

  const g = Math.max(0, height(P.x, P.s)), h = P.y - g; if (h > 330 && A.theta > -.06 && Math.abs(A.theta) < 1.5) A.theta -= (A.theta + .06) * smooth(h, 330, 430) * Math.min(1, dt * 3);
  // 지면 효과: 얕은 각도로 내려오면 바닥 바로 위에서 떠받친다. 급강하는 받쳐 주지 못한다
  const cx = Math.sin(A.chi), cs = Math.cos(A.chi), ct = Math.cos(A.theta), L = 8 + v * .13, sl = (Math.max(0, height(P.x + cx * L, P.s + cs * L)) - g) / L, dive = Math.atan(sl) - A.theta;
  let vy = v * Math.sin(A.theta); A.cushion = 0;
  if (C * ct > .15 && ct > 0 && dive < DIVE && sl < .75) {
    const skim = M.skim + (M.half - .2) * Math.abs(S), min = -(h - skim) * 3.6 + clamp(sl, -.4, .75) * v; if (h < 60 && vy < min) { A.cushion = smooth(h, 24, 5); vy = h < skim + 12 ? min : Math.max(vy, min); A.theta += dive * A.cushion * Math.min(1, dt * (iy < -.2 ? 1 : 3.2)); }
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
