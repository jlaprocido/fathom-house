// Screens, input, animation, sound, saving. All rules live in engine.js.
const E = Engine, { HANDS, MARKS, CHARMS, FOES, RUNNERS, EVENTS, ACTS } = E;
const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: play on, unsaved */ } };

const meta = { runs: 0, wins: 0, best: 0, unlocked: ['gambler'], maxDepth: 0, speed: 1, quiet: false, sort: 'rank', helped: false, ...load('fathom.meta') };
// Follows the system setting until the player picks one in the menu.
const calm = { get matches() { return meta.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches; } };
document.body.classList.toggle('calm', calm.matches);
const saveMeta = () => store('fathom.meta', meta);
let G = null, sel = new Set(), busy = false, shownHand = new Set(), menu = { runner: 'gambler', depth: 0 }, news = [];

/* ---------- sound ---------- */
let ac, drone;
function wake() {
  if (ac) return;
  ac = new AudioContext();
  drone = ac.createGain(); drone.gain.value = meta.quiet ? 0 : .025; drone.connect(ac.destination);
  for (const f of [55, 55.4, 82.5]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(drone); o.start(); }
}
function tone(f, d = .12, type = 'sine', v = .12, to = f, at = 0) {
  if (!ac || meta.quiet) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sfx = {
  tap: () => tone(520, .05, 'triangle', .1, 380), deal: () => tone(240, .07, 'triangle', .1, 480),
  tick: i => tone(330 * 2 ** (Math.min(i, 24) / 12), .12, 'triangle', .16), charm: i => { tone(495 * 2 ** (Math.min(i, 24) / 12), .18, 'sine', .16); },
  door: () => { tone(90, .3, 'sawtooth', .1, 45); tone(60, .5, 'sine', .25, 30, .3); }, burn: () => tone(700, .5, 'sawtooth', .05, 90),
  slam: big => { tone(150, .35, 'sawtooth', .16, 36); tone(70, .5, 'sine', big ? .5 : .3, 28); }, ward: () => tone(300, .25, 'sine', .14, 620), hurt: () => { tone(190, .3, 'square', .1, 50); },
  win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, .3, 'triangle', .13, f, i * .09)), lose: () => [294, 247, 196, 98].forEach((f, i) => tone(f, .6, 'sine', .18, f * .97, i * .25)), coin: () => { tone(880, .08, 'square', .05); tone(1320, .16, 'square', .05, 1320, .07); },
};

/* ---------- pieces ---------- */
const GLYPH = { S: '♠\uFE0E', C: '♣\uFE0E', H: '♥\uFE0E', D: '♦\uFE0E', X: '✕' };
const SUIT = { S: 'Spades', C: 'Clubs', H: 'Hearts', D: 'Diamonds' };
const FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }, FACES = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const face = r => r ? FACE[r] || r : '–';
const pct = (a, b) => Math.max(0, Math.min(100, a / b * 100));
const NODE = { fight: ['⚔\uFE0E', 'Fight'], elite: ['☠\uFE0E', 'Elite: harder, drops a charm'], event: ['?', 'Unknown'], shop: ['$', 'Shop'], rest: ['☾\uFE0E', 'Rest'], treasure: ['◆\uFE0E', 'Treasure'], boss: ['♚\uFE0E', 'Boss'] };

function card(c, { a, v = c.id, cls = '', i = 0, off } = {}) {
  const label = c.r ? `${FACES[c.r] || c.r} of ${SUIT[c.s]}${c.e ? ', ' + MARKS[c.e].n : ''}` : 'Barnacle, worthless';
  const tag = a ? 'button' : 'div';
  const tip = c.e ? MARKS[c.e].d : c.r ? '' : 'Worthless. Discard it. Gone after the fight.';
  return `<${tag} class="card s${c.s} ${c.e || ''} ${cls}" style="--i:${i}" ${a ? `data-a="${a}" data-v="${v}"` : 'role="img"'} data-id="${c.id ?? ''}" aria-label="${label}" ${tip ? `data-tip="${tip}"` : ''} ${off ? 'disabled' : ''}>
    <b>${face(c.r)}</b><u>${GLYPH[c.s]}</u><s>${GLYPH[c.s]}</s>${c.e ? `<em>${MARKS[c.e].n}</em>` : ''}</${tag}>`;
}
const price = (n, sold) => n == null ? '' : `<span class="price">${sold ? 'Sold' : n + ' gold'}</span>`;
function offerCharm(k, a, v, { cost, sold, off } = {}) {
  const c = CHARMS[k];
  return `<button class="offer r${c.r}" data-a="${a}" data-v="${v}" ${sold || off ? 'disabled' : ''}><i>${c.g}\uFE0E</i><strong>${c.n}</strong><p>${c.d}</p><small class="dim">${E.RARITY[c.r]} charm</small>${price(cost, sold)}</button>`;
}
function offerCard(c, a, v, { cost, sold, off } = {}) {
  return `<button class="offer" data-a="${a}" data-v="${v}" ${sold || off ? 'disabled' : ''}>${card(c)}<p>${c.e ? MARKS[c.e].d : 'Add to your deck'}</p>${price(cost, sold)}</button>`;
}
function offerChart(h, a, v, { cost, sold, off } = {}) {
  const H = HANDS[h], lv = G.levels[h];
  return `<button class="offer" data-a="${a}" data-v="${v}" ${sold || off ? 'disabled' : ''}><strong>Chart: ${H.n}</strong><p>Level ${lv} to ${lv + 1}</p><p>+${H.lc} chips and +${H.lm} Mult every time you play it</p><small class="dim">Played ${G.counts[h] || 0} times</small>${price(cost, sold)}</button>`;
}
function topbar() {
  const slots = Array.from({ length: E.SLOTS }, (_, i) => {
    const m = G.charms[i], c = m && CHARMS[m.k];
    return m ? `<button class="charm r${c.r}" data-a="charm" data-v="${i}" data-charm="${m.k}" data-tip="${c.d}${m.k === 'tally' ? ` (now ${m.n} slain)` : ''}" aria-label="${c.n}: ${c.d}"><i>${c.g}\uFE0E</i><span>${c.n}</span></button>` : '<div class="charm empty"><span>Empty</span></div>';
  }).join('');
  const row = G.pos ? G.pos.r + 1 : 0;
  return `<header class="top"><div class="place">${ACTS[G.act].n}<small>Deck ${G.act + 1} of 3, room ${row} of 8${G.depth ? `, depth ${G.depth}` : ''}</small></div>
    <div class="num"><small>HP</small><span id="hp">${G.hp}</span>/${G.maxHp}</div><div class="num"><small>Gold</small><span id="gold">${G.gold}</span></div>
    <div class="charms">${slots}</div><button class="btn" data-a="deck">Deck ${G.deck.length}</button><button class="btn" data-a="hands">Hands</button><button class="btn" data-a="menu">Menu</button></header>`;
}
const page = (title, body, story = '') => `${topbar()}<main class="page"><h2>${title}</h2>${story ? `<p class="story">${story}</p>` : ''}${body}</main>`;

