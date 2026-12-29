// A stand-in for a Bluetooth OBD dongle in a car, for browser tests: it answers ELM327 commands over fake Bluetooth channels.
// It is injected into the page before load. window.FAKE holds the options and lets a test pull the plug or switch the key off.
(() => {
  const F = window.FAKE = Object.assign({ multi: true, one: true, pids: [0x04, 0x0C, 0x0D, 0x11, 0x49], delay: 28, deadFirst: true, name: 'vLinker MC-IOS', keyOff: false, asked: null, writes: 0 }, window.FAKE_OPTS || {});
  const t0 = performance.now();
  // the "car": idle, a pull to 4,300 rpm with the pedal at 60%, lift, back to idle; repeats every 14 s
  F.car = () => {
    const t = ((performance.now() - t0) / 1000) % 14;
    let rpm = 780 + 10 * Math.sin(t * 7), ped = 0;
    if (t >= 5 && t < 7) { rpm = 780 + (t - 5) * 1760; ped = 0.6; }
    else if (t >= 7 && t < 8) { rpm = 4300; ped = 0.6; }
    else if (t >= 8 && t < 11.5) { rpm = Math.max(780, 4300 - (t - 8) * 1000); }
    return { rpm, ped };
  };
  const hex = (v, n) => v.toString(16).toUpperCase().padStart(n, '0');
  const bitmap = base => { let v = 0; for (const p of F.pids.concat([0x20, 0x40])) if (p > base && p <= base + 32) v += 2 ** (32 - (p - base)); return hex(v, 8); };
  const value = pid => {
    const c = F.car();
    if (pid === 0x0C) return hex(Math.round(c.rpm * 4), 4);
    if (pid === 0x0D) return hex(Math.round(c.rpm / 60), 2);
    if (pid === 0x49) return hex(Math.round((16 + c.ped * 62) * 2.55), 2);     // pedal sensor: 16% released, 78% floored
    if (pid === 0x11) return hex(Math.round((13 + c.ped * 70) * 2.55), 2);     // throttle plate
    if (pid === 0x04) return hex(Math.round((22 + c.ped * 70) * 2.55), 2);
    return null;
  };
  let echo = true, spaces = true, searched = false;
  function answer(cmd) {
    cmd = cmd.trim().toUpperCase().replace(/\s/g, '');
    let body;
    if (cmd === 'ATZ') { echo = true; spaces = true; body = 'ELM327 v2.2'; }
    else if (cmd === 'ATI') body = 'vLinker MC v2.2';
    else if (cmd === 'ATE0') { echo = false; body = 'OK'; }
    else if (cmd === 'ATS0') { spaces = false; body = 'OK'; }
    else if (cmd === 'ATRV') body = '14.1V';
    else if (cmd === 'ATDPN') body = 'A6';
    else if (/^AT/.test(cmd)) body = 'OK';
    else if (F.keyOff) body = searched ? 'NO DATA' : 'SEARCHING...\rUNABLE TO CONNECT';
    else if (/^01[0-9A-F]+$/.test(cmd)) {
      let rest = cmd.slice(2), count = false;
      if (rest.length % 2) { if (!F.one) return '?'; count = true; rest = rest.slice(0, -1); }
      const ps = rest.match(/../g).map(x => parseInt(x, 16));
      if (ps.length > 1 && !F.multi) return 'NO DATA';
      let line = '41';
      for (const p of ps) {
        if (p === 0x00 || p === 0x20 || p === 0x40) line += hex(p, 2) + bitmap(p);
        else if (F.pids.includes(p) && value(p)) line += hex(p, 2) + value(p);
        else return 'NO DATA';
      }
      const sp = x => (spaces ? x.match(/../g).join(' ') + ' ' : x);
      body = sp(line);
      if (ps[0] === 0x00) { body = (searched ? '' : 'SEARCHING...\r') + body + '\r' + sp('4100' + '80000000'); searched = true; }   // a second control unit answers too
      else if (!count && ps[0] === 0x0C) body += '\r' + sp(line);
    } else body = '?';
    return (echo ? cmd + '\r' : '') + body;
  }
  const listeners = { dis: [] };
  function makeChar(uuid, props, live) {
    const subs = [];
    const ch = { uuid, properties: Object.assign({ notify: false, indicate: false, write: false, writeWithoutResponse: false }, props),
      addEventListener: (n, f) => subs.push(f), removeEventListener: (n, f) => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); },
      startNotifications: async () => ch, stopNotifications: async () => ch, emit: null };
    ch.emit = text => { for (let i = 0; i < text.length; i += 20) { const part = text.slice(i, i + 20), dv = new DataView(new TextEncoder().encode(part).buffer); setTimeout(() => subs.slice().forEach(f => f({ target: { value: dv } })), 3 * (i / 20)); } };
    return ch;
  }
  function service(uuid, chars) { return { uuid, getCharacteristics: async () => chars }; }
  const gatt = { connected: false };
  function build() {
    const rx = makeChar('00002af0-0000-1000-8000-00805f9b34fb', { notify: true });
    const tx = makeChar('00002af1-0000-1000-8000-00805f9b34fb', { write: true, writeWithoutResponse: true });
    const send = async data => {
      if (!gatt.connected) throw new DOMException('GATT Server is disconnected.', 'NetworkError');
      F.writes++;
      const cmd = new TextDecoder().decode(data);
      const wait = /^0100/.test(cmd.trim()) && !searched ? 900 : /^ATZ/i.test(cmd.trim()) ? 700 : F.delay + Math.random() * 14;
      setTimeout(() => { if (gatt.connected) rx.emit(answer(cmd) + '\r\r>'); }, wait);
    };
    tx.writeValueWithoutResponse = send; tx.writeValueWithResponse = send; tx.writeValue = send;
    const dead = makeChar('0000fff1-0000-1000-8000-00805f9b34fb', { notify: true, write: true });
    dead.writeValueWithResponse = dead.writeValue = async () => {};
    const list = [service('000018f0-0000-1000-8000-00805f9b34fb', [rx, tx])];
    if (F.deadFirst) list.unshift(service('0000fff0-0000-1000-8000-00805f9b34fb', [dead]));
    return list;
  }
  gatt.connect = async () => { if (F.noReconnect) throw new DOMException('Connection attempt failed.', 'NetworkError'); await new Promise(r => setTimeout(r, 120)); gatt.connected = true; echo = true; spaces = true; return gatt; };
  gatt.disconnect = () => { if (gatt.connected) { gatt.connected = false; listeners.dis.slice().forEach(f => f({})); } };
  gatt.getPrimaryServices = async () => build();
  const dev = { name: F.name, gatt, addEventListener: (n, f) => { if (n === 'gattserverdisconnected') listeners.dis.push(f); } };
  F.unplug = () => gatt.disconnect();
  if (!F.none) Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async o => { F.asked = o; if (F.cancel) throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'); return dev; } } });
  else Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: undefined });
})();
