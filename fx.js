// Visual effects only. Nothing here changes the run, and with reduced motion every effect is skipped.
// Game flow waits on timers, never on an animation finishing, so a hidden tab cannot lock the game.
const fxBox = document.querySelector('#fx');
const mid = el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
function go(el, frames, ms, o = {}) {
  if (el && !calm.matches) el.animate(frames, { easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both', ...o, duration: ms / meta.speed, delay: (o.delay || 0) / meta.speed });
}
function bit(cls, { x, y }, frames, ms, o = {}, text = '') {
  if (calm.matches) return;
  const d = document.createElement('div');
  d.className = 'bit ' + cls; d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px';
  fxBox.append(d); go(d, frames, ms, o);
  setTimeout(() => d.remove(), (ms + (o.delay || 0)) / meta.speed + 60);
}
function burst(el, cls, n = 14, reach = 90) {
  if (!el) return;
  const at = mid(el);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.3, d = reach * (.4 + Math.random() * .8), x = Math.cos(a) * d, y = Math.sin(a) * d - (cls === 'bubble' ? reach * .7 : 0);
    bit(cls, at, [{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${x}px,${y}px) scale(.2)`, opacity: 0 }], 450 + Math.random() * 450);
  }
}
function coins(from, el, gained) {
  const to = mid(el), n = Math.min(12, Math.ceil(gained / 4));
  for (let i = 0; i < n; i++) {
    const x = (Math.random() - .5) * 130, y = -40 - Math.random() * 70;
    bit('coin', from, [{ transform: 'translate(0,0) rotateY(0)', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotateY(360deg)`, opacity: 1, offset: .4 }, { transform: `translate(${to.x - from.x}px,${to.y - from.y}px) rotateY(900deg) scale(.6)`, opacity: 1 }], 750, { delay: i * 35, easing: 'ease-in-out' });
  }
}
function countUp(el, a, b) {
  if (calm.matches) return;
  const t0 = performance.now(), ms = 800 / meta.speed;
  el.textContent = a;
  const id = setInterval(() => { const t = Math.min(1, (performance.now() - t0) / ms); el.textContent = Math.round(a + (b - a) * t); if (t === 1) clearInterval(id); }, 30);
}
function slash(el, n, cls = '') {
  if (!el) return;
  const at = mid(el);
  for (let i = 0; i < n; i++) bit('slash ' + cls, { x: at.x + (Math.random() - .5) * 60, y: at.y + (Math.random() - .5) * 60 },
    [-1, 1].map((d, j) => ({ transform: `translate(-50%,-50%) rotate(${-55 + i * 47}deg) scaleX(${j ? 1 : 0}) translateX(${d * 30}px)`, opacity: j ? 0 : 1 })), 340, { delay: i * 70 });
}
const flash = cls => bit('flash ' + cls, { x: 0, y: 0 }, [{ opacity: 1 }, { opacity: 0 }], 420);
const banner = text => bit('banner', { x: innerWidth / 2, y: innerHeight * .4 }, [
  { transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .2 },
  { transform: 'translate(-50%,-50%) scale(1.04)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 0 }], 1100, {}, text);

// A copy of an element that can keep moving after the screen underneath has changed.
function ghost(el) {
  if (calm.matches) return null;
  const r = el.getBoundingClientRect(), g = el.cloneNode(true);
  g.classList.add('carried');
  Object.assign(g.style, { left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px' });
  fxBox.append(g);
  return g;
}
// Lifts the ghost to the middle of the screen, then drops it into the element that now holds the item.
function deliver(g, to, burstCls = 'spark') {
  if (!g) return;
  const a = mid(g), b = mid(to), x = (innerWidth / 2 - a.x) * .5, y = (innerHeight * .42 - a.y) * .5;
  go(g, [{ transform: 'none' }, { transform: `translate(${x}px,${y}px) scale(1.18) rotate(-3deg)`, offset: .4 }, { transform: `translate(${x}px,${y}px) scale(1.18) rotate(-3deg)`, offset: .55 },
    { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(.12) rotate(14deg)`, opacity: .5 }], 850);
  if (to.dataset.charm) to.style.visibility = 'hidden';
  setTimeout(() => { g.remove(); to.style.visibility = ''; kick(to, 'pop'); burst(to, burstCls, 18, 80); }, 850 / meta.speed);
}
function burnUp(g) {
  if (!g) return;
  go(g, [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'translateY(-26px) scale(1.15)', filter: 'brightness(1.7) sepia(1) saturate(5)', offset: .45 }, { transform: 'translateY(-70px) scale(.7) rotate(9deg)', filter: 'brightness(.2)', opacity: 0 }], 900);
  setTimeout(() => burst(g, 'ember', 24, 120), 330 / meta.speed); setTimeout(() => g.remove(), 920 / meta.speed);
}
// Played cards fly at whatever they affect: black at the foe, red at your ward.
function launch(el, to, delay) {
  const a = mid(el), b = mid(to);
  go(el, [{ transform: 'translateY(-44px)' }, { transform: 'translateY(-74px) scale(1.06)', offset: .3 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y - 44}px) scale(.25) rotate(200deg)`, opacity: .9, offset: .97 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y - 44}px) scale(.2)`, opacity: 0 }], 360, { delay, easing: 'ease-in' });
}
// The lantern walks from the current room to the next one.
async function walk(from, to) {
  if (calm.matches) return;
  const b = mid(to), a = from ? mid(from) : { x: b.x - 90, y: b.y };
  setBusy(true); sfx.tap();
  bit('lantern', a, [{ transform: 'translate(-50%,-50%)' }, { transform: `translate(calc(-50% + ${(b.x - a.x) / 2}px), calc(-50% + ${(b.y - a.y) / 2 - 22}px))`, offset: .5 }, { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px))` }], 480, { easing: 'ease-in-out' });
  await wait(480); setBusy(false);
}
// Bulkhead doors close, the screen changes behind them, and they open again.
async function curtain(title, line, change) {
  if (calm.matches) { change(); toast(line); return; }
  setBusy(true); sfx.door();
  const el = document.createElement('div');
  el.className = 'curtain'; el.innerHTML = '<i></i><i></i><div><strong></strong><p class="story"></p></div>';
  el.querySelector('strong').textContent = title; el.querySelector('p').textContent = line;
  document.body.append(el);
  const [l, r] = el.querySelectorAll('i'), words = el.querySelector('div');
  go(l, [{ transform: 'translateX(-101%)' }, { transform: 'none' }], 420, { easing: 'cubic-bezier(.6,0,.9,.6)' }); go(r, [{ transform: 'translateX(101%)' }, { transform: 'none' }], 420, { easing: 'cubic-bezier(.6,0,.9,.6)' });
  go(words, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 350, { delay: 380 });
  await wait(1750);
  change(); setBusy(true); sfx.door();
  go(words, [{ opacity: 1 }, { opacity: 0 }], 200); go(l, [{ transform: 'none' }, { transform: 'translateX(-101%)' }], 520); go(r, [{ transform: 'none' }, { transform: 'translateX(101%)' }], 520);
  await wait(520); el.remove(); setBusy(false);
}
// The water closes over a lost run.
async function flood(change) {
  if (calm.matches) return change();
  const el = document.createElement('div'); el.className = 'flood'; document.body.append(el);
  go(el, [{ transform: 'translateY(104%)' }, { transform: 'none' }], 1100, { easing: 'ease-in' }); await wait(1300);
  change(); go(el, [{ opacity: 1 }, { opacity: 0 }], 900); setTimeout(() => el.remove(), 920 / meta.speed);
}
function fanfare() {
  for (let i = 0; i < 60; i++) bit(i % 3 ? 'coin' : 'bubble', { x: Math.random() * innerWidth, y: innerHeight + 20 }, [{ transform: 'none', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 160}px,${-innerHeight * (.6 + Math.random() * .6)}px) rotateY(1400deg)`, opacity: 0 }], 2200 + Math.random() * 1600, { delay: Math.random() * 1600, easing: 'ease-out' });
}

/* ---------- opening ---------- */
const dots = (y, from, to, step, r) => { let s = ''; for (let x = from; x <= to; x += step) s += `<circle cx="${x}" cy="${y}" r="${r}"/>`; return s; };
const INTRO = `<svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice"><defs>
  <linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050d14"/><stop offset="1" stop-color="#1c3b47"/></linearGradient>
  <linearGradient id="isea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c5560"/><stop offset=".5" stop-color="#0c2d35"/><stop offset="1" stop-color="#050f13"/></linearGradient></defs>
  <g class="world"><rect x="-400" width="1600" height="260" fill="url(#isky)"/><g fill="#f0e6cf" opacity=".7">${dots(40, 60, 760, 97, 1)}${dots(82, 20, 780, 131, 1.3)}${dots(120, 90, 760, 173, .9)}</g><circle cx="640" cy="80" r="26" fill="#f0e6cf"/>
  <rect x="-400" y="232" width="1600" height="1100" fill="url(#isea)"/>
  <path d="M-400 1240Q-100 1180 160 1226T560 1216 900 1230 1200 1210V1400H-400Z" fill="#03090b"/>
  <g class="ship"><path d="M-214-40 222-40Q206-4 176 24H-184Q-206-8-214-40Z" fill="#0d1c22"/><path d="M-206-26H214L210-18H-203Z" fill="#a5432f"/>
    <path d="M-160-40V-62H-132V-82H-104V-100H120V-82H146V-62H172V-40Z" fill="#d9cfb5"/><path d="M-70-100V-148H-40V-100ZM-6-100V-148H24V-100ZM58-100V-148H88V-100Z" fill="#a5432f"/><path d="M-70-148H-40V-138H-70ZM-6-148H24V-138H-6ZM58-148H88V-138H58Z" fill="#0d1c22"/>
    <path d="M-150-62V-150M156-62V-150M-150-150-55-148M156-150 73-148" stroke="#0d1c22" stroke-width="2.5" fill="none"/>
    <g class="lights" fill="#ffd27a">${dots(-90, -92, 110, 14, 3)}${dots(-51, -148, 162, 14, 3)}${dots(-4, -180, 170, 22, 3.4)}</g><g class="casino" fill="#ffc14f">${dots(-72, -120, 136, 16, 4)}</g></g>
  <rect class="tide" x="-400" y="232" width="1600" height="1100" fill="#124049" opacity=".42"/>
  <path class="wave" d="M-400 236q25-9 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" stroke="#8fc7c6" stroke-width="2.5"/>
  <g class="air" fill="none" stroke="#bfe4df" stroke-width="1.5">${Array.from({ length: 34 }, (_, i) => `<circle cx="${230 + Math.random() * 340}" cy="${560 + Math.random() * 1000}" r="${2 + i % 5}"/>`).join('')}</g></g></svg>
  <p class="story">The <em>Meridian</em> went down with every table still running.</p><p class="story">The House never closed.</p><small>Click or press any key to skip</small>`;
function intro() {
  if (calm.matches || document.querySelector('#intro')) return;
  const el = document.createElement('div'); el.id = 'intro'; el.innerHTML = INTRO; document.body.append(el);
  let over = false;
  const end = e => {
    if (over) return; over = true;
    if (e) wake();
    e?.preventDefault(); e?.stopPropagation();
    clearTimeout(timer); removeEventListener('keydown', end, true); removeEventListener('click', end, true);
    delete app.dataset.screen; render(); // replays the title's own entrance
    el.classList.add('out'); setTimeout(() => el.remove(), 700);
  };
  const timer = setTimeout(end, 8200);
  addEventListener('keydown', end, true); addEventListener('click', end, true);
}