/* ---------- screens ---------- */
const SCREENS = {
  title() {
    const run = load('fathom.run');
    const cards = Object.entries(RUNNERS).map(([k, r]) => {
      const open = meta.unlocked.includes(k);
      return `<button class="runner ${menu.runner === k ? 'on' : ''}" aria-pressed="${menu.runner === k}" data-a="runner" data-v="${k}" ${open ? '' : 'disabled'}><strong>${r.n}</strong> ${r.hp} HP<span>${open ? r.d : 'Locked. ' + r.unlock + '.'}</span></button>`;
    }).join('');
    return `<main class="page title"><div><h1 aria-label="Fathom House">${['Fathom', 'House'].map((w, i) => `<span aria-hidden="true">${[...w].map((c, j) => `<i style="--i:${i * 6 + j}">${c}</i>`).join('')}</span>`).join(' ')}</h1><p class="story" style="margin-top:24px">The liner sank mid-hand. The House never closed. Play poker for your life, three decks down.</p>
      <p class="dim" style="margin-top:18px">${meta.runs ? `${meta.runs} run${meta.runs === 1 ? '' : 's'}, ${meta.wins} won, best hand ${meta.best} damage` : ''}</p></div>
      <div class="right">${run?.v === 1 ? '<button class="btn go" data-a="resume">Continue your run</button>' : ''}${cards}
      ${meta.maxDepth ? `<div class="depth"><button class="btn" data-a="depth" data-v="-1" aria-label="Shallower">−</button><div><strong>Depth ${menu.depth}</strong><br><small class="dim">Foes have ${menu.depth * 12}% more HP and hit ${menu.depth * 7}% harder</small></div><button class="btn" data-a="depth" data-v="1" aria-label="Deeper">+</button></div>` : ''}
      <button class="btn ${run ? '' : 'go'}" data-a="start">${run ? 'Abandon it and start a new run' : 'Take a seat'}</button><div class="row small"><button class="btn" data-a="help">How to play</button><button class="btn" data-a="key">Progress key</button>${calm.matches ? '' : '<button class="btn" data-a="intro">Watch intro</button>'}<button class="btn" data-a="motion">Motion: ${calm.matches ? 'reduced' : 'full'}</button></div></div></main>`;
  },
  boon: () => page('Something in your coat pocket', `<div class="row">${G.boons.map(k => offerCharm(k, 'boon', k)).join('')}</div>`, 'You wake at the top of the grand stair with seawater in your lungs and one of these in your hand. Which was it?'),
  map() {
    const open = E.available(G), at = (r, c) => [(r + .5) / 8 * 100, r === 7 ? 50 : (c + .5) / 4 * 100];
    let lines = '', nodes = '';
    G.map.forEach((row, r) => row.forEach((n, c) => {
      if (!n) return;
      const [x, y] = at(r, c), can = open.some(o => o.r === r && o.c === c), done = G.path[r] === c;
      n.next.forEach(t => { const [X, Y] = at(r + 1, t); lines += `<line class="${done && G.path[r + 1] === t ? 'done' : ''}" x1="${x}" y1="${y}" x2="${X}" y2="${Y}"/>`; });
      nodes += `<button class="node ${n.t} ${can ? 'open' : ''} ${done ? 'done' : ''}" style="--i:${r};left:${x}%;top:${y}%" data-a="go" data-v="${r},${c}" title="${NODE[n.t][1]}" aria-label="Room ${r + 1}: ${NODE[n.t][1]}" ${can ? '' : 'disabled'}>${NODE[n.t][0]}</button>`;
    }));
    return page(ACTS[G.act].n, `<div class="mapwrap"><div class="map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes}</div></div>
      <div class="legend">${Object.values(NODE).map(([g, t]) => `<span><i>${g}</i>${t}</span>`).join('')}</div>`, G.pos ? '' : ACTS[G.act].intro);
  },
  fight() {
    const B = G.fight;
    const foes = B.enemies.map((e, i) => {
      const F = FOES[e.k], m = E.intent(e), hit = E.hitOf(G, e), big = B.type === 'boss' || F.rule === 'small' || e.k === 'pit';
      const chips = [m.atk && `<span class="atk">${hit}${m.x ? ` × ${m.x}` : ''}</span>`, m.ward && `<span>Ward ${m.ward}</span>`, m.rage && `<span>Rage +${m.rage}</span>`, m.mute && '<span>Mutes a suit</span>', m.chill && `<span>Chills ${m.chill}</span>`, m.snag && '<span>−1 discard</span>', m.junk && `<span>${m.junk} barnacle${m.junk > 1 ? 's' : ''}</span>`].filter(Boolean).join('');
      return `<button class="foe ${big ? 'boss' : ''} ${i === B.target ? 'target' : ''} ${e.hp <= 0 ? 'dead' : ''}" data-a="target" data-v="${i}" ${e.hp <= 0 ? 'disabled' : ''} aria-label="Target ${F.n}, ${e.hp} HP, plans ${m.n}${hit ? ` for ${hit}${m.x ? ` times ${m.x}` : ''}` : ''}">
        <div class="intent"><small>${m.n}</small>${chips}</div><svg viewBox="0 0 200 200" aria-hidden="true">${ART[e.k]}</svg><div class="name">${F.n}</div>${F.rule ? `<div class="rule">${E.RULES[F.rule]}${F.rule === 'most' && B.marked ? ` (${HANDS[B.marked].n})` : ''}</div>` : ''}
        <div class="bar"><i class="ghost" style="width:${pct(e.hp, e.maxHp)}%"></i><i class="fill" style="width:${pct(e.hp, e.maxHp)}%"></i><span>${e.hp} / ${e.maxHp}</span></div>
        <div class="status">${e.ward ? `<span class="w">Ward ${e.ward}</span>` : ''}${e.burn ? `<span class="f">Burn ${e.burn}</span>` : ''}${e.rage ? `<span class="r">Rage ${e.rage}</span>` : ''}</div></button>`;
    }).join('');
    const order = B.hand.map(id => E.cardOf(G, id)).sort((a, b) => meta.sort === 'rank' ? b.r - a.r || a.s.localeCompare(b.s) : 'SCHDX'.indexOf(a.s) - 'SCHDX'.indexOf(b.s) || b.r - a.r);
    let fresh = 0;
    const hand = order.map(c => card(c, { a: 'card', i: shownHand.has(c.id) ? 0 : fresh++, cls: [shownHand.has(c.id) ? '' : 'deal', sel.has(c.id) ? 'sel' : '', c.s === B.mute ? 'muted' : '', B.locked.includes(c.id) ? 'locked' : ''].join(' ') })).join('');
    shownHand = new Set(B.hand);
    return `${topbar()}<main class="fight act${G.act}"><section class="stage" aria-label="Enemies">${foes}</section><section class="table">
      <div class="tally"><div class="type" id="type" aria-live="polite"></div><div class="sum"><div class="k"><small>Black</small><span id="blk"></span></div><div class="h"><small>Red</small><span id="red"></span></div><div class="m"><small>Mult</small><span id="mul"></span></div></div>
        <div><div class="out"><span class="a">Strike <b id="atk"></b></span><span class="w">Ward <b id="def"></b></span></div></div>
        <div class="me"><div class="bar"><i id="hpbar" style="width:${pct(G.hp, G.maxHp)}%"></i><span id="hptext">${G.hp} / ${G.maxHp} HP</span></div><div class="line"><span>Ward <b id="ward">${B.ward}</b></span><span id="threat"></span></div></div></div>
      <div class="hand" role="group" aria-label="Your hand">${hand}</div>
      <div class="acts"><button class="btn go" data-a="play" id="bplay">Play hand<br><small>${B.plays} left</small></button><button class="btn" data-a="discard" id="bdisc">Discard <small>${B.discards} left</small></button><button class="btn" data-a="end">End turn</button><button class="btn" data-a="sort">Sort by ${meta.sort === 'rank' ? 'suit' : 'rank'}</button></div></section></main>`;
  },
  reward() {
    const R = G.reward, full = G.charms.length >= E.SLOTS;
    return page(R.boss ? 'The stair goes further down' : G.map[G.pos.r][G.pos.c].t === 'treasure' ? 'Treasure' : 'Winnings', `${news.map(n => `<p><strong>${n}</strong></p>`).join('')}<p>You pocketed ${R.gold} gold.${R.boss ? ' You recovered half your HP.' : ''}</p>
      ${R.charms.length ? `<div><p style="margin-bottom:10px"><strong>Take one charm</strong>${full ? '. Your slots are full: click a charm up top to sell it.' : ''}</p><div class="row">${R.charms.map((k, i) => offerCharm(k, 'take', 'charms,' + i, { off: full })).join('')}</div></div>` : ''}
      ${R.items.length ? `<div><p style="margin-bottom:10px"><strong>Take one of these</strong></p><div class="row">${R.items.map((it, i) => it.card ? offerCard(it.card, 'take', 'items,' + i) : offerChart(it.chart, 'take', 'items,' + i)).join('')}</div></div>` : ''}
      <div><button class="btn ${R.items.length || (R.charms.length && !full) ? '' : 'go'}" data-a="leave">${R.boss ? 'Go down' : R.items.length || R.charms.length ? 'Leave the rest' : 'Back to the map'}</button></div>`);
  },
  shop() {
    const S = G.shop, poor = p => G.gold < p, full = G.charms.length >= E.SLOTS;
    return page('The Gift Shop', `<div class="row">${S.charms.map((c, i) => offerCharm(c.k, 'buy', 'charms,' + i, { cost: c.price, sold: c.sold, off: poor(c.price) || full })).join('')}${S.charts.map((c, i) => offerChart(c.chart, 'buy', 'charts,' + i, { cost: c.price, sold: c.sold, off: poor(c.price) })).join('')}</div>
      <div class="row">${S.cards.map((c, i) => offerCard(c.card, 'buy', 'cards,' + i, { cost: c.price, sold: c.sold, off: poor(c.price) })).join('')}</div>
      ${full ? '<p>Your charm slots are full. Click a charm up top to sell it.</p>' : ''}
      <div class="row"><button class="btn" data-a="bheal" ${S.healed || poor(30) ? 'disabled' : ''}>Heal 30% <small>30 gold</small></button><button class="btn" data-a="bremove" ${poor(E.removeCost(G)) || G.deck.length <= E.MIN_DECK ? 'disabled' : ''}>Remove a card <small>${E.removeCost(G)} gold</small></button><button class="btn go" data-a="leave">Leave</button></div>`,
      '"Everything is authentic," says the clerk. Barnacles have grown over her name badge. "Everything is yours, actually."');
  },
  rest: () => page('A Dry Cabin', `<div class="opts"><button class="btn" data-a="rest" data-v="sleep">Sleep<small>Heal ${Math.round(G.maxHp * .35)} HP</small></button><button class="btn" data-a="rest" data-v="etch">Etch a card<small>Mark it ${MARKS[G.rest.mark].n}: ${MARKS[G.rest.mark].d}</small></button><button class="btn" data-a="rest" data-v="remove" ${G.deck.length <= E.MIN_DECK ? 'disabled' : ''}>Burn a card<small>Remove it from your deck</small></button></div>`,
    'The bed is made. The porthole shows stars, which it should not. For once, nothing asks you to bet.'),
  event() {
    const V = EVENTS[G.event.i];
    return page(V.n, G.event.result ? `<p class="story result"><strong>${G.event.result}</strong></p><div><button class="btn go" data-a="leave">Move on</button></div>`
      : `<div class="opts">${V.o.map((o, i) => `<button class="btn" data-a="choose" data-v="${i}" ${o.c && !o.c(G) ? 'disabled' : ''}>${o.t}<small>${o.d}</small></button>`).join('')}</div>`, V.t);
  },
  pick() {
    const P = G.pick, what = { remove: 'Choose a card to remove', copy: 'Choose a card to copy', etch: `Choose a card to mark ${P.mark && MARKS[P.mark].n}` }[P.mode];
    return page(what + (P.left > 1 ? ` (${P.left} left)` : ''), `${P.mark ? `<p>${MARKS[P.mark].d}. This replaces any mark the card already has.</p>` : ''}<div class="grid">${sorted(G.deck).map(c => card(c, { a: 'pick' })).join('')}</div><div><button class="btn" data-a="cancel">${P.back === 'map' ? 'Skip' : 'Go back'}</button></div>`);
  },
  over() {
    const S = G.stats;
    return page(G.won ? 'You stand up from the table' : 'The House wins', `${news.map(n => `<p><strong>${n}</strong></p>`).join('')}<dl class="stats"><dt>Reached</dt><dd>${ACTS[G.act].n}</dd><dt>Rooms</dt><dd>${S.floors}</dd><dt>Slain</dt><dd>${S.kills}</dd><dt>Best hand</dt><dd>${S.best} damage${S.bestHand ? ` with a ${HANDS[S.bestHand].n}` : ''}</dd></dl>
      <div class="row"><button class="btn go" data-a="again">Play again</button><button class="btn" data-a="quit">Title</button></div>`,
      G.won ? 'The dealer turns over the last card. It is blank. Far above, for the first time in ninety years, the ship\'s horn sounds. You take the stairs two at a time and do not look at the portraits.' : `${FOES[G.killer].n} collects what you owed. The water closes, the lamps come up, and somewhere above, a chair scrapes back. You wake at the top of the grand stair.`);
  },
};
const sorted = d => [...d].sort((a, b) => 'SCHD'.indexOf(a.s) - 'SCHD'.indexOf(b.s) || b.r - a.r);

