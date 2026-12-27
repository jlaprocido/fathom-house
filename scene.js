// The three decks. Each room is painted once per size, then light, water and drifting things are added every frame.
const Scene = (() => {
  const TAU = Math.PI * 2;
  let still = null, key = '';
  const SKY = [['#1b5a66', '#0c313a', '#061519'], ['#5a2e25', '#2c1714', '#0d0909'], ['#1d3a34', '#0d1b1b', '#040808']];
  const LIGHT = ['#a8f0e2', '#ffcf8a', '#ff9a78'], KELP = ['#04161a', '#120807', '#020505'];
  const rand = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  function room(act, W, H) {
    const v = document.createElement('canvas'); v.width = W; v.height = H;
    const c = v.getContext('2d'), F = H * .43, cx = W / 2, s = H / 720; // F: where the floor meets the wall
    let g = c.createRadialGradient(cx, F * .7, 0, cx, F, Math.max(W, H) * .75);
    SKY[act].forEach((col, i) => g.addColorStop([0, .45, 1][i], col)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.fill(); };
    const stroke = (pts, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.stroke(); };
    const ring = (x, y, r, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); };
    const planks = (a, b, n) => { for (let i = -n; i <= n; i++) poly([[cx + i * 62 * s, F], [cx + (i + .94) * 62 * s, F], [cx + (i + .94) * 250 * s, H], [cx + i * 250 * s, H]], i & 1 ? a : b); };

    if (act === 0) {
      // Distant wreck, then the promenade: lit cabins either side, a lifeboat, a broken rail.
      c.globalAlpha = .4; poly([[cx - 330 * s, F], [cx - 390 * s, F - 120 * s], [cx + 260 * s, F - 60 * s], [cx + 330 * s, F]], '#0a2a32'); for (const x of [-190, -80, 40]) poly([[cx + x * s, F - 95 * s], [cx + (x - 24) * s, F - 215 * s], [cx + (x + 22) * s, F - 211 * s], [cx + (x + 46) * s, F - 88 * s]], '#0a2a32'); c.globalAlpha = 1;
      planks('#14383d', '#113136', 12);
      for (const m of [-1, 1]) { const X = d => cx + m * d * s;
        poly([[X(380), 0], [X(1400), 0], [X(1400), H], [X(720), H], [X(380), F]], '#0d2c34'); poly([[X(380), 0], [X(392), 0], [X(392), F + 9 * s], [X(380), F]], '#2c6670');
        for (let i = 0; i < 4; i++) { const x = X(462 + i * 150), y = F - (118 - i * 6) * s, r = (31 + i * 8) * s; c.fillStyle = '#ffd98a'; c.globalAlpha = i === 1 ? .85 : .16; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1; ring(x, y, r, '#8a6d3c', 8 * s); ring(x, y, r + 5 * s, '#0008', 3 * s); stroke([[x - r, y], [x + r, y]], '#6d5630', 3 * s); stroke([[x, y - r], [x, y + r]], '#6d5630', 3 * s); }
        for (let i = 0; i < 6; i++) stroke([[X(380 + i * 140), F - 40 * s + i * 34 * s], [X(520 + i * 140), F - 6 * s + i * 34 * s]], '#1b4a53', 5 * s);
      }
      stroke([[cx - 380 * s, F - 52 * s], [cx - 70 * s, F - 52 * s]], '#4f8a8c', 6 * s); stroke([[cx + 96 * s, F - 52 * s], [cx + 380 * s, F - 52 * s]], '#4f8a8c', 6 * s); stroke([[cx - 70 * s, F - 52 * s], [cx - 20 * s, F - 22 * s]], '#4f8a8c', 6 * s); for (let i = -9; i <= 9; i++) if (Math.abs(i) > 1) stroke([[cx + i * 40 * s, F - 52 * s], [cx + i * 40 * s, F]], '#39696d', 3.4 * s);
      for (const x of [-250, 250]) { stroke([[cx + x * s, F], [cx + x * s, F - 165 * s], [cx + x * .84 * s, F - 188 * s]], '#6d8f8c', 6 * s); }
      poly([[cx - 214 * s, F - 128 * s], [cx - 96 * s, F - 128 * s], [cx - 116 * s, F - 90 * s], [cx - 198 * s, F - 90 * s]], '#8fa39a'); stroke([[cx - 214 * s, F - 126 * s], [cx - 96 * s, F - 126 * s]], '#a5432f', 6 * s); stroke([[cx - 208 * s, F - 188 * s], [cx - 200 * s, F - 128 * s]], '#6d8f8c', 2 * s); stroke([[cx - 208 * s, F - 188 * s], [cx - 110 * s, F - 128 * s]], '#6d8f8c', 2 * s); c.fillStyle = '#1c3036'; c.font = `700 ${19 * s}px Bahnschrift, sans-serif`; c.fillText('9', cx - 160 * s, F - 102 * s);
    } else if (act === 1) {
      // The saloon: a stair rising to a dark landing, columns, portraits, a runner of red carpet.
      planks('#40211a', '#381c17', 12); poly([[cx - 110 * s, F], [cx + 110 * s, F], [cx + 440 * s, H], [cx - 440 * s, H]], '#742a2a'); stroke([[cx - 110 * s, F], [cx - 440 * s, H]], '#c79a43', 5 * s); stroke([[cx + 110 * s, F], [cx + 440 * s, H]], '#c79a43', 5 * s);
      c.fillStyle = '#120a0c'; c.beginPath(); c.moveTo(cx - 150 * s, F); c.lineTo(cx - 150 * s, F - 170 * s); c.arc(cx, F - 170 * s, 150 * s, Math.PI, 0); c.lineTo(cx + 150 * s, F); c.fill(); ring(cx, F - 170 * s, 154 * s, '#8a6431', 9 * s);
      for (let i = 0; i < 9; i++) { const w = 146 - i * 8, y = F - i * 15 * s; rect(cx - w * s, y - 15 * s, w * 2 * s, 15 * s, i & 1 ? '#6b3a2a' : '#7c4531'); rect(cx - w * .5 * s, y - 15 * s, w * s, 15 * s, i & 1 ? '#742a2a' : '#8b3434'); rect(cx - w * s, y - 15 * s, w * 2 * s, 2 * s, '#c79a4377'); }
      for (const m of [-1, 1]) { stroke([[cx + m * 152 * s, F - 74 * s], [cx + m * 74 * s, F - 208 * s]], '#c79a43', 8 * s); for (let i = 0; i < 6; i++) stroke([[cx + m * (150 - i * 13) * s, F - i * 21 * s], [cx + m * (150 - i * 13) * s, F - (74 + i * 23) * s]], '#8a6431', 4 * s);
        for (let i = 0; i < 4; i++) { const x = cx + m * (238 + i * 250) * s, w = (42 + i * 7) * s; g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); ['#5e3123', '#a8704d', '#7a4430', '#30180f'].forEach((k, j) => g.addColorStop([0, .3, .6, 1][j], k)); c.fillStyle = g; c.fillRect(x - w / 2, 0, w, F + i * 12 * s); rect(x - w * .75, F - 14 * s + i * 12 * s, w * 1.5, 18 * s, '#b98d45'); rect(x - w * .75, 52 * s, w * 1.5, 14 * s, '#b98d45');
          const p = cx + m * (362 + i * 250) * s; rect(p - 47 * s, F - 214 * s, 94 * s, 124 * s, '#b98d45'); rect(p - 39 * s, F - 206 * s, 78 * s, 108 * s, '#1b1113'); c.fillStyle = '#5b4a45'; c.beginPath(); c.ellipse(p, F - 158 * s, 15 * s, 19 * s, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(p, F - 102 * s, 31 * s, 32 * s, 0, Math.PI, 0); c.fill(); rect(p - 7 * s, F - 161 * s, 4 * s, 3 * s, '#ffcf8a'); rect(p + 4 * s, F - 161 * s, 4 * s, 3 * s, '#ffcf8a'); } }
    } else {
      // The Fathom Room: ribs of the hull, towers of chips, and a felt table that runs off into the dark.
      for (let i = 0; i < 6; i++) { c.globalAlpha = .75 - i * .1; c.strokeStyle = '#26443e'; c.lineWidth = (34 - i * 4) * s; c.beginPath(); c.ellipse(cx, F + 40 * s, (840 - i * 118) * s, (520 - i * 62) * s, 0, Math.PI, 0); c.stroke(); } c.globalAlpha = 1;
      rect(0, F, W, H - F, '#070f0f'); poly([[cx - 270 * s, F], [cx + 270 * s, F], [cx + 900 * s, H], [cx - 900 * s, H]], '#14463a'); poly([[cx - 270 * s, F], [cx + 270 * s, F], [cx + 282 * s, F + 9 * s], [cx - 282 * s, F + 9 * s]], '#8a6431'); stroke([[cx - 270 * s, F], [cx - 900 * s, H]], '#8a6431', 15 * s); stroke([[cx + 270 * s, F], [cx + 900 * s, H]], '#8a6431', 15 * s);
      for (let i = 1; i < 6; i++) { const k = (i / 6) ** 1.7, y = F + (H - F) * k; stroke([[cx - (230 + 560 * k) * s, y], [cx + (230 + 560 * k) * s, y]], '#d6c48a30', 2.4 * s); } for (let i = -4; i <= 4; i++) stroke([[cx + i * 50 * s, F + 14 * s], [cx + i * 172 * s, H]], '#d6c48a30', 2.4 * s);
      for (const m of [-1, 1]) for (let t = 0; t < 5; t++) { const x = cx + m * (330 + t * 92 + rand(t + 3) * 20) * s, n = 9 + rand(t * 3 + m) * 17 | 0, w = (31 + t * 4) * s; for (let i = 0; i < n; i++) { const y = F + (10 + t * 16) * s - i * 9.5 * s, o = (rand(i + t * 9) - .5) * 6 * s; c.fillStyle = ['#7b2727', '#a58846', '#20343a'][(i + t) % 3]; c.beginPath(); c.ellipse(x + o, y, w, 9 * s, 0, 0, TAU); c.fill(); c.strokeStyle = '#0009'; c.lineWidth = 1.5 * s; c.stroke(); } }
    }
    g = c.createLinearGradient(0, F - 60 * s, 0, F + 130 * s); g.addColorStop(0, LIGHT[act] + '00'); g.addColorStop(.45, LIGHT[act] + '20'); g.addColorStop(1, LIGHT[act] + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H); // haze on the floor line
    g = c.createRadialGradient(cx, H * .42, H * .3, cx, H * .5, Math.max(W, H) * .72); g.addColorStop(0, '#0000'); g.addColorStop(1, '#0009'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    return v;
  }

  const motes = Array.from({ length: 60 }, (_, i) => ({ x: rand(i), y: rand(i + 99), z: .3 + rand(i + 7) * 1.1, w: rand(i + 31) * 9 }));
  function paint(c, W, H, act, t, dim) {
    const k = act + ':' + W + ':' + H; if (k !== key) { still = room(act, W, H); key = k; }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = SKY[act][1]; c.fillRect(0, 0, W, H); c.drawImage(still, 0, 0);
    const F = H * .43, cx = W / 2, s = H / 720;
    if (act === 0) for (let i = 0; i < 11; i++) { const x = ((t * 26 + i * 31 + Math.sin(i * 5) * 36) % (W + 260)) - 130, y = F - (168 + Math.sin(i * 7) * 42 + Math.sin(t * 1.2 + i) * 6) * s; c.fillStyle = '#0a2a32'; c.beginPath(); c.ellipse(x, y, 10 * s, 3.8 * s, 0, 0, TAU); c.moveTo(x - 8 * s, y); c.lineTo(x - 17 * s, y - 5 * s); c.lineTo(x - 17 * s, y + 5 * s); c.fill(); }
    if (act === 2) for (let i = 0; i < 7; i++) { const o = Math.max(0, Math.sin(t * .35 + i * 2.1)) ** .5, x = cx + (i - 3) * 172 * s + (i === 3 ? 90 * s : 0), y = F - (200 + (i % 3) * 52) * s, r = (17 + (i % 2) * 9) * s; if (o < .05) continue; c.globalAlpha = .5 * o; c.fillStyle = '#c9b98e'; c.beginPath(); c.ellipse(x, y, r * 1.7, r * o, 0, 0, TAU); c.fill(); c.fillStyle = '#a3302a'; c.beginPath(); c.ellipse(x + Math.sin(t * .4 + i) * r * .5, y, r * .62, r * .62 * o, 0, 0, TAU); c.fill(); c.fillStyle = '#050202'; c.beginPath(); c.ellipse(x + Math.sin(t * .4 + i) * r * .5, y, r * .22, r * .5 * o, 0, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * 270 * s + Math.sin(t * .17 + i * 2) * 74 * s, a = .035 + .025 * Math.sin(t * .5 + i * 1.9); c.globalAlpha = Math.max(0, a); c.fillStyle = LIGHT[act]; c.beginPath(); c.moveTo(x - 20 * s, 0); c.lineTo(x + 54 * s, 0); c.lineTo(x - 60 * s, H); c.lineTo(x - 330 * s, H); c.fill(); }
    c.globalAlpha = 1; c.fillStyle = LIGHT[act];
    for (const m of motes) { const y = 1.05 - ((m.y + t * .016 * m.z) % 1.1), r = m.z * 1.7 * s; c.globalAlpha = .16 + .2 * m.z * (.5 + .5 * Math.sin(t + m.w)); c.beginPath(); c.arc(m.x * W + Math.sin(t * .8 + m.w) * 12 * m.z, y * H, r, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.lineCap = 'round'; c.strokeStyle = KELP[act];
    for (let i = 0; i < 12; i++) { const left = i % 2, n = i >> 1, x0 = left ? n * 26 * s - 8 : W - n * 26 * s + 8, h = (320 - n * 46) * s; c.lineWidth = (17 - n * 2) * s; c.beginPath(); c.moveTo(x0, H); for (let j = 1; j <= 6; j++) c.lineTo(x0 + Math.sin(t * .9 + i + j * .7) * j * 3.6 * s + (left ? 1 : -1) * j * j * .7 * s, H - h * j / 6); c.stroke(); }
    if (dim) { c.fillStyle = `rgba(4,14,17,${dim})`; c.fillRect(0, 0, W, H); }
  }
  return { paint, reset: () => { key = ''; } };
})();
