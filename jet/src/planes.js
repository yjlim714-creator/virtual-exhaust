// 기체 성능표. 각속도는 rad/s, 길이는 m. nose/tail/half는 충돌 판정, eye는 조종석 눈 위치(기체 좌표 y,z)
export const PLANES = [
  { id: 0, name: '레귤러', note: '균형 잡힌 쌍발 제트기.', roll: 2.7, pitch: .92, yaw: .32, turn: .4, spd: 1, boost: 1, nose: 9, tail: 8, half: 5.2, skim: 4.4, size: 1, tip: [6.8, -.06, 3.9], eye: [1.12, -5.5], back: 25, up: 6.4, eng: 0 },
  { id: 1, name: '레이저', note: '더 빠르고 급하게 꺾인다. 그만큼 실수할 틈도 없다.', roll: 3.7, pitch: 1.22, yaw: .4, turn: .52, spd: 1.1, boost: 1.15, nose: 8.6, tail: 7.8, half: 4.6, skim: 4.2, size: .9, tip: [5.75, 0, 4.4], eye: [1.16, -4.95], back: 22.5, up: 5.7, eng: 1 },
  { id: 2, name: '스턴트', note: '작고 느린 대신 공중제비가 된다. 롤과 루프로 점수를 번다.', roll: 5, pitch: 1.75, yaw: .9, turn: .55, spd: .62, boost: .9, nose: 3.4, tail: 3.2, half: 3.6, skim: 2.9, size: .46, tip: [4.35, -.12, .3], eye: [.62, .2], back: 11.5, up: 2.9, eng: 2, loop: true },
];