function render() {
  const f = document.activeElement?.dataset, key = f?.a && `[data-a="${f.a}"][data-v="${f.v}"]`;
  const screen = G ? G.screen : 'title';
  if (screen !== 'fight') { shownHand.clear(); sel.clear(); }
  const fresh = app.dataset.screen !== screen;
  if (fresh) scrollTo(0, 0);
  app.classList.toggle('enter', fresh);
  app.dataset.screen = screen;
  app.innerHTML = SCREENS[screen]();
  if (screen === 'fight') sync();
  app.querySelectorAll('.offer, .opts .btn, .runner, .foe, .stats dd, .grid .card').forEach((el, i) => el.style.setProperty('--i', i));
  document.body.classList.toggle('low', screen === 'fight' && G.hp <= G.maxHp / 4);
  changes(screen);
  if (calm.matches) paint(0);
  if (key) app.querySelector(key)?.focus({ preventScroll: true });
}
// Gold and HP changes made by rewards, shops and events. Fights animate their own.
let shown = null, point = { x: innerWidth / 2, y: innerHeight / 2 };
function changes(screen) {
  const was = shown; shown = G && { G, gold: G.gold, hp: G.hp, screen };
  if (!was || was.G !== G || calm.matches) return;
  if (G.gold > was.gold) { coins(was.screen === 'fight' ? mid($('main h2') || app) : point, $('#gold'), G.gold - was.gold); countUp($('#gold'), was.gold, G.gold); }
  if (screen !== 'fight' && was.screen !== 'fight' && G.hp !== was.hp) {
    const up = G.hp > was.hp; float($('#hp'), (up ? '+' : '−') + Math.abs(G.hp - was.hp) + ' HP', up ? 'heal' : 'bad');
    if (up) burst($('#hp'), 'heart', 10, 60); else { flash('red'); kick(app, 'quake'); }
  }
  if (screen === 'over' && G.won && was.screen !== 'over') fanfare();
}
// Selection changes only touch classes and numbers, so nothing re-animates.
function sync() {
  const B = G.fight, ids = [...sel], c = ids.length ? E.score(G, ids.map(i => E.cardOf(G, i))) : null;
  app.querySelectorAll('.hand .card').forEach(el => el.classList.toggle('sel', sel.has(+el.dataset.id)));
  app.querySelectorAll('.foe').forEach((el, i) => {
    el.classList.toggle('target', i === B.target);
    const e = B.enemies[i];
    el.querySelector('.fill').style.width = pct(e.hp - (c && i === B.target ? Math.max(0, c.atk - e.ward) : 0), e.maxHp) + '%';
  });
  $('#type').innerHTML = c ? `${HANDS[c.type].n} <small>level ${G.levels[c.type]}${c.halved ? ', halved' : ''}${c.burn ? `, burn ${c.burn}` : ''}${c.heal ? `, heal ${c.heal}` : ''}</small>` : '<small>Pick up to 5 cards</small>';
  tally(c ? { black: c.black, red: c.red, mult: c.steps.at(-1).mult } : { black: 0, red: 0, mult: 0 }, c?.atk || 0, c?.def || 0);
  const hit = E.incoming(G), net = Math.max(0, hit - B.ward - (c?.def || 0));
  $('#threat').innerHTML = hit ? `<span class="${net ? 'bad' : ''}">Incoming ${hit}, lose ${net}</span>` : 'No attack coming';
  $('#bplay').disabled = !ids.length || !B.plays; $('#bdisc').disabled = !ids.length || !B.discards;
}
const nice = n => Math.round(n * 10) / 10;
function tally(s, atk, def) { $('#blk').textContent = nice(s.black); $('#red').textContent = nice(s.red); $('#mul').textContent = '×' + nice(s.mult); $('#atk').textContent = atk; $('#def').textContent = def; }

