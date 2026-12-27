// The cast, drawn live. Each creature is a function of time and pose, in a 200 x 200 space with its feet near y = 190.
// Pose: A attack (-1 wound up, 1 striking), H hit (1 fading to 0), D death (0 to 1), R enraged (0 or 1).
const Creatures = (() => {
  const W = 280, HT = 240, OX = 40, OY = 34, TAU = Math.PI * 2;
  let c, T = 0, A = 0, H = 0, D = 0, R = 0, glows = [];
  const paths = new Map(), P = d => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };
  const wave = (speed, phase = 0) => Math.sin(T * speed + phase);
  const strike = () => Math.max(0, A), wind = () => Math.max(0, -A);

  /* ---------- brushes ---------- */
  const halos = new Map();
  function halo(col) {
    let h = halos.get(col); if (h) return h;
    h = document.createElement('canvas'); h.width = h.height = 64;
    const x = h.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, col); g.addColorStop(.25, col + '88'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    halos.set(col, h); return h;
  }
  // Light is queued and added last, so the shading pass never dulls it.
  const glow = (x, y, r, col = '#ffd27a', a = 1) => glows.push([c.getTransform(), x, y, r, col, a]);
  // Every solid gets the same light: bright on its upper left edge, dark on its lower right.
  function solid(d, col, edge = 1) {
    const p = typeof d === 'string' ? P(d) : d;
    c.fillStyle = col; c.fill(p);
    if (!edge) return;
    c.save(); c.clip(p); c.lineJoin = 'round';
    c.translate(-4 * edge, -5 * edge); c.strokeStyle = '#02080b'; c.globalAlpha = .2; c.lineWidth = 26 * edge; c.stroke(p); c.globalAlpha = .3; c.lineWidth = 13 * edge; c.stroke(p);
    c.translate(6.5 * edge, 8 * edge); c.strokeStyle = '#e9fff4'; c.globalAlpha = .13; c.lineWidth = 13 * edge; c.stroke(p); c.globalAlpha = .32; c.lineWidth = 4.5 * edge; c.stroke(p);
    c.restore();
  }
  const line = (d, col, w = 3, a = 1) => { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(P(d)); c.globalAlpha = 1; };
  const oval = (x, y, rx, ry = rx, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), rot, 0, TAU); return p; };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  function at(x, y, rot, fn, sx = 1, sy = sx) { c.save(); c.translate(x, y); c.rotate(rot); c.scale(sx, sy); fn(); c.restore(); }
  const both = fn => { fn(0); c.save(); c.translate(200, 0); c.scale(-1, 1); fn(1); c.restore(); };
  // A tapered limb through a list of points.
  function limb(pts, w0, w1, col, edge = .5) {
    const p = new Path2D(), L = [], Q = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (w0 + (w1 - w0) * i / (n - 1)) / 2, nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w;
      L.push([pts[i][0] + nx, pts[i][1] + ny]); Q.unshift([pts[i][0] - nx, pts[i][1] - ny]);
    }
    if (w0 > 9) dot(pts[0][0], pts[0][1], w0 / 2, col);
    const all = [...L, ...Q]; p.moveTo(...all[0]);
    for (let i = 1; i < all.length; i++) { const a = all[i], b = all[i + 1] || all[0]; p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    p.closePath(); solid(p, col, edge);
    const e = pts[n - 1]; if (w1 > 5) dot(e[0], e[1], w1 / 2, col);
    return e;
  }
  // A chain of joints that ripples from root to tip.
  function tentacle(x, y, ang, len, w, col, phase, { amp = .16, speed = 2, curl = 0, suck, n = 12 } = {}) {
    const pts = [[x, y]]; let a = ang;
    for (let i = 1; i <= n; i++) { a += curl / n + Math.sin(T * speed + phase - i * .5) * amp * (i / n + .25); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; pts.push([x, y]); }
    limb(pts, w, 1.5, col, Math.min(.6, w / 18));
    if (suck) for (let i = 1; i < n - 1; i++) dot(pts[i][0], pts[i][1], w * .16 * (1 - i / n) + .5, suck);
    return pts[n];
  }
  function eye(x, y, r, col = '#ffd27a', { slit, phase = 0, lid = '#0a1a1f' } = {}) {
    const b = (T * .23 + phase * .37) % 1, open = D > .1 ? .15 : H > .3 ? .35 : b < .025 ? .1 : 1;
    glow(x, y, r * (3.6 + R), col, .5 + .15 * wave(3, phase));
    c.save(); c.translate(x, y); c.scale(1, open);
    dot(0, 0, r * 1.25, lid); dot(0, 0, r, col); dot(-r * .1, -r * .1, r * .62, '#fff6d8');
    c.fillStyle = '#120a08'; c.beginPath(); c.ellipse(wave(.7, phase) * r * .25, strike() * r * .3, slit ? r * .2 : r * .38, slit ? r * .85 : r * .38, 0, 0, TAU); c.fill();
    c.restore();
  }
  function teeth(x, y, w, n, h, up, col = '#efe6cd') {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < n; i++) { const a = x + w * i / n, k = h * (.7 + .3 * Math.sin(i * 2.3 + 1)); c.moveTo(a, y); c.lineTo(a + w / n / 2, y + (up ? -k : k)); c.lineTo(a + w / n, y); }
    c.fill();
  }
  const barnacles = list => list.forEach(([x, y, r]) => { solid(oval(x, y, r, r * .85), '#a9ab93', .25); dot(x + .4, y + .3, r * .42, '#1d2a2a'); });
  function hand(x, y, rot, s, col, spread = .3, grip = 0) {
    at(x, y, rot, () => {
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * spread, l = 17 - Math.abs(i - 1.4) * 2; const k = 1 - grip * .55; limb([[(i - 1.5) * 4.4, -4], [(i - 1.5) * 4.4 + Math.cos(a) * l * .55, -4 + Math.sin(a) * l * .6], [(i - 1.5) * 4.4 + Math.cos(a) * l * k, -4 + Math.sin(a) * l * k]], 5.4, 3.4, col, .25); }
      limb([[8, 5], [14, -1], [14, -8 + grip * 5]], 6, 4, col, .25); solid(oval(0, 3, 10.5, 9.5), col, .4);
    }, s);
  }
  function playing(x, y, rot, s, red, back) {
    at(x, y, rot, () => { const p = P('M-9-13H9Q11-13 11-11V11Q11 13 9 13H-9Q-11 13-11 11V-11Q-11-13-9-13Z'); solid(p, back ? '#8b2d2d' : '#f3ead2', .22);
      if (back) line('M-6-8 6 8M6-8-6 8', '#dba545', 1.4); else { c.fillStyle = red ? '#b8303a' : '#16262c'; c.beginPath(); c.moveTo(0, -7); c.quadraticCurveTo(10, 1, 0, 8); c.quadraticCurveTo(-10, 1, 0, -7); c.fill(); } }, s);
  }
  function lantern(x, y, s, col = '#ffd27a') {
    at(x, y, wave(1.6) * .14, () => {
      line('M0-20V-12M-7-12Q0-22 7-12', '#6d5836', 2.5); solid('M-9-12H9L11-8H-11Z', '#8a6d3c', .3); c.fillStyle = '#ffe9b0'; c.globalAlpha = .55; c.fill(P('M-9-8H9V12H-9Z')); c.globalAlpha = 1;
      dot(0, 3, 4 + wave(9) * .7, '#fff3c9'); line('M-9-8V12M0-8V12M9-8V12', '#6d5836', 1.8); solid('M-11 12H11L8 17H-8Z', '#8a6d3c', .3); glow(0, 3, 46 + wave(7) * 4 + strike() * 34, col, .85);
    }, s);
  }

  /* ---------- the cast ---------- */
  const CAST = {
    crab() {
      const b = wave(2) * 1.5, snap = .28 + .14 * wave(3.1) + wind() * .5 - strike() * .4;
      both(m => { for (let i = 0; i < 3; i++) { const l = wave(4, i * 1.7 + m * 2) * 3; limb([[64 - i * 3, 138 + i * 6], [34 - i * 4, 122 + i * 15 + l], [17 + i * 5, 158 + i * 8], [11 + i * 9, 188]], 11 - i, 3, '#8f4634', .4); } });
      both(m => { const big = m ? .82 : 1.12, x = 40 - strike() * 10, y = 90 + b - wind() * 26 + strike() * 34; limb([[62, 128 + b], [40, 122 + b], [x, y]], 15, 11, '#9c4c36', .5);
        at(x, y, -.35 - wind() * .4, () => { at(0, 0, -snap, () => solid('M-6 2Q-34-14-22-48-14-62 2-60-8-40 4-22 12-8 6 4Z', '#b75a3c', .7)); at(0, 0, snap * .8, () => { solid('M-4 2Q8-16 6-40 22-34 22-14 18 4 4 8Z', '#a34c36', .6); }); c.fillStyle = '#f0c9a0'; for (let i = 0; i < 4; i++) dot(-9 + i * 1.5, -40 + i * 9, 1.6, '#f0d3b0'); }, big); });
      at(0, b, 0, () => {
        solid('M42 126Q38 66 100 60T158 126Q150 160 100 162T42 126Z', '#a84f38'); solid('M54 112Q56 58 100 48T146 112Q124 100 100 100T54 112Z', '#3f6f70');
        line('M62 104Q66 68 88 56M138 104Q134 68 112 56M100 49V62', '#274c50', 3, .8);
        solid(oval(100, 82, 20), '#b98d45', .5); solid(oval(100, 82, 14), '#0c2a30', .3); glow(100, 82, 34, '#8fe6d8', .5); for (let i = 0; i < 8; i++) dot(100 + Math.cos(i * TAU / 8) * 17, 82 + Math.sin(i * TAU / 8) * 17, 1.4, '#5f4519');
        barnacles([[66, 88, 6], [74, 78, 4], [134, 90, 5], [128, 74, 3.4], [142, 102, 4]]);
        both(m => { limb([[82, 118], [79, 106 + wave(2, m) * 2], [76, 100]], 6, 5, '#8f4634', .3); eye(76, 98 + wave(2, m), 6.4, '#ffcf6b'); });
        c.fillStyle = '#1d0c0a'; c.fill(oval(100, 140, 15 + strike() * 4, 5 + strike() * 7)); both(m => at(90, 139, .3 + wave(6, m) * .25, () => solid('M-3-5H4L2 9H-2Z', '#d58a62', .3)));
      });
    },
    gull() {
      const f = wave(5) * (1 - wind() * .7), y = wave(2.5) * 6 - wind() * 26 + strike() * 30;
      at(0, y, 0, () => {
        const wing = m => at(m ? 122 : 84, 88, 0, () => {
          const s = m ? -1 : 1; c.scale(s, 1); at(0, 0, f * .4 - strike() * .5 + wind() * .5, () => {
            for (let i = 0; i < 7; i++) at(-18 - i * 9, -12 - i * 4 + i * i * .3, .5 + i * .17 + f * .12, () => solid(`M-4 0Q-9 ${22 + i * 3}-2 ${40 + i * 3 - (i % 3) * 9}L2 ${31 + i * 3}Q8 18 5 0Z`, i % 2 ? '#5d6e74' : '#76888c', .35));
            limb([[4, 0], [-26, -20], [-54, -24], [-84, -8]], 13, 4, '#a9b5b1', .5);
          }); });
        wing(1); solid('M70 84Q76 60 104 62T142 96Q140 128 106 134 74 128 70 84Z', '#b9c2ba'); solid('M126 116 172 134 160 142 170 152 130 134Z', '#71838a', .5);
        c.fillStyle = '#14252a'; c.fill(P('M82 92Q100 82 122 96 118 122 100 124 84 116 82 92Z')); for (let i = 0; i < 4; i++) line(`M84 ${95 + i * 7}Q101 ${88 + i * 8} ${120 - i} ${98 + i * 6}`, '#e3dcc4', 3.4); dot(101, 106, 5 + wave(4), '#d3553f'); glow(101, 106, 20, '#ff7a54', .5);
        wing(0); limb([[96, 74], [86, 58], [82, 48]], 22, 19, '#b9c2ba', .5); solid('M64 46Q66 28 86 28T104 50Q98 62 82 62T64 46Z', '#cdd4c8', .7); line('M88 30 98 16M82 28 86 12M94 34 108 24', '#76888c', 4);
        at(66, 46, 0, () => { at(0, 0, -.05 - strike() * .3, () => solid('M4-6-34 0Q-40 4-36 9L4 6Z', '#d99a3c', .4)); at(0, 4, .1 + strike() * .4 + .06 * wave(3), () => solid('M4 0-26 5 4 9Z', '#a86e28', .3)); solid(oval(-30, 10, 8), '#a53434', .3); c.setLineDash([3, 3]); line('M-36 10A6 6 0 1 0-24 10 6 6 0 1 0-36 10', '#f0e6cf', 2); c.setLineDash([]); });
        eye(80, 42, 5.4, '#ff8d5a'); both(m => limb([[88, 128], [86 + wave(3, m) * 3, 150], [80, 162 + wave(3, m) * 3]], 5, 3, '#d99a3c', .25));
      });
    },
    jelly() {
      const p = wave(2.2), y = wave(1.1) * 8 - strike() * 14, s = 1 + p * .05;
      at(0, y, 0, () => {
        for (let i = 0; i < 9; i++) tentacle(52 + i * 12, 96, Math.PI / 2 + (i - 4) * .05 - strike() * (i - 4) * .12, 84 + (i % 3) * 16, 5 + (i % 2) * 2, i % 2 ? '#c46a86' : '#7e4f86', i * .8, { amp: .13 + strike() * .14, speed: 2.4 });
        for (let i = 0; i < 4; i++) tentacle(78 + i * 15, 92, Math.PI / 2, 62, 15, '#e79aa0', i * 1.4, { amp: .2, speed: 2 });
        at(100, 94, 0, () => { c.globalAlpha = .82; solid('M-60 4Q-64-66 0-70T60 4Q50-8 40 4 30-6 20 5 10-6 0 5-10-6-20 5-30-6-40 4-50-8-60 4Z', '#9c5a8e', 1.2); c.globalAlpha = 1;
          for (let i = -2; i < 3; i++) line(`M${i * 5}-66Q${i * 20}-40 ${i * 22}-6`, '#e9b2c4', 2.2, .4);
          solid('M-9-40H9L6-27H-6Z', '#b98d45', .3); solid(oval(0, -18, 15 - p, 17), '#ffedb8', .3); line('M-5-12-2-22 2-14 6-24', '#d8803a', 2); glow(0, -18, 58 + p * 8 + strike() * 40 + wind() * 16, '#ffd98a', .95);
          for (const x of [-34, 34]) eye(x, -22, 5.5, '#fff0a8'); }, s, 1 / s);
        for (let i = 0; i < 6; i++) glow(50 + i * 20, 104 + wave(1.5, i) * 5, 9, '#ff9fc0', .7);
      });
    },
    hand() {
      const b = wave(1.7) * 2, sw = wave(1.2) * .05;
      both(m => { solid('M70 140H99L97 186H66Z', '#2c4654', .6); solid('M66 180H98V193H60Q58 184 66 180Z', '#1b2a30', .5); });
      at(100, 140, sw + A * .1, () => { c.translate(-100, -140 + b);
        limb([[132, 88], [156, 104], [160 + wave(1.4) * 3, 132]], 21, 15, '#7fa08f', .6); hand(161, 142, Math.PI + .1, 1, '#86a894', .35);
        solid('M58 144Q52 92 74 80H128Q148 94 142 144Q100 154 58 144Z', '#d8d2ba'); for (let i = 0; i < 5; i++) line(`M${58 - (i === 0 ? -8 : 0)} ${91 + i * 12}Q100 ${100 + i * 12} ${142 - (i === 0 ? 6 : 0)} ${91 + i * 12}`, '#2f5d74', 6, .9);
        solid('M112 124 144 134 140 152 118 146Z', '#1c3036', .2); 
        solid('M74 60Q70 26 100 24T130 60Q128 84 100 86T74 60Z', '#86a894'); solid('M68 38Q72 12 102 12T134 40Q100 28 68 38Z', '#2b4c60', .6); solid('M66 38Q100 26 138 42L134 50Q100 36 68 46Z', '#e2dbc2', .4); dot(102, 24, 4, '#dba545');
        for (let i = 0; i < 9; i++) tentacle(79 + i * 5.2, 68 + Math.sin(i / 8 * Math.PI) * 10, Math.PI / 2 + (i - 4) * .07, 34 + (i % 3) * 9, 7, i % 2 ? '#3f6b45' : '#57834b', i, { amp: .16, speed: 1.8, n: 7 });
        c.fillStyle = '#0b1a1d'; c.fill(oval(100, 69, 10 + strike() * 3, 4 + strike() * 9)); eye(88, 53, 5.6); eye(114, 53, 5.6); line('M80 45 95 48M122 44 107 48', '#31503f', 4);
        barnacles([[124, 62, 4.4], [128, 54, 3], [64, 104, 4.6], [70, 112, 3.2]]);
        const up = -1.2 - wind() * .9 + strike() * 1.7 + wave(1.4) * .06, ex = 66 + Math.cos(up + Math.PI) * 32, ey = 94 - Math.sin(up + Math.PI) * -32; limb([[70, 90], [ex, ey], [ex - 14 + strike() * 6, ey - 30 + strike() * 62]], 22, 15, '#d8d2ba', .6);
        at(ex - 14 + strike() * 6, ey - 32 + strike() * 62, strike() * 2.2, () => { solid('M-9 6H9V-6H-9Z', '#6b4a2b', .3); line('M0-6V-20Q0-38 14-34 24-26 13-18', '#dfe6e0', 5); line('M-1-8V-21Q0-34 12-33', '#fff', 1.5, .7); });
      });
    },
    figure() {
      const b = wave(1.1) * 1.5, crack = .7 + .3 * wave(2.4);
      solid('M-8 196Q30 150 66 138H138Q172 152 208 196Z', '#4a2d20'); for (let i = 0; i < 6; i++) line(`M${4 + i * 9} 194Q${50 + i * 5} ${158 - i * 2} ${78 + i * 4} 142M${196 - i * 9} 194Q${150 - i * 5} ${158 - i * 2} ${124 - i * 4} 142`, '#2b1912', 2.4, .8); line('M10 190Q60 146 100 145T190 190', '#d6a146', 5);
      at(100, 150, A * .09, () => { c.translate(-100, -150 + b);
        for (let i = 0; i < 9; i++) tentacle(74 + i * 6.5, 40, Math.PI / 2 + (i - 4) * .3, 84 + (i % 3) * 14, 13, i % 2 ? '#8d3f2c' : '#a9513355'.slice(0, 7), i * .7, { amp: .1, speed: 1.1, curl: (i - 4) * -.16, n: 9 });
        both(m => { const r = m ? strike() : strike() * .7; limb([[70, 92], [44 - wind() * 8, 112 - wind() * 30], [38 - r * 4 + 8, 84 - wind() * 34 + r * 60]], 17, 12, '#b07a4c', .6); at(44 - r * 4, 82 - wind() * 34 + r * 62, -.3 + r * 2.2, () => { for (let i = 0; i < 5; i++) at((i - 2) * 4, 0, (i - 2) * .2, () => solid(`M-3 4 0 ${-24 - (i % 2) * 10} 3 4Z`, '#c89560', .3)); }); });
        solid('M66 90Q82 78 100 82T134 90Q138 118 126 150H74Q62 118 66 90Z', '#b67f4f'); solid('M68 112Q84 124 100 110 116 124 132 112L128 150H72Z', '#2f6a66', .7); line('M70 114Q84 126 100 112 116 126 130 114M74 134H126', '#d6a146', 4);
        solid('M92 70H108V90Q100 96 92 90Z', '#a26f45', .4); solid('M76 48Q76 22 100 22T124 48Q122 76 100 82 78 76 76 48Z', '#cf9c69'); line('M76 40Q100 26 124 40', '#d6a146', 6); solid('M92 34 100 14 108 34Z', '#d6a146', .3);
        c.fillStyle = '#1b0d08'; both(() => c.fill(oval(89, 52, 7, 4.6 + strike() * 2, .15))); both(() => { dot(89, 52, 2.6, '#ffb45c'); glow(89, 52, 18, '#ff9d42', .9); }); solid('M97 52 95 64H105L103 52Z', '#b98656', .2); c.fillStyle = '#5a1f17'; c.fill(oval(100, 71, 7, 2.2 + strike() * 6));
        line('M112 24 106 40 116 50 108 62 114 76', '#1b0d08', 3.4); line('M112 24 106 40 116 50 108 62 114 76', '#ff9d42', 1.4, crack); glow(111, 50, 26, '#ff8a34', crack * .55); line('M86 96 94 108 88 122M116 128 108 140', '#4a2d20', 2.4); barnacles([[72, 128, 5], [78, 137, 3.6], [128, 98, 4]]);
      });
    },
    harbour() {
      const b = wave(1.2) * 2;
      at(100, 190, A * .06, () => { c.translate(-100, -190);
        at(170, 92 - wind() * 34 + strike() * 30, .08 + wind() * .5 - strike() * .9, () => { line('M0-66V84', '#69787a', 8); line('M-1.5-64V82', '#b7c7c4', 2, .7); line('M-20-46H20', '#7a5a34', 8); line('M-34 58Q-26 92 0 92T34 58', '#69787a', 9); solid('M-42 66-34 48-24 64ZM42 66 34 48 24 64Z', '#8a9a99', .3); solid(oval(0, -74, 9), '#69787a', .3); dot(0, -74, 4.5, '#0c2228'); });
        solid('M22 194 38 104Q46 78 76 74H126Q154 78 164 104L180 194Z', '#23485a', 1.4); solid('M82 76H118L126 194H74Z', '#142d38', .6); line('M82 80 74 192M118 80 126 192', '#d6a146', 3); for (let i = 0; i < 5; i++) { dot(66 - i, 106 + i * 17, 4, '#d6a146'); dot(134 + i, 106 + i * 17, 4, '#d6a146'); }
        both(m => { solid('M34 98Q36 74 68 72L76 86Q54 90 48 106Z', '#c79a43', .5); for (let i = 0; i < 6; i++) limb([[36 + i * 6, 98 - i * 2], [35 + i * 6, 110 - i * 2 + wave(2, i + m)]], 4, 3, '#e0ba62', .15); });
        at(0, b, 0, () => { solid('M70 52Q70 28 100 28T130 52Q132 82 100 88T70 52Z', '#8ca68f');
          for (let i = 0; i < 11; i++) tentacle(73 + i * 5.4, 66 + Math.sin(i / 10 * Math.PI) * 10, Math.PI / 2 + (i - 5) * .06 - strike() * (i - 5) * .1, 52 + Math.sin(i / 10 * Math.PI) * 32, 11, i % 2 ? '#5b7f73' : '#6f9482', i * .9, { amp: .15 + strike() * .12, speed: 1.7, suck: '#c7d8bd' });
          eye(86, 56, 6, '#ffbd55'); eye(114, 56, 6, '#ffbd55'); line('M74 47 94 51M126 47 106 51', '#3a5247', 5);
          solid('M58 42Q100 26 142 42 136 52 100 46 64 52 58 42Z', '#0e2029', .4); solid('M62 40Q54 12 100 10T138 40Q100 26 62 40Z', '#23485a', .7); line('M63 38Q100 25 137 38', '#d6a146', 5); solid(oval(100, 24, 7), '#e0ba62', .3); line('M100 19V29M96 26Q100 31 104 26', '#5a3e12', 1.6); });
        limb([[44, 98], [24, 118], [30 + strike() * 12, 138 - strike() * 26]], 24, 17, '#23485a', .7); hand(31 + strike() * 12, 142 - strike() * 26, 2.9, .95, '#8ca68f', .1, .8); lantern(32 + strike() * 12, 166 - strike() * 26, 1.05);
      });
    },
    eel() {
      const pts = []; for (let i = 0; i <= 26; i++) { const u = i / 26, a = -.4 + u * 7.4, r = 74 - u * 44; pts.push([98 + Math.cos(a + Math.PI) * r * 1.05 + wave(1.6, -i * .3) * 3, 150 - u * 92 + Math.sin(a) * r * .34 - wave(1.6, i * .2) * 2]); }
      const head = pts[26]; const hx = head[0] + strike() * -26 + wind() * 16, hy = head[1] - wind() * 10 + strike() * 34; pts[26] = [hx, hy]; pts[25] = [(pts[24][0] + hx) / 2, (pts[24][1] + hy) / 2 - 4];
      limb(pts.slice(0, 15), 10, 34, '#3d5b45', 1); limb(pts.slice(12, 27), 34, 30, '#4e7354', 1);
      for (let i = 2; i < 25; i++) { const [x, y] = pts[i], n = pts[i + 1], a = Math.atan2(n[1] - y, n[0] - x); at(x, y, a, () => { line('M0-13Q5 0 0 13', '#b96b34', 3.4, .85); }); if (i % 4 === 1) { dot(x, y, 3.6, '#ffe58f'); glow(x, y, 17 + 6 * wave(6, i) + wind() * 18, '#9fe8ff', .7); } }
      at(hx, hy, .1 + strike() * .5, () => { const j = .18 + .08 * wave(2.2) + strike() * .55 + wind() * .1; at(6, 4, j, () => { solid('M8-4Q-22-2-50 4-40 16-10 16 8 14 12 4Z', '#3d5b45', .6); teeth(-44, 5, 40, 7, 9, 1); }); at(6, 0, -j * .5, () => { solid('M16 8Q20-26-12-27-42-22-58-4-54 6-40 5L8 8Z', '#587f5c', .8); teeth(-50, 4, 46, 8, 10, 0); eye(-12, -11, 6.4, '#ffe58f', { slit: 1 }); line('M-46-5-40-8', '#142018', 3); }); solid('M12-20Q30-34 38-16 26-10 34 2 22 4 14 10Z', '#b96b34', .5); });
      const z = strike() + wind() * .6 + (wave(3.3) > .9 ? .6 : 0); if (z > .2) for (let k = 0; k < 3; k++) { let x = pts[6 + k * 6][0], y = pts[6 + k * 6][1], d = `M${x | 0} ${y | 0}`; for (let i = 0; i < 5; i++) { x += Math.sin(T * 50 + i * 9 + k * 5) * 15; y += Math.cos(T * 43 + i * 7 + k) * 13 - 4; d += `L${x | 0} ${y | 0}`; } c.globalAlpha = z; c.strokeStyle = '#d9fbff'; c.lineWidth = 2.4; c.stroke(new Path2D(d)); c.globalAlpha = 1; glow(x, y, 30, '#9fe8ff', z); }
    },
    angler() {
      const j = .16 + .06 * wave(1.8) + strike() * .55 + wind() * .3, y = wave(1.4) * 5;
      at(0, y, 0, () => { c.translate(-strike() * 16 + wind() * 10, 0);
        at(150, 108, wave(3) * .16, () => solid('M-6-14Q22-16 48-46 40-18 46 0 40 22 50 46 20 20-6 16Z', '#7a3f35', .8)); solid('M88 58Q100 26 140 34 128 44 142 52 126 56 138 70Z', '#7a3f35', .6);
        at(60, 128, j * .8, () => { solid('M-34-6Q0 14 60-10L84-6Q70 26 28 30-20 28-34-6Z', '#7d3d34', .8); teeth(-31, 0, 66, 8, 21, 1); });
        solid('M20 112Q24 54 98 50T166 108Q160 152 118 158 98 150 84 128 54 112 20 112Z', '#9a5443', 1.3); at(62, 110, -j * .18, () => teeth(-40, 0, 74, 9, 27, 0)); solid('M18 114Q40 100 84 126L80 134Q48 112 20 122Z', '#b5684f', .3);
        for (const [x, yy, r] of [[118, 74, 6], [134, 88, 5], [106, 64, 4], [138, 108, 7], [120, 100, 4], [148, 98, 3.5]]) dot(x, yy, r, '#c9805f66'); at(118, 124, wave(2.6) * .3, () => solid('M-6-6Q24-6 34 20 14 26-4 12Z', '#7a3f35', .5));
        eye(70, 80, 11, '#ffe19a'); line('M54 66Q68 60 86 70', '#5a2a26', 7); line('M124 128Q132 138 130 150M138 122Q146 132 144 144', '#5a2a26', 3);
        const lx = 26 + wave(1.3) * 6 - strike() * 6, ly = 38 + wave(1.7) * 4; limb([[92, 54], [84, 20], [54, 6], [lx, ly - 22]], 7, 3, '#7a3f35', .3);
        at(lx, ly, wave(1.3) * .15, () => { solid('M-10-22H10L25 8H-25Z', '#c4473c', .5); line('M-24 8H24', '#e8c46a', 4); for (let i = 0; i < 7; i++) line(`M${-22 + i * 7.3} 9V${17 + (i % 2) * 3}`, '#e8c46a', 2); dot(0, 13, 6, '#fff3c9'); glow(0, 12, 52 + wind() * 34 + wave(5) * 3, '#ffd98a', 1); });
      });
    },
    mimic() {
      const o = .2 + .08 * wave(1.6) + wind() * .3 + strike() * .85, hop = Math.abs(wave(3)) * 2 + strike() * 12;
      both(m => { limb([[58, 172], [40, 178 - hop * .2], [32, 188]], 14, 9, '#c98d6a', .4); hand(28, 188, -1.7, .8, '#c98d6a', .35); });
      at(0, -hop, 0, () => {
        solid('M30 104H170V178Q170 182 166 182H34Q30 182 30 178Z', '#6b3f2a', 1.1); c.fillStyle = '#1a0a0a'; c.fill(P('M34 86H166V112H34Z'));
        at(100, 100, 0, () => { const ty = strike() * 26; limb([[0, 6], [-6 + wave(2) * 6, 26], [-22 + wave(2, 1) * 9, 44 + ty], [-12 + wave(2, 2) * 12, 62 + ty * 1.6]], 32, 15, '#c25262', .7); line(`M0 8Q-10 28-18 ${46 + ty}`, '#8a2f40', 3); });
        for (const [x, r] of [[66, 7], [100, 9], [132, 7]]) eye(x, 90 - o * 18, r, '#ffe19a'); teeth(34, 105, 132, 11, 18, 1);
        at(100, 90, 0, () => { c.translate(0, -o * 34); c.transform(1, 0, -.05 * strike(), 1 - o * .16, 0, 0); teeth(-66, 0, 132, 11, 20, 0); solid('M-72 0V-34Q-70-56 0-58T72-34V0Z', '#7d4a30', 1.1); line('M-44 0V-52M44 0V-52', '#c79a43', 8); line('M-72-4H72', '#c79a43', 6); solid('M-16-14H16V6H-16Z', '#d6a146', .4); dot(0, -6, 3.6, '#2a1509'); line('M-22-58Q0-76 22-58', '#4a2a1b', 6); });
        line('M56 110V180M144 110V180', '#c79a43', 8); at(92, 146, -.16, () => { solid('M-20-13H20V13H-20Z', '#3f7a78', .3); line('M-14-3H14M-14 4H8', '#f0e6cf', 2.4); }); at(122, 160, .2, () => { solid(oval(0, 0, 13), '#c4473c', .3); line('M-6 3 0-6 6 3Z', '#f0e6cf', 2); });
        for (const [x, y] of [[36, 110], [164, 110], [36, 176], [164, 176]]) solid(oval(x, y, 7), '#d6a146', .3);
      });
    },
    bellman() {
      const r = wave(12) * (strike() + wind() * .5) * .1, b = wave(1.8) * 1.5;
      both(m => solid('M76 146H98V188H72Z', '#3a2024', .6)); both(m => solid('M68 182H98V193H64Z', '#161012', .3));
      limb([[132, 98], [152, 116], [146, 136]], 18, 13, '#8f2f33', .6); hand(145, 142, 3.3, .8, '#e9dfc9', .1, .6); solid('M118 142H168V174H118Z', '#7d4a30', .5); line('M130 142V174M156 142V174', '#c79a43', 4); line('M134 142Q143 130 152 142', '#4a2a1b', 4);
      at(0, b, 0, () => { solid('M64 152Q58 104 76 88H124Q142 104 136 152Q100 162 64 152Z', '#a5383a', 1.2); line('M82 92 90 152M118 92 110 152', '#e0ba62', 3); for (let i = 0; i < 4; i++) { dot(80 + i * 2, 102 + i * 13, 3.6, '#f0d080'); dot(120 - i * 2, 102 + i * 13, 3.6, '#f0d080'); } both(() => { solid('M60 100Q62 84 82 86L84 94Z', '#e0ba62', .4); }); solid('M86 82H114V92H86Z', '#e9dfc9', .3);
        at(100, 76, r, () => { solid('M-46 2Q-48-52 0-54T46 2Z', '#cda24a', 1.4); solid('M-54 1H54Q56 11 50 12H-50Q-56 11-54 1Z', '#a27a30', .5); line('M-34-6Q-34-38-12-46', '#fff4d0', 6, .75); solid('M-5-62H5V-52H-5Z', '#a27a30', .2); solid(oval(0, -64, 9, 6), '#e6c878', .4); c.fillStyle = '#1e1208'; for (const x of [-17, 17]) { c.fill(oval(x, -20, 9, 8)); eye(x, -20, 5, '#ffe19a'); } line(strike() > .2 ? 'M-14-2Q0-16 14-2' : 'M-14-5Q0 1 14-5', '#5a3e12', 4); });
        if (strike() > .1 || wind() > .3) for (let i = 1; i < 4; i++) { c.globalAlpha = Math.max(strike(), wind() * .4) * (1 - i * .25); c.strokeStyle = '#ffe9b0'; c.lineWidth = 3; c.beginPath(); c.arc(100, 52, 42 + i * 15 + (T * 60) % 15, -2.7, -.44); c.stroke(); c.globalAlpha = 1; }
        const h = -wind() * 24 + strike() * 26; limb([[70, 98], [46, 110 + h * .3], [40, 88 + h]], 18, 13, '#8f2f33', .6); hand(39, 82 + h, -.1, .8, '#e9dfc9', .1, .7); at(38, 66 + h, wave(3) * .1 - wind() * .5 + strike() * .9, () => { line('M0 4V-10', '#6d4a22', 6); solid('M-13-10Q-10-32 0-32T13-10Z', '#e0ba62', .5); dot(wave(3) * 3, -8, 4, '#a27a30'); });
      });
    },
    chandel() {
      at(100, -30, wave(1.1) * .07 + wind() * -.2 + strike() * .34, () => { c.translate(-100, 30);
        for (let i = 0; i < 8; i++) solid(oval(100, -28 + i * 9, 3.4, 5.4), i % 2 ? '#8a6d3c' : '#c79a43', .2);
        const arm = (x, y, k) => { limb([[100, 74], [100 + (x - 100) * .5, 98 + k * 6], [x, y + 26], [x, y + 12]], 8, 6, '#a8803a', .4); solid(`M${x - 13} ${y + 6}H${x + 13}L${x + 7} ${y + 16}H${x - 7}Z`, '#d6a146', .3); solid(`M${x - 5} ${y - 14}H${x + 5}V${y + 6}H${x - 5}Z`, '#efe6cd', .3); const f = 1 + wave(11, x) * .14; at(x, y - 15, wave(5, x) * .12, () => { c.fillStyle = '#ffb347'; c.fill(P('M0-22Q9-6 0 1-9-6 0-22Z')); c.fillStyle = '#fff3c9'; c.fill(P('M0-13Q4-4 0 0-4-4 0-13Z')); }, f); glow(x, y - 23, 30 + strike() * 18, '#ffbf5e', .9);
          for (let i = -1; i < 2; i++) at(x + i * 9, y + 14, wave(2.4, x + i) * .12 - A * .3, () => { line('M0 0V7', '#a8803a', 1.4); c.globalAlpha = .9; solid('M0 6 4.5 14 0 28-4.5 14Z', '#a9d8dd', .22); c.globalAlpha = 1; }); };
        arm(22, 66, 1); arm(178, 66, 1); solid('M84 30H116L124 58 112 104 100 126 88 104 76 58Z', '#b98d45', 1.1); arm(56, 88, 0); arm(144, 88, 0);
        solid(oval(100, 68, 19, 15), '#20130a', .3); eye(100, 68, 11, '#ffdf8a', { slit: 1 }); line('M80 44H120M84 100H116', '#efd189', 4); for (let i = 0; i < 9; i++) at(76 + i * 6, 102 + Math.sin(i / 8 * Math.PI) * 16, wave(2, i) * .12 - A * .3, () => { c.globalAlpha = .92; solid('M0 0 6 12 0 34-6 12Z', i % 2 ? '#a9d8dd' : '#d9f1ee', .3); c.globalAlpha = 1; });
        const g = (T * .5) % 1; at(60 + ((T | 0) * 47) % 90, 118, 0, () => { c.globalAlpha = Math.sin(g * Math.PI); line('M0-7V7M-7 0H7', '#fff', 2); c.globalAlpha = 1; });
      });
    },
    widow() {
      const b = wave(1) * 3, sp = strike() * 20 + wind() * 6;
      at(0, b, 0, () => {
        for (let i = 0; i < 9; i++) tentacle(54 + i * 11.5, 148, Math.PI / 2 + (i - 4) * .1, 42 + (i % 2) * 9, 30, i % 2 ? '#2c2738' : '#3a3349', i * .8, { amp: .1 + strike() * .06, speed: 1.3, n: 8 });
        solid(`M${44 - sp * .5} 160Q64 92 84 68H116Q136 92 ${156 + sp * .5} 160 128 172 100 170T${44 - sp * .5} 160Z`, '#443b57', 1.1); line('M100 74V166M88 78Q80 118 76 162M112 78Q120 118 124 162', '#231e30', 2.4);
        limb([[72, 86], [52 - sp, 104 - wind() * 30], [54 - sp * 1.2, 124 - wind() * 60 - strike() * 20]], 13, 7, '#443b57', .5); hand(54 - sp * 1.2, 128 - wind() * 60 - strike() * 20, 3 + strike() * -1.6, .85, '#c9c4d6', .28);
        solid('M78 46Q78 20 100 20T122 46Q120 74 100 80 80 74 78 46Z', '#d8d2e0', .9); c.fillStyle = '#17101f'; both(() => c.fill(oval(90, 48, 7.4, 6.4, .2))); eye(90, 48, 3.8, '#ffc56e', { phase: 4 }); eye(110, 48, 3.8, '#ffc56e', { phase: 4 }); both(() => line(`M90 54Q88 ${64 + wave(1.5) * 3} 91 74`, '#6fb3bd', 2.4, .8)); c.fillStyle = '#3a1525'; c.fill(oval(100, 66, 4.5 + strike() * 2, 1.8 + strike() * 8));
        c.globalAlpha = .5; both(m => { const s = wave(1.2, m) * 5 - strike() * 16; solid(`M100 10Q70 10 66 46Q62 90 ${36 + s} 146Q${50 + s} 140 ${60 + s} 150 76 100 84 60 90 30 100 24Z`, '#8d84a8', .8); }); c.globalAlpha = 1;
        for (let i = 0; i < 5; i++) { const x = 80 + i * 10, y = 20 - Math.sin(i / 4 * Math.PI) * 9; solid(`M${x - 2.6} ${y}H${x + 2.6}V${y - 13}H${x - 2.6}Z`, '#efe6cd', .15); at(x, y - 14, 0, () => { c.fillStyle = '#ffb347'; c.fill(P('M0-11Q5-3 0 1-5-3 0-11Z')); }, 1 + wave(10, i) * .12); glow(x, y - 19, 14, '#ffbf5e', .8); } line('M76 22Q100 8 124 22', '#c79a43', 5);
        limb([[128, 86], [150 + sp * .3, 100 - strike() * 20], [160, 108 - strike() * 34]], 13, 7, '#443b57', .5); hand(161, 108 - strike() * 34, .5, .8, '#c9c4d6', .1, .8); lantern(162, 134 - strike() * 34, 1.35);
      });
    },
    dealer() {
      const b = wave(1.4) * 1.5;
      solid('M72 146H128L136 192H64Z', '#1b262a', .8);
      at(0, b, 0, () => {
        const arms = (m) => { const s = m ? -1 : 1; at(m ? 138 : 62, 92, 0, () => { c.scale(s, 1); const u = wind() * 22 - strike() * 30; limb([[4, 2], [-28, 12 - u * .4], [-40, -16 - u]], 16, 10, '#e7dec6', .5); hand(-41, -20 - u, -.25, .8, '#a8b29f', .22, .5); for (let i = 0; i < 5; i++) at(-42, -24 - u, -.75 + i * .33 + wave(1.6, i) * .04, () => playing(0, -20, 0, .95, i % 2, m)); limb([[4, 24], [-26, 46], [-12 - strike() * 26, 66]], 15, 10, '#e7dec6', .5); hand(-10 - strike() * 26, 68, 2.2 - strike(), .8, '#a8b29f', .3); }); };
        arms(0); arms(1);
        solid('M66 152Q60 104 74 86H126Q140 104 134 152Q100 160 66 152Z', '#e7dec6', .8); solid('M70 152Q66 108 80 86L100 122 120 86Q134 108 130 152Q100 160 70 152Z', '#234a3c', 1); line('M80 88 100 124 120 88', '#d6a146', 3); dot(100, 134, 3, '#d6a146'); dot(100, 146, 3, '#d6a146'); solid('M100 88 84 80V98ZM100 88 116 80V98Z', '#a53434', .3);
        solid('M92 66H108V84H92Z', '#8d9885', .3); solid('M78 46Q76 18 100 16T122 46Q122 72 100 76T78 46Z', '#b4bda8', 1); line('M84 58Q100 64 116 58M86 66Q100 72 114 66', '#7f8a78', 2.4, .8);
        c.globalAlpha = .82; solid('M66 44Q100 26 134 44 128 56 100 50 72 56 66 44Z', '#3f9a63', .5); c.globalAlpha = 1; line('M76 38Q100 24 124 38', '#17231f', 7); glow(88, 50, 13, '#ff6d4e', .9); glow(112, 50, 13, '#ff6d4e', .9); dot(88, 50, 2.6, '#ffb59c'); dot(112, 50, 2.6, '#ffb59c');
        for (let i = 0; i < 6; i++) { const u = (T * .45 + i / 6) % 1; at(48 + u * 104, 84 - Math.sin(u * Math.PI) * 92, u * 9, () => { c.globalAlpha = Math.sin(u * Math.PI) * .95; playing(0, 0, 0, .5, i % 2, i % 3 === 0); c.globalAlpha = 1; }); }
      });
    },
    diver() {
      const b = wave(1.1) * 2, st = strike() * 12;
      tentacle(140, 50, -.7, 130, 9, '#5b4a34', 0, { amp: .16, speed: 1, curl: 1.8 });
      both(m => { solid('M66 142H98V182H62Z', '#8a7a58', .8); solid('M56 176H100V194H52Q48 184 56 176Z', '#565f60', .6); line('M58 184H98', '#8d989a', 3); });
      at(100, 160, A * .08, () => { c.translate(-100, -160 + b); both(m => { const u = m ? st : -wind() * 18 + st * 2; limb([[60, 100], [34, 122 - wind() * 14], [34 - st * .4, 150 + u * .8]], 27, 21, '#9a8862', .8); solid(oval(34 - st * .4, 142 + u * .8, 13, 6), '#b98d45', .3); hand(34 - st * .4, 156 + u * .8, 3.2, 1.05, '#6d5136', .22, .4); });
        solid('M54 156Q46 104 66 90H134Q154 104 146 156Q100 168 54 156Z', '#a8956b', 1.3); solid('M50 100Q60 82 100 82T150 100Q142 116 100 118T50 100Z', '#b98d45', .7); for (let i = 0; i < 7; i++) dot(60 + i * 13.4, 106 + Math.sin(i / 6 * Math.PI) * 6, 3, '#6d4f1e'); line('M66 122V154M134 122V154', '#5b4a34', 7); solid('M78 126H122V148H78Z', '#565f60', .5); line('M84 134H116M84 141H104', '#8d989a', 2.5);
        solid(oval(100, 54, 44, 42), '#c79a4c', 1.5); line('M66 28Q80 14 104 13', '#fff0c4', 6, .6); both(() => { solid(oval(58, 56, 11, 14), '#8d6a2e', .4); solid(oval(57, 56, 7, 9), '#17343a', .2); }); solid('M90 6H110V18H90Z', '#8d6a2e', .3); solid(oval(100, 57, 29), '#8d6a2e', .5); c.save(); c.clip(oval(100, 57, 23)); c.fillStyle = '#0d3b41'; c.fillRect(70, 30, 60, 60);
        c.fillStyle = '#2c6f6a'; c.fillRect(70, 68 + wave(2) * 2, 60, 30); for (let i = 0; i < 3; i++) { const u = (T * .12 + i / 3) % 1; at(70 + u * 60, 50 + i * 9 + wave(3, i) * 3, 0, () => { solid('M9 0Q2-7-6 0L-12-5V5L-6 0Q2 7 9 0Z', ['#e8834f', '#e0ba62', '#d9d2ba'][i], .15); dot(4, -1, 1, '#111'); }); } for (let i = 0; i < 4; i++) { const u = (T * .5 + i / 4) % 1; dot(84 + i * 10, 84 - u * 46, 1.8, '#bfe4df99'); } c.restore();
        eye(90, 56, 4.6, '#ff6d4e', { phase: 2 }); eye(112, 56, 4.6, '#ff6d4e', { phase: 2 }); line('M100 34V80M77 57H123', '#b98d45', 3.4); line('M84 42Q90 37 97 37', '#fff', 3, .7); barnacles([[132, 34, 5], [138, 43, 3.6], [68, 128, 5]]);
      });
    },
    squid() {
      const p = wave(1.6), puff = 1 + p * .03 + wind() * .16;
      for (let i = 0; i < 8; i++) { const s = i - 3.5; tentacle(100 + s * 12, 116, Math.PI / 2 - s * .24, 92 + (i % 2) * 14 + strike() * 12, 19, i % 2 ? '#5a3f78' : '#6f4e8f', i * .9, { amp: .15 + strike() * .1, speed: 1.9, curl: -s * (.5 - strike() * .7), suck: '#d9a9cf' }); }
      at(100, 100, p * .03, () => { solid('M-46 14Q-64-36-34-70-16-94 6-92 42-88 52-46 58-10 46 16 24 34 0 34T-46 14Z', '#7c579f', 1.5); for (const [x, y, r] of [[-20, -62, 8], [8, -74, 6], [24, -52, 9], [-4, -48, 5], [36, -30, 5], [-32, -40, 5]]) dot(x, y, r + p, '#c98fc266');
        for (const x of [-27, 27]) { solid(oval(x, -10, 18, 19), '#8f68b3', .6); eye(x, -8, 12, '#ff9466', {}); } const m = strike(); c.fillStyle = '#160b20'; c.fill(oval(0, 19, 19 - m * 4, 4.5 + m * 14)); solid(`M-7 ${15 - m * 4}H7L0 ${24 - m * 2}Z`, '#d6a146', .25); solid(`M-6 ${24 + m * 8}H6L0 ${17 + m * 8}Z`, '#a8803a', .2);
        const k = wind(); for (const x of [-34, 34]) if (k > .05) solid(oval(x, 18, 15 * k, 13 * k), '#b98fd0', .4); }, puff);
      for (let i = 0; i < 5; i++) { const u = (T * .3 + i / 5) % 1; c.globalAlpha = (1 - u) * .75; dot(100 + Math.sin(i * 9) * 26 + wave(1, i) * 5, 126 + u * 62, 3 + u * 9 + strike() * 7, '#150a1c'); c.globalAlpha = 1; }
    },
    shark() {
      const b = wave(1.5) * 1.5, j = .1 + strike() * .5 + .03 * wave(2);
      solid('M58 150H142L148 194H52Z', '#262b3a', .7); line('M100 156V192', '#12151e', 3);
      at(100, 160, A * -.12, () => { c.translate(-100, -160 + b);
        limb([[142, 104], [162, 128], [146, 148]], 25, 18, '#333a50', .8); hand(142, 150, 4.6, .95, '#7d93a0', .1, .8); solid('M100 142H138V168H100Z', '#5f3d24', .5); line('M112 142Q119 132 126 142', '#2f1d10', 4); at(108, 141, -.3, () => solid('M-3 0H8V-9H-3Z', '#9ab58a', .15)); 
        solid('M48 158Q38 108 62 90H138Q162 108 152 158Q100 170 48 158Z', '#3a425b', 1.3); for (let i = 0; i < 9; i++) line(`M${60 + i * 10} 96L${55 + i * 11} 160`, '#6a7596', 1.4, .55); solid('M82 88H120L104 152Z', '#efe6cd', .4); solid('M96 94H108L112 136 102 148 94 136Z', '#a53434', .4); solid('M80 88 98 136 70 112ZM122 88 106 136 132 112Z', '#2a3044', .5); line('M66 118Q80 136 96 122', '#e8c46a', 3.4); dot(66, 118, 3, '#e8c46a');
        at(96, 84, 0, () => { at(-4, -6, j, () => { solid('M12-10Q-28-8-52 2-44 16-20 20 14 22 22 6Z', '#c9d3cc', .6); teeth(-46, 2, 56, 8, 11, 1); }); at(0, -6, -j * .45, () => { solid('M36 24Q50-34 14-62L22-88Q-6-80-14-58-50-44-74-12-66 0-46 0L6 4Q14 22 36 24Z', '#71899a', 1.2); solid('M-66-3Q-30-14 2 1L6 4-46 2Z', '#dfe5da', .2); teeth(-60, 0, 62, 9, 13, 0); solid('M-21 0-17 13-13 0Z', '#e8c46a', .15); eye(-22, -29, 6, '#ffd27a', { slit: 1 }); line('M-36-40-14-37', '#33444f', 6); dot(-60, -13, 2.2, '#2a3a44'); for (let i = 0; i < 3; i++) line(`M${15 + i * 7}-20Q${20 + i * 7}-8 ${14 + i * 7} 4`, '#3f525f', 3); }); at(-34, 8 + j * 26, j * .8, () => { solid('M-32-4H0V4H-32Z', '#7a4a28', .2); dot(-32, 0, 4, '#ff7a3c'); glow(-32, 0, 15 + wave(4) * 4, '#ff7a3c', 1); }); });
        const h = strike() * 40 - wind() * 18; limb([[58, 104], [34, 130 - wind() * 16], [30 - h * .3, 146 - h]], 25, 18, '#333a50', .8); hand(29 - h * .3, 142 - h, -.4, 1, '#7d93a0', .2, .5); for (let i = 0; i < 4; i++) { const y = 126 - h - i * 6 - Math.max(0, wave(2.4, 1)) * i * 5; solid(oval(28 - h * .3, y, 11, 4.6), i % 2 ? '#a53434' : '#e8c46a', .2); }
      });
    },
    pit() {
      const b = wave(1.1) * 2, L = -wind() * 40 + strike() * 26;
      both(() => solid('M62 158H98L96 194H54Z', '#1d1c26', .7));
      at(100, 170, A * .05, () => { c.translate(-100, -170 + b);
        for (let i = 0; i < 7; i++) { const e = tentacle(70 + i * 10, 62, -Math.PI / 2 + (i - 3) * .36, 62 + (i % 2) * 14, 15, i % 2 ? '#3f5a4a' : '#51705a', i * 1.1, { amp: .19, speed: 1.6, curl: (i - 3) * .25 }); dot(e[0], e[1], 5, '#51705a'); dot(e[0], e[1], 2.2, '#ff7d5e'); glow(e[0], e[1], 12, '#ff7d5e', .9); }
        solid('M20 164Q6 98 44 80 70 68 100 70T156 80Q194 98 180 164Q100 184 20 164Z', '#2c2a3a', 1.8); solid('M74 74H126L116 168H84Z', '#e7dec6', .5); solid('M92 82H108L116 142 100 158 84 142Z', '#8b2d2d', .6); dot(100, 108, 4.5, '#e8c46a'); solid('M76 74 96 148 58 116ZM124 74 104 148 142 116Z', '#201e2b', .7); for (let i = 0; i < 3; i++) solid(oval(140, 128 + i * 9, 3), '#e8c46a', .1);
        solid('M76 48Q74 22 100 20T124 48Q126 78 100 82T76 48Z', '#9aa88f', 1.1); line('M80 44 96 49M120 44 104 49', '#2f3b33', 7); eye(89, 53, 4.6, '#ff7d5e', { phase: 1 }); eye(111, 53, 4.6, '#ff7d5e', { phase: 1 }); c.strokeStyle = '#e8c46a'; c.lineWidth = 2.6; c.beginPath(); c.arc(111, 53, 9, 0, TAU); c.stroke(); line('M120 56Q132 70 126 92', '#e8c46a', 1.6); line('M108 30 118 62', '#6b7763', 2.6); c.fillStyle = '#1a0f0e'; c.fill(oval(100, 69, 13, 3.4 + strike() * 7)); teeth(89, 67, 22, 5, 4 + strike() * 3, 0); solid('M99 67H105V72H99Z', '#e8c46a', .1);
        both(m => { const y = 144 + (m ? L * .6 : L); limb([[38, 94], [10, 120 + L * .3], [18, y]], 40, 28, '#34324a', 1.1); solid(oval(18, y - 2, 17, 8), '#e7dec6', .3); at(18, y + 16, 0, () => { solid('M-20-10Q-24 14-12 20H14Q24 14 20-10Q0-18-20-10Z', '#9aa88f', .8); line('M-8 6V19M1 6V20M10 6V19', '#5f6d58', 2.4); line('M-18 7H18', '#e8c46a', 8); for (let i = 0; i < 4; i++) solid(`M${-19 + i * 10} 10 ${-14 + i * 10} 21 ${-9 + i * 10} 10Z`, '#e8c46a', .12); }); });
      });
    },
    fathom() {
      const b = wave(.8) * 3, ex = wave(.5) * 7;
      at(100, 82 + b, 0, () => { at(0, 0, T * .22 + strike() * 1.5, () => { solid(oval(0, 0, 92), '#4a2a1b', 1.5); for (let i = 0; i < 20; i++) { c.fillStyle = i === 0 ? '#2f7d54' : i % 2 ? '#a53434' : '#161e22'; c.beginPath(); c.arc(0, 0, 84, i * TAU / 20, (i + 1) * TAU / 20); c.arc(0, 0, 62, (i + 1) * TAU / 20, i * TAU / 20, true); c.fill(); } c.strokeStyle = '#d6a146'; c.lineWidth = 3.4; for (const r of [84, 62]) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } }); const a = -T * 1.3; dot(Math.cos(a) * 73, Math.sin(a) * 73, 5, '#fffbe9'); glow(Math.cos(a) * 73, Math.sin(a) * 73, 16, '#fff3c9', .8); });
      const reach = (x0, y0, x1, y1, x2, y2, rot, i) => { const s = strike() * (i % 2 ? 26 : 12), w = wave(.9, i * 1.7) * 5 - wind() * 14; limb([[x0, y0], [x1, y1 + w * .5], [x2 + (100 - x2) * s * .006, y2 + w + s]], 21, 12, '#1c2a30', .8); hand(x2 + (100 - x2) * s * .006, y2 + w + s, rot, 1.05, '#c8cdb8', .26, .2); };
      reach(56, 128, 14, 104, 2, 66, -.5, 0); reach(144, 128, 186, 104, 198, 66, .5, 1);
      at(0, b, 0, () => { solid('M4 200Q14 122 48 96 60 60 100 54T152 96Q186 122 196 200Z', '#16252b', 2); for (let i = 0; i < 6; i++) line(`M${22 + i * 5} 196Q${40 + i * 6} 130 ${70 + i * 4} 100M${178 - i * 5} 196Q${160 - i * 6} 130 ${130 - i * 4} 100`, '#0a1317', 3, .8);
        for (let i = 0; i < 14; i++) { const x = 34 + (i % 7) * 22, y = 158 + (i / 7 | 0) * 19, on = Math.sin(i * 7.3 + (T * .4 | 0) * (i + 1)) > -.35; c.fillStyle = on ? '#ffcf73' : '#0a1317'; c.fillRect(x - 4, y - 6, 8, 11); if (on) glow(x, y, 15, '#ffb84d', .65); }
        solid('M34 86Q100 22 166 86 100 146 34 86Z', '#0b1216', 1); solid('M44 86Q100 36 156 86 100 134 44 86Z', '#e6dcc2', .8); for (let i = 0; i < 6; i++) line(`M${54 + i} ${82 + i * 2}Q${66 + i * 2} ${80 + i * 3} ${76} ${78 + i * 4}M${146 - i} ${82 + i * 2}Q${134 - i * 2} ${80 + i * 3} 124 ${78 + i * 4}`, '#b3423a', 1.2, .55);
        solid(oval(100 + ex, 86, 27), '#c4372c', .8); for (let i = 0; i < 18; i++) at(100 + ex, 86, i * TAU / 18 + T * .1, () => line('M0-12V-24', i % 2 ? '#ff9d5a' : '#7d1b18', 2.4)); const s = 1 - strike() * .45 + wind() * .3; at(100 + ex, 86, 0, () => { c.fillStyle = '#080405'; c.fill(P('M0-17Q17-3 13 7 9 13 3 7L6 17H-6L-3 7Q-9 13-13 7-17-3 0-17Z')); }, s); dot(92 + ex, 76, 4.5, '#fff'); glow(100 + ex, 86, 62 + strike() * 50 + R * 14, '#ff5a3c', .55);
        const k = H > .3 || D > .1 ? .6 : (T * .16) % 1 < .02 ? 1 : wind() * .45; if (k) { c.save(); c.clip(P('M34 86Q100 22 166 86 100 146 34 86Z')); c.fillStyle = '#1c2f36'; c.fillRect(30, 30, 140, 50 * k + 6); c.fillRect(30, 146 - 60 * k, 140, 60); c.restore(); }
        line('M34 86Q100 22 166 86', '#d6a146', 5); for (let i = 0; i < 7; i++) at(52 + i * 16, 62 - Math.sin(i / 6 * Math.PI) * 20, (i - 3) * .24, () => solid('M-5 2-4-16 0-24 4-16 5 2Z', '#d6a146', .25)); });
      reach(46, 158, 8, 162, 22, 126, .35, 2); reach(154, 158, 192, 162, 178, 126, -.35, 3);
      for (let i = 0; i < 5; i++) { const x = 60 + i * 20, y = 140 + Math.abs(i - 2) * 4 + b + wave(1.3, i) * 3 - wind() * 8 + strike() * 18; playing(x, y, (i - 2) * .15, 1 + strike() * .25, i % 2, wind() < .2 && strike() < .1 && (T * .2 + i * .2) % 1 < .5); }
    },
  };

  // People, for story scenes.
  Object.assign(CAST, {
    ada() {
      const b = wave(1.3) * 1.5, tap = Math.max(0, wave(9)) * 5;
      solid('M26 200Q30 138 72 124H128Q170 138 174 200Z', '#27434e', 1.5); solid('M82 122 100 168 118 122Z', '#e7dec6', .5); line('M100 130V166', '#5b7f73', 3); solid('M88 108H112V130Q100 138 88 130Z', '#a9bfae', .4);
      at(0, b, 0, () => { solid('M60 78Q52 24 100 20T140 78Q146 112 128 122 134 80 100 60 66 80 72 122 54 112 60 78Z', '#5d3226', 1); solid('M72 70Q72 36 100 34T128 70Q126 106 100 114 74 106 72 70Z', '#bfd0bd', 1.1); solid('M70 66Q76 38 102 36 126 40 130 66 112 48 96 50 80 50 70 66Z', '#6f3c2c', .6);
        eye(88, 74, 5, '#bff3e6'); eye(112, 74, 5, '#bff3e6'); line('M80 65Q88 61 95 65M105 65Q112 61 120 65', '#4a271d', 3); solid('M99 78 97 89H103Z', '#a9bfae', .15); line('M92 99Q100 103 108 99', '#8a4a48', 3.4);
        line('M64 72Q62 18 100 16T136 72', '#c79a43', 6); both(() => { solid(oval(66, 76, 10, 15), '#1b2a30', .5); solid(oval(63, 76, 5, 9), '#c79a43', .3); }); for (const [x, y, a] of [[60, 50, -2.4], [66, 36, -2], [136, 44, -.8], [128, 30, -1.2]]) { limb([[x, y], [x + Math.cos(a) * 12, y + Math.sin(a) * 12], [x + Math.cos(a + .3) * 23, y + Math.sin(a + .3) * 23]], 6, 3, '#d9705c', .3); limb([[x + Math.cos(a) * 11, y + Math.sin(a) * 11], [x + Math.cos(a - .7) * 21, y + Math.sin(a - .7) * 21]], 4, 2.4, '#e88a72', .2); } });
      solid('M104 186H176V200H104Z', '#7d4a30', .4); solid(oval(156, 178, 9, 4), '#c79a43', .3); line('M118 184 156 179', '#e0ba62', 5); limb([[164, 160], [178, 172], [160, 172 + tap]], 17, 11, '#27434e', .5); hand(154, 172 + tap, -1.7, .7, '#bfd0bd', .2, .4); if (tap > 2) glow(156, 178, 24, '#9fe8ff', .8);
    },
    tom() {
      const b = wave(1.1) * 1.4;
      solid('M22 200Q28 140 70 126H130Q172 140 178 200Z', '#4a4338', 1.5); both(() => solid('M58 130 88 126 92 200H50Z', '#d9773a', .9)); both(() => line('M56 150H90M53 172H91', '#f0e6cf', 5)); solid('M88 122H112L108 200H92Z', '#e7dec6', .4); line('M96 134 100 128 104 134 102 170H98Z', '#1c3036', 5); solid('M87 108H113V128Q100 136 87 128Z', '#9fb8a8', .4);
      at(0, b, wave(.7) * .02, () => { solid('M68 70Q66 32 100 30T132 70Q132 104 100 116 68 104 68 70Z', '#b5c9b6', 1.2); both(() => solid(oval(67, 76, 6, 9), '#9fb8a8', .3)); solid('M64 66Q58 20 104 18 146 22 136 66 130 44 112 46 84 56 76 48 70 52 64 66Z', '#3b3226', .8); limb([[84, 30], [76, 14 + wave(1.6) * 3], [66, 10 + wave(1.6, 1) * 4]], 9, 3, '#3b3226', .3);
        eye(87, 74, 5.2, '#d7f0c4'); eye(113, 74, 5.2, '#d7f0c4'); line('M79 64Q87 60 95 66M105 66Q113 60 121 64', '#3b3226', 3); solid('M99 78 96 90H104Z', '#9fb8a8', .15); line('M91 101Q100 98 109 101', '#7c4a48', 3.2); for (let i = 0; i < 6; i++) { const u = (T * .4 + i / 6) % 1; c.globalAlpha = 1 - u; dot(72 + i * 11, 112 + u * 40, 2, '#a9e4e0'); c.globalAlpha = 1; } });
      barnacles([[60, 146, 5], [142, 164, 6], [136, 154, 4]]);
    },
  });

  /* ---------- one frame ---------- */
  const FOG = [['#0d3f49', '#8ff0dc'], ['#3a1f1a', '#ffd9a0'], ['#101d1c', '#ffb196']];
  function draw(ctx, kind, time, act = 0, pose = {}) {
    c = ctx; T = time; A = pose.A || 0; H = pose.H || 0; D = pose.D || 0; R = pose.R || 0; glows = [];
    const k = c.canvas.width / W; c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, HT);
    if (D >= 1) return;
    c.save(); c.translate(OX + 100, OY + 190); c.rotate(D * .22); c.translate(Math.sin(T * 60) * H * 3, D * 46 - strike() * -8); c.scale(1 + H * .07 + strike() * .07, 1 - H * .09 + strike() * .05 - D * .12); c.translate(-100, -190);
    CAST[kind](); c.restore();
    // Shared light: act haze from below, a cool key from above, and slow ripples across everything.
    const [fog, key] = FOG[act]; c.globalCompositeOperation = 'source-atop'; let g = c.createLinearGradient(0, 90, 0, HT); g.addColorStop(0, fog + '00'); g.addColorStop(1, fog + 'cc'); c.fillStyle = g; c.fillRect(0, 0, W, HT);
    g = c.createLinearGradient(30, 0, 170, 170); g.addColorStop(0, key + '3a'); g.addColorStop(.6, key + '00'); c.fillStyle = g; c.fillRect(0, 0, W, HT);
    c.strokeStyle = key; c.globalAlpha = .045; c.lineWidth = 9; for (let i = 0; i < 6; i++) { c.beginPath(); for (let x = 0; x <= W; x += 28) c.lineTo(x, i * 44 + ((T * 9) % 44) + Math.sin(x * .045 + T * 1.3 + i * 2) * 9); c.stroke(); } c.globalAlpha = 1;
    if (R) { c.fillStyle = '#ff3a1e'; c.globalAlpha = .1 + .07 * Math.sin(T * 5); c.fillRect(0, 0, W, HT); }
    if (H) { c.fillStyle = '#fff4dc'; c.globalAlpha = H * .7; c.fillRect(0, 0, W, HT); }
    c.globalCompositeOperation = 'destination-over'; c.globalAlpha = .42 * (1 - D); c.fillStyle = '#000'; c.beginPath(); c.ellipse(OX + 100, OY + 191, 74, 8, 0, 0, TAU); c.fill();
    c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
    for (const [m, x, y, r, col, a] of glows) { c.setTransform(m); c.globalAlpha = Math.max(0, Math.min(1, a * .75)) * (1 - D); c.drawImage(halo(col), x - r, y - r, r * 2, r * 2); }
    c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1;
    if (D) { // dissolves from the feet up
      c.globalCompositeOperation = 'destination-out'; g = c.createLinearGradient(0, HT * (1.25 - D * 1.5), 0, HT * (1.55 - D * 1.5)); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, W, HT);
      for (let i = 0; i < 46; i++) { c.beginPath(); c.arc((i * 71) % W, (i * 53) % HT, Math.max(0, D * 30 - (i % 7) * 3), 0, TAU); c.fill(); }
    }
    c.globalCompositeOperation = 'source-over';
  }
  return { reset: () => halos.clear(), draw, W, HT, kinds: Object.keys(CAST) };
})();