/* ---------- animation ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms / meta.speed));
function float(el, text, cls = '') {
  const r = el?.getBoundingClientRect(); if (!r) return;
  const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text; d.style.left = r.x + r.width / 2 + 'px'; d.style.top = r.y + r.height * .35 + 'px';
  $('#fx').append(d); setTimeout(() => d.remove(), 900);
}
function kick(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 450); }
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2600); }
const setBusy = b => { busy = b; document.body.classList.toggle('busy', b); };
const cardEl = id => app.querySelector(`.hand [data-id="${id}"]`), foeEl = i => app.querySelectorAll('.foe')[i];

async function playHand() {
  const ids = [...sel], hpWas = G.fight.enemies.map(e => e.hp), r = E.play(G, ids);
  if (!r) return;
  commit(); setBusy(true); sel.clear();
  const S = r.score, els = ids.map(cardEl);
  els.forEach(e => { e.classList.remove('sel', 'deal'); e.classList.add('up'); });
  $('#type').textContent = HANDS[S.type].n;
  if (['straight', 'full', 'flush', 'quads', 'sflush', 'five'].includes(S.type)) banner(HANDS[S.type].n);
  let prev = { black: 0, red: 0, mult: 0 }, i = 0;
  for (const st of S.steps) {
    tally(st, '', '');
    const gain = nice(st.black + st.red - prev.black - prev.red), more = nice(st.mult - prev.mult), said = [gain && `+${gain}`, more && `${more > 0 ? '+' : ''}${more} Mult`].filter(Boolean).join(', ');
    if (st.id) { const el = cardEl(st.id); els.forEach(e => e.classList.remove('hit')); el.classList.add('hit'); float(el, st.muted ? 'Muted' : said); sfx.tick(i++); }
    else if (st.charm) { const el = app.querySelector(`[data-charm="${st.charm}"]`); kick(el, 'pop'); float(el, said || 'Mult'); burst(el, 'spark', 8, 50); sfx.charm(i++); }
    else if (st.rule) { toast('Halved by the house rules'); sfx.hurt(); }
    prev = st;
    await wait(st.id ? 190 : 280);
  }
  els.forEach(e => e.classList.remove('hit'));
  tally(prev, S.atk, S.def);
  await wait(180);
  const struck = foeEl(r.hits[0]?.i ?? G.fight.target);
  S.played.forEach((c, n) => { if (S.scoring.includes(c)) launch(els[n], E.isBlack(c) ? struck : $('.me'), n * 45); });
  if (!calm.matches) await wait(380);
  if (S.burn) burst(struck, 'ember', 12, 80);
  if (S.def) { float($('.me'), `+${S.def} Ward`, 'ward'); $('#ward').textContent = +$('#ward').textContent + S.def; kick($('.me'), 'guard'); sfx.ward(); }
  if (S.heal) { burst($('.me'), 'heart', S.heal * 3, 60); $('#hp').textContent = G.hp; $('#hptext').textContent = `${G.hp} / ${G.maxHp} HP`; $('#hpbar').style.width = pct(G.hp, G.maxHp) + '%'; }
  if (S.gold) { toast(`+${S.gold} gold`); sfx.coin(); }
  for (const h of r.hits) {
    const el = foeEl(h.i), e = G.fight.enemies[h.i], hp = hpWas[h.i] - h.dmg;
    float(el, h.dmg || 'Blocked', 'big'); kick(el, 'hurt'); if (h.dmg) slash(el, 1 + Math.min(3, Math.floor(h.dmg / e.maxHp * 5))); if (h.dmg > e.maxHp * .3) kick(app, 'quake'); sfx.slam(h.dead);
    el.querySelectorAll('.bar i').forEach(b => { b.style.width = pct(hp, e.maxHp) + '%'; }); el.querySelector('.bar span').textContent = `${hp} / ${e.maxHp}`;
    if (h.dead) { el.classList.add('dead'); burst(el, 'bubble', 26, 150); }
    await wait(260);
  }
  if (r.shattered.length) toast('Glass card shattered');
  els.forEach(e => { e.classList.remove('up'); e.classList.add('gone'); });
  await wait(r.won ? 700 : 260);
  if (r.won) G.screen === 'over' || sfx.win();
  setBusy(false); render();
}
async function tossCards() {
  const ids = [...sel]; if (!E.discard(G, ids)) return;
  commit(); setBusy(true); sel.clear(); sfx.deal();
  ids.forEach(id => cardEl(id).classList.add('toss'));
  await wait(200); setBusy(false); render();
}
async function endTurn() {
  let hp = G.hp, ward = G.fight.ward;
  const foeHp = G.fight.enemies.map(e => e.hp), log = E.endTurn(G); if (!log) return;
  commit(); setBusy(true); sel.clear();
  for (const L of log) {
    if (L.tide) { toast('The tide rises. Every foe gains Rage.'); continue; }
    const el = foeEl(L.i);
    if (L.burn) {
      foeHp[L.i] -= L.burn; const max = G.fight.enemies[L.i].maxHp;
      float(el, `Burn ${L.burn}`); kick(el, 'hurt'); el.querySelectorAll('.bar i').forEach(b => { b.style.width = pct(foeHp[L.i], max) + '%'; }); el.querySelector('.bar span').textContent = `${foeHp[L.i]} / ${max}`; tone(140, .2, 'sawtooth', .07, 60);
      burst(el, 'ember', 14, 90); if (L.dead) { el.classList.add('dead'); burst(el, 'bubble', 26, 150); }
      await wait(380); continue;
    }
    float(el, L.name); kick(el, 'lunge'); await wait(240);
    for (const h of L.hits) {
      hp = Math.max(0, hp - h.dmg); ward -= h.blocked;
      $('#ward').textContent = ward; $('#hp').textContent = hp; $('#hptext').textContent = `${hp} / ${G.maxHp} HP`; $('#hpbar').style.width = pct(hp, G.maxHp) + '%';
      if (h.dmg) { float($('.me'), `−${h.dmg}`, 'bad'); slash($('.me'), 2, 'red'); flash('red'); kick(app, 'quake'); sfx.hurt(); } else { float($('.me'), 'Blocked', 'ward'); kick($('.me'), 'guard'); sfx.ward(); }
      await wait(230);
    }
    if (L.cork) { hp = G.hp; toast('The Cork Heart drags you back to the surface'); sfx.win(); }
    await wait(260);
  }
  if (G.screen === 'reward') sfx.win(); else if (G.screen === 'over') { await wait(400); sfx.lose(); await flood(render); return setBusy(false); }
  setBusy(false); render();
  if (G.screen === 'fight' && G.fight.mute) toast(`${SUIT[G.fight.mute]} are muted this turn`);
}

/* ---------- saving and unlocks ---------- */
function commit() {
  if (G.screen === 'over') {
    if (!G.logged) {
      G.logged = true; news = [];
      meta.runs++; if (G.won) { meta.wins++; if (G.depth === meta.maxDepth && meta.maxDepth < 8) { meta.maxDepth++; news.push(`Depth ${meta.maxDepth} unlocked. Pick it on the title screen.`); } }
      if (G.stats.best > meta.best) { if (meta.best) news.push('New record hand.'); meta.best = G.stats.best; }
      saveMeta();
    }
    try { localStorage.removeItem('fathom.run'); } catch { /* storage blocked */ }
    return;
  }
  if (G.screen === 'reward' && G.reward.boss) {
    const k = ['stoker', 'warden'][G.act];
    if (k && !meta.unlocked.includes(k)) { meta.unlocked.push(k); saveMeta(); news = [`${RUNNERS[k].n} unlocked for your next run.`]; }
  }
  store('fathom.run', G);
}
function show(html) { dlg.innerHTML = html + '<div class="row"><button class="btn go" data-a="close">Close</button></div>'; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const HELP = `<h2>How to play</h2><ul>
  <li>Pick up to 5 cards and play them as a poker hand. Better hands have more chips and Mult.</li>
  <li><strong>Black cards strike.</strong> Their chips × Mult is damage. ♠ give 3 extra chips. ♣ add 2 Burn, which hurts at the start of the foe's turn.</li>
  <li><strong>Red cards guard.</strong> Their chips × Mult is Ward, which blocks this turn's attacks. ♦ give 3 extra chips. ♥ heal 1 each.</li>
  <li>Above each foe is what it will do when you end your turn. Click a foe to target it. Extra damage spills onto the next one.</li>
  <li>You get 2 hands and 2 discards a turn. Cards you keep stay in your hand, so you can build toward something.</li>
  <li>The Ace is high or low: A 7 8 9 10 is a Straight. From turn 7, the tide rises and foes hit harder every turn.</li>
  <li>Charms change the rules. Charts level up a hand type. Small decks draw their best cards more often.</li></ul>
  <p class="dim">Keys: 1 to 9 pick cards, Enter plays, D discards, E ends the turn, S sorts.</p>`;

const begin = async () => { await curtain(ACTS[0].n, 'Deck 1 of 3', () => { G = E.newRun(menu.runner, menu.depth); news = []; commit(); render(); }); if (!meta.helped) { meta.helped = true; saveMeta(); show(HELP); } };
const act = (fn, snd = 'tap') => { const ok = fn(); if (ok !== false) sfx[snd]?.(); commit(); render(); return ok; };
// Runs the action, then flies what you clicked into the place that now holds it.
const DEST = { items: '[data-a=deck]', cards: '[data-a=deck]', charts: '[data-a=hands]' };
function collect(el, kind, fn) {
  const g = ghost(el), rare = el.classList.contains('r2');
  if (act(fn, 'coin') === false) return g?.remove();
  const to = kind === 'charms' ? [...app.querySelectorAll('.charm:not(.empty)')].at(-1) : app.querySelector(DEST[kind]);
  deliver(g, to); if (rare) flash('gold');
}
function pickOne(id, el) {
  const mode = G.pick.mode, c = G.deck.find(c => c.id === id), g = ghost(el);
  if (act(() => E.pickCard(G, id), mode === 'remove' ? 'burn' : 'deal') === false) return g?.remove();
  if (!g) return;
  if (mode === 'remove') return burnUp(g);
  if (mode === 'etch') { const t = document.createElement('div'); t.innerHTML = card(c); g.className = t.firstChild.className + ' carried'; g.innerHTML = t.firstChild.innerHTML; burst(g, 'spark', 22, 110); }
  deliver(g, app.querySelector('[data-a=deck]'));
}
/* ---------- progress key ---------- */
let pending = null;
async function keyDialog() {
  const key = await Key.make({ meta, run: load('fathom.run') });
  show(`<h2>Progress key</h2><p>This key holds your unlocks, records and current run. Keep it somewhere safe, or paste it into the game on another device. It is a snapshot, so copy a new one after you play more.</p>
    <textarea id="mykey" readonly rows="4" aria-label="Your progress key">${key}</textarea><div class="row"><button class="btn go" data-a="copykey">Copy key</button></div>
    <h3>Have a key?</h3><textarea id="inkey" rows="3" aria-label="Paste a progress key" placeholder="Paste it here" spellcheck="false"></textarea><div class="row"><button class="btn" data-a="readkey">Check this key</button></div><p id="keymsg" role="status"></p>`);
}
async function copyKey() {
  const box = $('#mykey'); box.select();
  try { await navigator.clipboard.writeText(box.value); $('[data-a=copykey]').textContent = 'Copied'; } catch { $('#keymsg').textContent = 'Could not copy automatically. The key is selected, so press Ctrl+C.'; }
}
async function readKey() {
  const say = $('#keymsg'); pending = null;
  try {
    const save = await Key.read($('#inkey').value);
    if (save.run) { // must be drawable before it is allowed to replace anything
      const mine = G; G = save.run;
      try { if (G.screen === 'title' || !Object.hasOwn(SCREENS, G.screen)) throw new Error('bad screen'); SCREENS[G.screen](); if (G.fight) E.incoming(G); } finally { G = mine; }
    }
    pending = save;
    const m = Key.merge(meta, save.meta, Object.keys(RUNNERS));
    say.innerHTML = `This key works. You will have ${m.wins} wins, ${m.unlocked.length} of 3 characters and depth ${m.maxDepth}. ${save.run ? `It holds a run in ${ACTS[save.run.act].n} with ${save.run.hp} HP${load('fathom.run') ? ', <strong>which replaces the run you have here</strong>' : ''}.` : 'It holds no run, so any run you have here stays.'} <button class="btn go" data-a="loadkey">Load it</button>`;
  } catch { say.textContent = 'That key does not work. Check that you pasted all of it.'; }
}
function loadKey() {
  if (!pending) return;
  Object.assign(meta, Key.merge(meta, pending.meta, Object.keys(RUNNERS))); saveMeta();
  if (pending.run) store('fathom.run', pending.run);
  pending = null; G = null; dlg.close(); render(); toast('Progress loaded'); sfx.win();
}
const DO = {
  runner: v => { menu.runner = v; render(); }, depth: v => { menu.depth = Math.max(0, Math.min(meta.maxDepth, menu.depth + +v)); render(); },
  start: begin, again: begin, resume: () => { G = load('fathom.run'); render(); }, quit: () => { G = null; dlg.close(); render(); }, help: () => show(HELP), close: () => dlg.close(),
  intro, key: keyDialog, copykey: copyKey, readkey: readKey, loadkey: loadKey,
  boon: (v, el) => collect(el, 'charms', () => E.takeBoon(G, v)),
  go: async (v, el) => {
    const [r, c] = v.split(',').map(Number), A = ACTS[G.act], enter = () => act(() => E.enter(G, r, c), 'deal');
    news = [];
    await walk([...app.querySelectorAll('.node.done')].at(-1), el);
    if (G.map[r][c].t === 'boss') curtain(FOES[A.boss[0]].n, A.boss_line, enter); else enter();
  },
  card: v => { v = +v; if (G.fight.locked.includes(v)) return toast('That card is chilled until next turn'); if (!sel.delete(v)) { if (sel.size >= 5) return toast('Five cards is the most you can play'); sel.add(v); } sfx.tap(); sync(); },
  target: v => { G.fight.target = +v; commit(); sync(); }, play: () => sel.size && playHand(), discard: () => sel.size && tossCards(), end: endTurn,
  sort: () => { meta.sort = meta.sort === 'rank' ? 'suit' : 'rank'; saveMeta(); render(); },
  take: (v, el) => { const [kind, i] = v.split(','); collect(el, G.reward[kind][i].chart ? 'charts' : kind, () => E.takeReward(G, kind, i)); },
  leave: () => { const down = G.screen === 'reward' && G.reward.boss, go = () => act(() => E.leave(G)); if (down) curtain(ACTS[G.act + 1].n, `Deck ${G.act + 2} of 3`, go); else go(); },
  buy: (v, el) => { const [kind, i] = v.split(','); collect(el, kind, () => E.buy(G, kind, i)); }, bheal: () => act(() => E.buyHeal(G), 'ward'), bremove: () => act(() => E.buyRemove(G)),
  rest: v => act(() => E.rest(G, v), 'ward'), choose: v => act(() => E.choose(G, +v)), pick: (v, el) => pickOne(+v, el), cancel: () => act(() => E.pickCancel(G)),
  charm: v => { const m = G.charms[v], c = CHARMS[m.k]; show(`<h2>${c.n}</h2><p>${c.d}</p><p class="dim">${E.RARITY[c.r]} charm</p>${G.screen === 'over' ? '' : `<button class="btn" data-a="sell" data-v="${v}">Sell for ${E.sellPrice(m)} gold</button>`}`); },
  sell: v => { dlg.close(); act(() => E.sell(G, +v), 'coin'); },
  deck: () => { const B = G.screen === 'fight' && G.fight; show(`<h2>Your deck</h2><p>${G.deck.length} cards.${B ? ` ${B.draw.length} left to draw. Faded cards are in your hand or already used.` : ''}</p><div class="grid">${sorted(G.deck).map(c => card(c, { cls: B && !B.draw.includes(c.id) ? 'muted' : '' })).join('')}</div>`); },
  hands: () => show(`<h2>Hands</h2><table><tr><th>Hand</th><th>Level</th><th>Chips</th><th>Mult</th><th>Played</th></tr>${Object.entries(HANDS).reverse().map(([k, h]) => `<tr><td>${h.n}</td><td>${G.levels[k]}</td><td>${h.c + h.lc * (G.levels[k] - 1)}</td><td>×${h.m + h.lm * (G.levels[k] - 1)}</td><td>${G.counts[k] || 0}</td></tr>`).join('')}</table>`),
  menu: () => show(`<h2>Menu</h2><div class="opts"><button class="btn" data-a="speed">Animation speed: ${meta.speed}×</button><button class="btn" data-a="mute">Sound: ${meta.quiet ? 'off' : 'on'}</button><button class="btn" data-a="motion">Motion: ${calm.matches ? 'reduced' : 'full'}</button><button class="btn" data-a="help">How to play</button><button class="btn" data-a="key">Progress key</button><button class="btn" data-a="quit">Save and quit to title</button></div>`),
  motion: () => { meta.calm = !calm.matches; saveMeta(); document.body.classList.toggle('calm', meta.calm); if (!meta.calm) paint(0); if (G) return DO.menu(); render(); intro(); },
  speed: () => { meta.speed = { 1: 2, 2: 4, 4: 1 }[meta.speed]; saveMeta(); DO.menu(); }, mute: () => { meta.quiet = !meta.quiet; if (drone) drone.gain.value = meta.quiet ? 0 : .025; saveMeta(); DO.menu(); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled || busy) return; wake(); if (el.closest('#app')) point = mid(el); DO[el.dataset.a](el.dataset.v, el); });
document.addEventListener('keydown', e => {
  if (busy || dlg.open || G?.screen !== 'fight' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const n = +e.key, k = e.key.toLowerCase();
  if (n >= 1) { const el = app.querySelectorAll('.hand .card')[n - 1]; if (el) { wake(); DO.card(el.dataset.v); } }
  else if (e.key === 'Enter' && sel.size && (!document.activeElement?.dataset.a || document.activeElement.dataset.a === 'card')) { e.preventDefault(); if (G.fight.plays) DO.play(); }
  else if (k === 'd') DO.discard(); else if (k === 'e') DO.end(); else if (k === 's') DO.sort();
});

/* ---------- the sea ---------- */
const sea = $('#sea'), cx = sea.getContext('2d'), TINT = [['#0f3a42', '#07171b'], ['#3b2a22', '#0b1413'], ['#1f2f28', '#050b0c']];
const motes = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3.5, v: .00012 + Math.random() * .0004, w: Math.random() * 9 }));
function paint(t) {
  const W = sea.width = innerWidth, H = sea.height = innerHeight, [a, b] = TINT[G?.act || 0];
  const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  const n = Math.ceil(W / 300); // portholes
  for (let i = 0; i < n; i++) { const x = (i + .5) * W / n, y = H * .3; cx.lineWidth = 9; cx.strokeStyle = '#ffffff0d'; cx.beginPath(); cx.arc(x, y, 62, 0, 7); cx.stroke(); cx.fillStyle = '#ffffff07'; cx.fill(); }
  for (let i = 0; i < 4; i++) { const x = W * (.12 + i * .26) + Math.sin(t / 4000 + i) * 50; cx.fillStyle = '#ffffff06'; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x + 70, 0); cx.lineTo(x - 90, H); cx.lineTo(x - 300, H); cx.fill(); }
  cx.strokeStyle = '#d6f0ea40'; cx.lineWidth = 1;
  for (const m of motes) { m.y -= m.v * 4; if (m.y < -.02) m.y = 1.02; cx.beginPath(); cx.arc(m.x * W + Math.sin(t / 900 + m.w) * 9, m.y * H, m.r, 0, 7); cx.stroke(); }
  if (!calm.matches) requestAnimationFrame(paint);
}
render();
addEventListener('resize', () => { if (calm.matches) paint(0); });
if (!calm.matches) paint(0);
if (!meta.introSeen && !calm.matches) { meta.introSeen = true; saveMeta(); intro(); }
