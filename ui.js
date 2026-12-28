// Screens, input, animation, sound, saving. All rules live in engine.js.
const E = Engine, { HANDS, MARKS, CHARMS, FOES, RUNNERS, EVENTS, ACTS, STORY } = E;
const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: play on, unsaved */ } };

const meta = { runs: 0, wins: 0, best: 0, unlocked: ['gambler'], maxDepth: 0, endings: [], speed: 1, quiet: false, music: .6, sound: .8, sort: 'rank', helped: false, ...load('fathom.meta') };
// Follows the system setting until the player picks one in the menu.
const calm = { get matches() { return meta.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches; } };
document.body.classList.toggle('calm', calm.matches);
const saveMeta = () => store('fathom.meta', meta);
let moves = []; // the hand buttons on screen
let G = null, sel = new Set(), busy = false, shownHand = new Set(), menu = { runner: 'gambler', depth: 0 }, news = [];

/* ---------- sound ---------- */
const sfx = Sound.sfx, levels = () => meta.quiet ? [0, 0] : [meta.music, meta.sound];
const wake = () => Sound.wake(...levels());
// Deeper voices for bigger foes.
const VOICE = { gull: 210, jelly: 165, squid: 120, bellman: 130, chandel: 150, widow: 175, harbour: 72, pit: 58, fathom: 44 };
function cue(screen) {
  if (!G) return Sound.song('title');
  const boss = G.fight?.type === 'boss', past = boss && G.fight.enemies.some(e => FOES[e.k].moves2 && e.hp > 0 && e.hp <= e.maxHp / 2);
  if (screen === 'fight') Sound.song(boss ? 'boss' : 'fight', G.act, past ? 2 : +(G.hp <= G.maxHp / 4 || G.fight.type === 'elite'));
  else Sound.song(screen === 'over' ? (G.ending === 'fold' ? 'fold' : G.won ? 'title' : 'lose') : screen === 'scene' ? 'story' : screen === 'shop' || screen === 'rest' ? screen : 'map', screen === 'map' ? G.act : 0);
}

/* ---------- pieces ---------- */
const GLYPH = { S: '♠\uFE0E', C: '♣\uFE0E', H: '♥\uFE0E', D: '♦\uFE0E', X: '✕' };
const SUIT = { S: 'Spades', C: 'Clubs', H: 'Hearts', D: 'Diamonds' };
const FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }, FACES = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
const face = r => r ? FACE[r] || r : '–';
const big = n => Math.round(n).toLocaleString('en-US');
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
  return `<button class="offer r${c.r}" data-a="${a}" data-v="${v}" ${sold || off ? 'disabled' : ''}><i>${c.g}\uFE0E</i><strong>${c.n}</strong><p>${c.d}</p><small class="dim">${E.RARITY[c.r]} charm</small>${recipes(k)}${price(cost, sold)}</button>`;
}
// The fusions a charm is part of, brighter when you already hold the other half.
const recipes = k => E.FUSED.filter(f => CHARMS[f].from.includes(k)).map(f => { const o = CHARMS[f].from.find(x => x !== k); return `<small class="recipe ${G?.charms.some(c => c.k === o) ? 'ready' : ''}">With ${CHARMS[o].n}: ${CHARMS[f].n}</small>`; }).join('');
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
    return m ? `<button class="charm r${c.r}" data-a="charm" data-v="${i}" data-charm="${m.k}" data-tip="${c.d}" aria-label="${c.n}: ${c.d}"><i>${c.g}\uFE0E</i><span>${c.n}</span></button>` : '<div class="charm empty"><span>Empty</span></div>';
  }).join('');
  const row = G.pos ? G.pos.r + 1 : 0;
  return `<header class="top"><div class="place">${ACTS[G.act].n}<small>Deck ${G.act + 1} of 3, room ${row} of 8${G.depth ? `, depth ${G.depth}` : ''}</small></div>
    <div class="num"><small>HP</small><span id="hp">${G.hp}</span>/${G.maxHp}</div><div class="num"><small>Gold</small><span id="gold">${G.gold}</span></div>
    <div class="charms">${slots}</div>${E.canFuse(G).map(f => `<button class="btn go" data-a="fuse" data-v="${f}">Fuse ${CHARMS[f].n}</button>`).join('')}<button class="btn" data-a="deck">Deck ${G.deck.length}</button><button class="btn" data-a="hands">Hands</button><button class="btn" data-a="menu">Menu</button></header>`;
}
const page = (title, body, story = '') => `${topbar()}<main class="page"><h2>${title}</h2>${story ? `<p class="story">${story}</p>` : ''}${body}</main>`;

/* ---------- screens ---------- */
const SCREENS = {
  title() {
    let run = load('fathom.run'); if (run?.v !== 3) run = null; // older rules cannot be continued
    const cards = Object.entries(RUNNERS).map(([k, r]) => {
      const open = meta.unlocked.includes(k);
      return `<button class="runner ${menu.runner === k ? 'on' : ''}" aria-pressed="${menu.runner === k}" data-a="runner" data-v="${k}" ${open ? '' : 'disabled'}><strong>${r.n}</strong> ${r.hp} HP<span>${open ? r.d : 'Locked. ' + r.unlock + '.'}</span></button>`;
    }).join('');
    return `<main class="page title"><div><h1 aria-label="Fathom House">${['Fathom', 'House'].map((w, i) => `<span aria-hidden="true">${[...w].map((c, j) => `<i style="--i:${i * 6 + j}">${c}</i>`).join('')}</span>`).join(' ')}</h1><p class="story" style="margin-top:24px">The liner sank mid-hand. The House never closed. Chain poker hands for your life, three decks down.</p>
      <canvas class="portrait" data-kind="fathom" aria-hidden="true"></canvas>
      <p class="dim" style="margin-top:18px">${meta.runs ? `${meta.runs} run${meta.runs === 1 ? '' : 's'}, ${meta.wins} won, best hand ${big(meta.best)} damage. ${meta.endings.length} of 3 endings found.` : ''}</p></div>
      <div class="right">${run ? '<button class="btn go" data-a="resume">Continue your run</button>' : ''}${cards}
      ${meta.maxDepth ? `<div class="depth"><button class="btn" data-a="depth" data-v="-1" aria-label="Shallower">−</button><div><strong>Depth ${menu.depth}</strong><br><small class="dim">Foes have ${menu.depth * 9}% more HP and hit ${menu.depth * 7}% harder</small></div><button class="btn" data-a="depth" data-v="1" aria-label="Deeper">+</button></div>` : ''}
      <button class="btn ${run ? '' : 'go'}" data-a="start">${run ? 'Abandon it and start a new run' : 'Take a seat'}</button><div class="row small"><button class="btn" data-a="help">How to play</button><button class="btn" data-a="key">Progress key</button>${calm.matches ? '' : '<button class="btn" data-a="intro">Watch intro</button>'}<button class="btn" data-a="motion">Motion: ${calm.matches ? 'reduced' : 'full'}</button><button class="btn" data-a="mute">Sound: ${meta.quiet ? 'off' : 'on'}</button></div></div></main>`;
  },
  scene() {
    const { id, said } = G.scene, S = STORY.SCENES[id], lines = said === false ? S.lines(G).map(l => l[G.runner] || l) : [S.choices[said].say];
    return `${topbar()}<main class="page scene"><canvas class="portrait" data-kind="${S.who}" aria-hidden="true"></canvas><div class="words"><p class="who">${STORY.CAST[S.who]}</p><h2>${S.title}</h2>
      ${lines.map((l, i) => `<p class="story line" style="--n:${i}">${l}</p>`).join('')}
      <div class="opts" style="--n:${lines.length}">${said === false ? S.choices.map((o, i) => { const can = E.canDo(G, i); return `<button class="btn" data-a="decide" data-v="${i}" ${can ? '' : 'disabled'}>${o.t}<small>${can ? o.d : o.locked}</small></button>`; }).join('') : '<button class="btn go" data-a="moveon">Go on</button>'}</div></div></main>`;
  },
  boon: () => page('Something in your coat pocket', `<div class="row">${G.boons.map(k => offerCharm(k, 'boon', k)).join('')}</div>`, 'Your fingers close on something in the lining. You had it with you the night the ship went down. Which was it?'),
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
      <div class="legend">${Object.values(NODE).map(([g, t]) => `<span><i>${g}</i>${t}</span>`).join('')}</div>${G.truths.length ? `<p class="truths">You remember: ${G.truths.map(k => STORY.TRUTHS[k]).join(', ')}. ${G.truths.length < 3 ? '' : 'The House will have to deal with all of them.'}</p>` : ''}`, G.pos ? '' : ACTS[G.act].intro);
  },
  fight() {
    const B = G.fight;
    const foes = B.enemies.map((e, i) => {
      const F = FOES[e.k], m = E.intent(e), hit = E.hitOf(G, e), huge = B.type === 'boss' || F.rule === 'small' || e.k === 'pit';
      const loot = e.ate.length ? `${e.ate.length} eaten` : '', chips = [m.atk && `<span class="atk">${hit}${m.x ? ` × ${m.x}` : ''}</span>`, m.ward && `<span>Ward ${m.ward}</span>`, m.rage && `<span>Rage +${m.rage}</span>`, m.mute && '<span>Mutes a suit</span>', m.chill && `<span>Chills ${m.chill}</span>`, m.snag && '<span>−1 discard</span>', m.junk && `<span>${m.junk} barnacle${m.junk > 1 ? 's' : ''}</span>`].filter(Boolean).join('');
      return `<button class="foe ${huge ? 'boss' : ''} ${e.broken ? 'broken' : ''} ${i === B.target ? 'target' : ''} ${e.hp <= 0 ? 'dead' : ''}" data-a="target" data-v="${i}" ${e.hp <= 0 ? 'disabled' : ''} title="${STORY.LORE[e.k]}" aria-label="Target ${F.n}, ${e.hp} HP, plans ${m.n}${hit ? ` for ${hit}${m.x ? ` times ${m.x}` : ''}` : ''}. ${e.broken ? 'Broken' : `${e.need ? 'Breaks to ' + E.needName(e.need) + '. ' : ''}${SUIT[e.wary] ? 'Resists ' + SUIT[e.wary] : ''}`}">
        <div class="intent">${e.broken ? '<strong>Broken: loses its turn</strong>' : `<small>${m.n}</small>${chips}`}</div><canvas data-kind="${e.k}" aria-hidden="true"></canvas><div class="name">${F.n}</div>${e.broken ? '' : `<div class="need">${e.need ? `<span class="b">Break: ${E.needName(e.need)}</span>` : '<span>Braced: cannot be broken</span>'}${SUIT[e.wary] ? `<span>Resists: ${GLYPH[e.wary]}</span>` : ''}</div>`}${F.rule || F.trait ? `<div class="rule">${E.RULES[F.rule] || E.TRAITS[F.trait]}${F.rule === 'most' && B.marked?.length ? ` (${[].concat(B.marked).map(h => HANDS[h].n).join(', ')})` : ''}${F.trait === 'ink' && B.lastSuit ? ` (${SUIT[B.lastSuit]})` : ''}</div>` : ''}
        <div class="bar"><i class="ghost" style="width:${pct(e.hp, e.maxHp)}%"></i><i class="fill" style="width:${pct(e.hp, e.maxHp)}%"></i><span>${big(e.hp)} / ${big(e.maxHp)}</span></div>
        <div class="status">${e.ward ? `<span class="w">Ward ${big(e.ward)}</span>` : ''}${e.burn ? `<span class="f">Burn ${big(e.burn)}</span>${e.weak ? '<span class="w">Staggered</span>' : ''}` : ''}${e.rage ? `<span class="r">Rage ${e.rage}</span>` : ''}${loot ? `<span>${loot}</span>` : ''}</div></button>`;
    }).join('');
    const order = B.hand.map(id => E.cardOf(G, id)).sort((a, b) => meta.sort === 'rank' ? b.r - a.r || a.s.localeCompare(b.s) : 'SCHDX'.indexOf(a.s) - 'SCHDX'.indexOf(b.s) || b.r - a.r);
    let fresh = 0;
    const hand = order.map(c => card(c, { a: 'card', i: shownHand.has(c.id) ? 0 : fresh++, cls: [shownHand.has(c.id) ? '' : 'deal', sel.has(c.id) ? 'sel' : '', c.s === B.mute ? 'muted' : '', B.locked.includes(c.id) ? 'locked' : ''].join(' ') })).join('');
    shownHand = new Set(B.hand);
    const steps = [1, 2, 3, 4].map(n => `<li class="${B.chain >= n ? 'on' : ''} ${B.call === n ? 'goal' : ''}">×${E.paysAt(G, n)}${n === 4 ? '+' : ''}</li>`).join('');
    const calls = B.call && B.acted ? `<span class="called">Called ${B.call}: pays ×${E.paysAt(G, B.call)} if you get there</span>`
      : B.acted ? '' : Object.keys(E.CALLS).map(n => `<button class="btn call" data-a="call" data-v="${n}" aria-pressed="${B.call === +n}" data-tip="Bet you will chain ${n} hands this turn. Until you do, your chain pays ×1. Once you do, it pays ${n === '3' ? 'double' : 'triple'}.">Call ${n}</button>`).join('');
    moves = E.options(G);
    const aim = o => E.forecast(G, o.s).hits[0], weak = o => o.s.halved || aim(o)?.half;
    const ready = moves.map((o, i) => `<button class="move ${o.s.raised ? 'up' : ''}" data-a="move" data-v="${i}" data-tip="${HANDS[o.type].t}">${HANDS[o.type].n}<small>${HANDS[o.type].v} ${o.s.atk ? big(o.s.atk * (aim(o)?.k || 1)) : `+${big(o.s.def)}`}${weak(o) ? ' <b>weak</b>' : ''}</small></button>`).join('');
    return `${topbar()}<main class="fight act${G.act}"><section class="stage" aria-label="Enemies">${foes}</section><section class="table">
      <div class="tally"><div class="type" id="type" aria-live="polite"></div><div class="sum"><div class="k"><small>Chips</small><span id="chp"></span></div><div class="m"><small>Mult</small><span id="mul"></span></div></div>
        <div><div class="out"><span class="a">Damage <b id="atk"></b></span><span class="w">Ward <b id="def"></b></span></div></div>
        <div class="me"><div class="bar"><i id="hpbar" style="width:${pct(G.hp, G.maxHp)}%"></i><span id="hptext">${G.hp} / ${G.maxHp} HP</span></div><div class="line"><span>Ward <b id="ward">${big(B.ward)}</b></span><span id="threat"></span></div></div></div>
      <div class="play"><div class="chain"><strong>Chain</strong><ol aria-label="Chain, now ${B.chain}">${steps}</ol>${calls}</div>
      <div class="moves" role="group" aria-label="Hands you can make">${ready}</div>
      <div class="hand" role="group" aria-label="Your hand">${hand}</div></div>
      <div class="acts"><button class="btn go" data-a="play" id="bplay">Play hand</button><button class="btn" data-a="discard" id="bdisc">Discard <small>${B.discards} left</small></button><button class="btn" data-a="end">End turn</button><button class="btn" data-a="sort">Sort by ${meta.sort === 'rank' ? 'suit' : 'rank'}</button></div></section></main>`;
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
    const end = G.won && STORY.ENDINGS[G.ending];
    const who = end ? { walk: 'ada', sit: 'fathom', fold: 'widow' }[G.ending] : G.killer;
    return page(end ? end.n : 'The House wins', `<canvas class="portrait" data-kind="${who}" aria-hidden="true"></canvas>${news.map(n => `<p><strong>${n}</strong></p>`).join('')}<dl class="stats"><dt>Reached</dt><dd>${ACTS[G.act].n}</dd><dt>Rooms</dt><dd>${S.floors}</dd><dt>Slain</dt><dd>${S.kills}</dd><dt>Best hand</dt><dd>${big(S.best)} damage${S.bestHand ? ` with a ${HANDS[S.bestHand].n}` : ''}</dd><dt>Longest chain</dt><dd>${S.chain || 0}</dd><dt>Remembered</dt><dd>${G.truths.map(k => STORY.TRUTHS[k]).join(', ') || 'Nobody'}</dd><dt>Endings found</dt><dd>${meta.endings.length} of 3</dd></dl>
      <div class="row"><button class="btn go" data-a="again">${G.won ? 'Play again' : 'Wake up'}</button><button class="btn" data-a="quit">Title</button></div>`,
      end ? end.t : `${FOES[G.killer].n} collects what you owed. ${STORY.LOSS[S.floors % 3]}`);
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
  cue(screen);
  if (fresh && screen === 'scene' && STORY.SCENES[G.scene.id].who === 'ada') sfx.key();
  if (calm.matches) paint();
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
  const seen = c && E.forecast(G, c), hits = seen?.hits || [], ok = c && !(c.type === 'high' && B.jabbed);
  app.querySelectorAll('.move').forEach((el, i) => { el.classList.toggle('brk', E.breaks(B.enemies[B.target], moves[i].s)); el.setAttribute('aria-pressed', moves[i].ids.length === ids.length && moves[i].ids.every(id => sel.has(id))); });
  app.querySelectorAll('.hand .card').forEach(el => el.classList.toggle('sel', sel.has(+el.dataset.id)));
  app.querySelectorAll('.foe').forEach((el, i) => {
    el.classList.toggle('target', i === B.target); el.classList.toggle('willbreak', !!seen?.broke.includes(i));
    const e = B.enemies[i], h = hits.find(h => h.i === i);
    el.querySelector('.fill').style.width = pct(e.hp - (h?.dmg || 0), e.maxHp) + '%';
  });
  const notes = c ? [HANDS[c.type].v, `level ${G.levels[c.type]}`, c.pays > 1 && `chain ×${c.pays}`, (c.halved || hits.some(h => h.half)) && 'WEAK', seen.broke.length && 'BREAKS', c.type === 'trips' && 'staggers', seen.burn && `burn ${big(seen.burn)}`, c.heal && `heal ${c.heal}`, c.pierce && 'ignores Ward', !ok && 'one High Card a turn', ok && !c.raised && c.type !== 'high' && 'no chain, no draw'].filter(Boolean).join(', ') : '';
  $('#type').innerHTML = c ? `${HANDS[c.type].n} <small>${notes}</small>` : '<small>Pick cards, or a hand from the list</small>';
  tally(c ? c.steps.at(-1) : { chips: 0, mult: 0 }, (c?.atk || 0) * (hits[0]?.k || 1), c?.def || 0);
  // Plays the hand on a copy, so stagger, breaks and kills all count.
  let after = G; if (ok) { after = structuredClone(G); E.play(after, ids); }
  const hit = E.incoming(G), net = after.screen === 'fight' ? E.threat(after) : 0;
  $('#threat').innerHTML = hit ? `<span class="${net ? 'bad' : ''}">Incoming ${big(hit)}, lose ${big(net)}</span>` : 'No attack coming';
  $('#bplay').disabled = !ok; $('#bdisc').disabled = !ids.length || !B.discards;
}
const nice = n => Math.round(n * 10) / 10;
function tally(s, atk, def) { $('#chp').textContent = big(s.chips); $('#mul').textContent = '×' + nice(s.mult); $('#atk').textContent = atk === '' ? '' : big(atk); $('#def').textContent = def === '' ? '' : big(def); }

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

function hurtMe(n) { float($('.me'), `−${n}`, 'bad'); slash($('.me'), 2, 'red'); flash('red'); kick(app, 'quake'); sfx.hurt(); }
function setBar(i, hp) { const el = foeEl(i), max = G.fight.enemies[i].maxHp; el.querySelectorAll('.bar i').forEach(b => { b.style.width = pct(hp, max) + '%'; }); el.querySelector('.bar span').textContent = `${big(hp)} / ${big(max)}`; }
function fell(i) { pose(i, 'dead'); foeEl(i).classList.add('dead'); burst(foeEl(i), 'bubble', 26, 150); }
// A foe's line, beside it. Reading time does not shrink with animation speed.
function say(text, el) {
  document.querySelector('.speech')?.remove();
  const d = document.createElement('div'), r = el.getBoundingClientRect(); d.className = 'speech'; d.setAttribute('role', 'status'); d.textContent = text;
  if (innerWidth > 720) { d.style.left = Math.min(r.right - 24, innerWidth - 330) + 'px'; d.style.top = r.top + 46 + 'px'; }
  document.body.append(d); setTimeout(() => d.remove(), 3600);
}

/* ---------- the cast on stage ---------- */
let poses = [], posesFor = null;
function pose(i, what) { if (posesFor !== G.fight) { poses = []; posesFor = G.fight; } (poses[i] ??= {})[what] = performance.now(); }
function drawCast(now) {
  const T = calm.matches ? 1.3 : now / 1000, since = t => t ? (now - t) * meta.speed / 1000 : 99;
  app.querySelectorAll('.foe canvas, .portrait').forEach((v, i) => {
    if (!v.sized) { const w = Math.round(v.clientWidth * Math.min(2, devicePixelRatio)); if (!w) return; v.width = w; v.height = Math.round(w * Creatures.HT / Creatures.W); v.sized = true; }
    if (v.className === 'portrait') return Creatures.draw(v.getContext('2d'), v.dataset.kind, T, G?.act || 0);
    const e = G.fight.enemies[i], p = posesFor === G.fight && poses[i] || {}, a = since(p.atk), h = since(p.hit), dead = v.parentElement.classList.contains('dead');
    if (dead && v.gone) return;
    const D = dead ? Math.min(1, calm.matches || !p.dead ? 1 : since(p.dead) / .95) : 0;
    v.gone = D === 1;
    Creatures.draw(v.getContext('2d'), v.dataset.kind, T, G.act, { D, H: calm.matches ? 0 : Math.max(0, 1 - h / .32), R: +(e.rage >= 10 || (FOES[e.k].moves2 && e.hp <= e.maxHp / 2)),
      A: calm.matches || a > .8 ? 0 : a < .24 ? -Math.sin(a / .24 * Math.PI / 2) : a < .33 ? -1 + (a - .24) / .09 * 2 : 1 - (a - .33) / .47 });
  });
}

async function playHand() {
  const ids = [...sel], hpWas = G.fight.enemies.map(e => e.hp), r = E.play(G, ids);
  if (!r) return;
  commit(); setBusy(true); sel.clear();
  const S = r.score, els = ids.map(cardEl);
  els.forEach(e => { e.classList.remove('sel', 'deal'); e.classList.add('up'); });
  $('#type').textContent = HANDS[S.type].n;
  if (['straight', 'full', 'flush', 'quads', 'sflush', 'five'].includes(S.type)) banner(HANDS[S.type].n);
  let prev = { chips: 0, mult: 0 }, i = 0;
  for (const st of S.steps) {
    tally(st, '', '');
    const gain = nice(st.chips - prev.chips), more = nice(st.mult - prev.mult), said = [gain && `+${gain}`, more && `${more > 0 ? '+' : ''}${more} Mult`].filter(Boolean).join(', ');
    if (st.id) { const el = cardEl(st.id); els.forEach(e => e.classList.remove('hit')); el.classList.add('hit'); float(el, st.muted ? 'Muted' : said); sfx.tick(i++); }
    else if (st.charm) { const el = app.querySelector(`[data-charm="${st.charm}"]`); kick(el, 'pop'); float(el, said || 'Mult'); burst(el, 'spark', 8, 50); sfx.charm(i++); }
    else if (st.chain) { app.querySelectorAll('.chain li').forEach((l, n) => l.classList.toggle('on', n < S.chain)); kick($('.chain ol'), 'pop'); float($('.chain ol'), `Chain ×${S.pays}`, 'big'); burst($('.chain ol'), 'spark', 6 * S.chain, 60 + 20 * S.chain); sfx.charm(i + S.chain * 2); }
    else if (st.rule) { toast('Weakened by the house rules'); sfx.hurt(); }
    prev = st;
    await wait(st.id ? 150 : st.chain ? 420 : 240);
  }
  els.forEach(e => e.classList.remove('hit'));
  tally(prev, S.atk * (r.hits[0]?.k || 1), S.def);
  await wait(180);
  const struck = foeEl(r.hits[0]?.i ?? G.fight.target);
  S.played.forEach((c, n) => { if (S.scoring.includes(c)) launch(els[n], S.atk ? struck : $('.me'), n * 45); });
  if (!calm.matches) await wait(380);
  for (const b of r.broke) { const el = foeEl(b); el.classList.add('broken'); el.querySelector('.need')?.remove(); el.querySelector('.intent').innerHTML = '<strong>Broken: loses its turn</strong>'; float(el, 'BREAK', 'big break'); burst(el, 'spark', 34, 190); flash('gold'); kick(app, 'quake'); sfx.door(); pose(b, 'hit'); await wait(420); }
  if (S.burn) burst(struck, 'ember', 12, 80);
  if (S.def) { float($('.me'), `+${big(S.def)} Ward`, 'ward'); $('#ward').textContent = big(G.fight.ward); kick($('.me'), 'guard'); sfx.ward(); }
  if (S.heal) { burst($('.me'), 'heart', Math.min(30, S.heal * 3), 60); $('#hp').textContent = G.hp; $('#hptext').textContent = `${G.hp} / ${G.maxHp} HP`; $('#hpbar').style.width = pct(G.hp, G.maxHp) + '%'; }
  if (S.gold) { toast(`+${S.gold} gold`); sfx.coin(); }
  for (const h of r.hits) {
    const el = foeEl(h.i), e = G.fight.enemies[h.i], hp = hpWas[h.i] - h.dmg;
    float(el, h.dmg ? big(h.dmg) : 'Blocked', 'big'); if (h.dmg) pose(h.i, 'hit'); if (h.dmg) slash(el, 1 + Math.min(3, Math.floor(h.dmg / e.maxHp * 5))); if (h.dmg > e.maxHp * .3) kick(app, 'quake'); sfx.slam(h.dead);
    setBar(h.i, hp);
    const bark = STORY.BARKS[e.k];
    if (h.dead) { fell(h.i); if (bark?.end) { say(bark.end, el); await wait(1500); } }
    else if (FOES[e.k].moves2 && hpWas[h.i] > e.maxHp / 2 && hp <= e.maxHp / 2) { say(bark.half, el); pose(h.i, 'atk'); burst(el, 'ember', 30, 170); flash('red'); sfx.door(); await wait(700); }
    await wait(260);
  }
  if (r.stung) { hurtMe(r.stung); $('#hp').textContent = G.hp; $('#hptext').textContent = `${G.hp} / ${G.maxHp} HP`; await wait(200); }
  if (r.shattered.length) toast('Glass card shattered');
  els.forEach(e => { e.classList.remove('up'); e.classList.add('gone'); });
  await wait(r.won ? 950 : 260);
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
      foeHp[L.i] -= L.burn;
      float(el, `Burn ${L.burn}`); pose(L.i, 'hit'); setBar(L.i, foeHp[L.i]); sfx.burn(); burst(el, 'ember', 14, 90);
      if (L.dead) { fell(L.i); const end = STORY.BARKS[G.fight.enemies[L.i].k]?.end; if (end) { say(end, el); await wait(1500); } }
      await wait(380); continue;
    }
    if (L.broken) { float(el, 'Broken'); await wait(350); continue; }
    float(el, L.name); pose(L.i, 'atk'); sfx.growl(VOICE[G.fight.enemies[L.i].k] || 98); await wait(300);
    for (const h of L.hits) {
      hp = Math.max(0, hp - h.dmg); ward -= h.blocked;
      $('#ward').textContent = big(ward); $('#hp').textContent = hp; $('#hptext').textContent = `${hp} / ${G.maxHp} HP`; $('#hpbar').style.width = pct(hp, G.maxHp) + '%';
      if (h.dmg) hurtMe(h.dmg); else { float($('.me'), 'Blocked', 'ward'); kick($('.me'), 'guard'); sfx.ward(); }
      await wait(230);
      if (h !== L.hits.at(-1)) { pose(L.i, 'atk'); poses[L.i].atk -= 150 / meta.speed; }
    }
    if (L.healed) { foeHp[L.i] += L.healed; setBar(L.i, foeHp[L.i]); float(el, `+${L.healed} HP`, 'heal'); burst(el, 'heart', 12, 80); await wait(200); }
    for (const s of L.served || []) if (s.back) { foeHp[s.i] += s.back; setBar(s.i, foeHp[s.i]); float(foeEl(s.i), `+${s.back} HP`, 'heal'); burst(foeEl(s.i), 'heart', 12, 80); }
    if (L.ate) { const c = cardEl(L.ate); if (c) { launch(c, el, 0); sfx.burn(); } toast('It ate one of your cards'); await wait(350); }
    if (L.cork) { hp = G.hp; toast('Your heart drags you back to the surface'); sfx.win(); }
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
      meta.runs++; if (!G.won) meta.killer = FOES[G.killer].n; if (G.won) { meta.wins++; if (!meta.endings.includes(G.ending)) { meta.endings.push(G.ending); news.push(`Ending found: ${STORY.ENDINGS[G.ending].n}.`); } if (G.depth === meta.maxDepth && meta.maxDepth < 8) { meta.maxDepth++; news.push(`Depth ${meta.maxDepth} unlocked. Pick it on the title screen.`); } }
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
  <li><strong>Each hand does something different.</strong> A Pair guards, Three of a Kind staggers, a Straight hits everyone, a Full House is one huge blow. The row above your cards lists every hand you can make now. Click one to pick its cards.</li>
  <li><strong>Chain them.</strong> Play as many hands as your cards allow. Each one that ranks above your best so far this turn raises the chain, multiplies its damage and Ward by ×1, ×2, ×3 and so on, and draws ${E.DRAW} cards. So start small and climb.</li>
  <li><strong>Break them.</strong> Each foe shows what breaks it: a hand, or cards you must score. A broken foe loses its turn and takes double damage. It also shows a suit it resists: a hand that scores that suit is weak and does a quarter, unless it breaks the foe. Elites and bosses brace for a turn after a break.</li>
  <li><strong>Call your shot.</strong> Before you play or discard, you can call a chain of 3 or 4. Until you reach it your chain pays nothing extra. Once you do, it pays double or triple.</li>
  <li>Suits add extras that grow with Mult: ♠ 4 more chips, ♣ Burn, ♦ Ward. ♥ heal 1 each. Burn hurts at the start of the foe's turn and then halves. Ward blocks this turn's attacks.</li>
  <li>Charms trigger left to right, so put + before ×. Click one to move it. Some pairs fuse into something stronger between fights: see Fusions in the menu.</li>
  <li>Cards you keep stay in your hand. The Ace is high or low. From turn 9, the tide rises and foes hit harder every turn.</li>
  <li>The people you meet remember what you choose, and so does the House. There are three endings.</li></ul>
  <p class="dim">Keys: 1 to 9 and 0 pick cards, Enter plays, D discards, E ends the turn, S sorts.</p>`;

const descend = go => curtain(ACTS[G.act + 1].n, `Deck ${G.act + 2} of 3`, go);
const begin = async () => { await curtain(ACTS[0].n, 'Deck 1 of 3', () => { G = E.newRun(menu.runner, menu.depth, Date.now() | 0, { runs: meta.runs, wins: meta.wins, killer: meta.killer || '', fold: meta.endings.includes('fold') }); news = []; commit(); render(); }); if (!meta.helped) { meta.helped = true; saveMeta(); show(HELP); } };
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
    const line = k => { const o = STORY.BARKS[k]?.open; return o && (meta.runs && o[1] || o[0]); };
    if (G.map[r][c].t === 'boss') return curtain(FOES[A.boss[0]].n, line(A.boss[0]), enter);
    enter();
    if (G.screen === 'fight') { const i = G.fight.enemies.findIndex(e => line(e.k)); if (i >= 0) say(line(G.fight.enemies[i].k), foeEl(i)); }
  },
  card: v => { v = +v; if (G.fight.locked.includes(v)) return toast('That card is chilled until next turn'); if (!sel.delete(v)) { if (sel.size >= 5) return toast('Five cards is the most you can play'); sel.add(v); } sfx.tap(); sync(); },
  target: v => { G.fight.target = +v; commit(); sync(); }, play: () => sel.size && playHand(),
  move: v => { const ids = moves[v].ids, off = ids.length === sel.size && ids.every(i => sel.has(i)); sel = new Set(off ? [] : ids); sfx.tap(); sync(); },
  call: v => act(() => E.call(G, G.fight.call === +v ? null : +v), 'coin'),
  fuse: v => { if (act(() => E.fuse(G, v), 'win') === false) return; const el = app.querySelector(`[data-charm="${v}"]`); banner(CHARMS[v].n); flash('gold'); burst(el, 'spark', 40, 160); kick(el, 'pop'); },
  shift: v => { const [i, by] = v.split(',').map(Number); act(() => E.shift(G, i, by)); DO.charm(i + by); },
  fusions: () => show(`<h2>Fusions</h2><p>Hold both charms outside a fight and a Fuse button appears at the top. The new charm takes one slot.</p><table><tr><th>Pair</th><th>Becomes</th></tr>${E.FUSED.map(f => `<tr><td>${CHARMS[f].from.map(k => CHARMS[k].n).join(' + ')}</td><td><strong>${CHARMS[f].n}</strong><br>${CHARMS[f].d}</td></tr>`).join('')}</table>`),
  discard: () => sel.size && tossCards(), end: endTurn,
  sort: () => { meta.sort = meta.sort === 'rank' ? 'suit' : 'rank'; saveMeta(); render(); },
  take: (v, el) => { const [kind, i] = v.split(','); collect(el, G.reward[kind][i].chart ? 'charts' : kind, () => E.takeReward(G, kind, i)); },
  leave: () => act(() => E.leave(G)),
  decide: v => { const id = G.scene.id, go = () => act(() => E.decide(G, +v), id === 'table' ? 'win' : 'tap'); if (STORY.SCENES[id].choices[v].say === '' && id === 'ledger') descend(go); else go(); },
  moveon: () => { const go = () => act(() => E.moveOn(G)); if (G.scene.id === 'ledger' || G.scene.id === 'lamp') descend(go); else go(); },
  buy: (v, el) => { const [kind, i] = v.split(','); collect(el, kind, () => E.buy(G, kind, i)); }, bheal: () => act(() => E.buyHeal(G), 'ward'), bremove: () => act(() => E.buyRemove(G)),
  rest: v => act(() => E.rest(G, v), 'ward'), choose: v => act(() => E.choose(G, +v)), pick: (v, el) => pickOne(+v, el), cancel: () => act(() => E.pickCancel(G)),
  charm: v => { const m = G.charms[v], c = CHARMS[m.k]; show(`<h2>${c.n}</h2><p>${c.d}</p><p class="dim">${E.RARITY[c.r]} charm</p>${G.screen === 'over' ? '' : `<div class="row"><button class="btn" data-a="shift" data-v="${v},-1" ${+v ? '' : 'disabled'}>Move left</button><button class="btn" data-a="shift" data-v="${v},1" ${+v < G.charms.length - 1 ? '' : 'disabled'}>Move right</button></div><p class="dim">Charms trigger left to right.</p>${recipes(m.k)}<div class="row"><button class="btn" data-a="sell" data-v="${v}">Sell for ${E.sellPrice(m)} gold</button></div>`}`); },
  sell: v => { dlg.close(); act(() => E.sell(G, +v), 'coin'); },
  deck: () => { const B = G.screen === 'fight' && G.fight; show(`<h2>Your deck</h2><p>${G.deck.length} cards.${B ? ` ${B.draw.length} left to draw. Faded cards are in your hand or already used.` : ''}</p><div class="grid">${sorted(G.deck).map(c => card(c, { cls: B && !B.draw.includes(c.id) ? 'muted' : '' })).join('')}</div>`); },
  hands: () => show(`<h2>Hands</h2><table><tr><th>Hand</th><th>What it does</th><th>Level</th><th>Chips</th><th>Mult</th><th>Played</th></tr>${Object.entries(HANDS).reverse().map(([k, h]) => `<tr><td>${h.n}</td><td>${h.t}</td><td>${G.levels[k]}</td><td>${h.c + h.lc * (G.levels[k] - 1)}</td><td>×${h.m + h.lm * (G.levels[k] - 1)}</td><td>${G.counts[k] || 0}</td></tr>`).join('')}</table>`),
  menu: () => show(`<h2>Menu</h2><div class="opts"><button class="btn" data-a="speed">Animation speed: ${meta.speed}×</button><button class="btn" data-a="mute">Sound: ${meta.quiet ? 'off' : 'on'}</button><label class="vol">Music<input type="range" min="0" max="1" step=".05" value="${meta.music}" data-vol="music"></label><label class="vol">Effects<input type="range" min="0" max="1" step=".05" value="${meta.sound}" data-vol="sound"></label><button class="btn" data-a="motion">Motion: ${calm.matches ? 'reduced' : 'full'}</button><button class="btn" data-a="help">How to play</button><button class="btn" data-a="fusions">Fusions</button><button class="btn" data-a="key">Progress key</button><button class="btn" data-a="quit">Save and quit to title</button></div>`),
  motion: () => { meta.calm = !calm.matches; saveMeta(); document.body.classList.toggle('calm', meta.calm); if (!looping) loop(); if (G) return DO.menu(); render(); intro(); },
  speed: () => { meta.speed = { 1: 2, 2: 4, 4: 1 }[meta.speed]; saveMeta(); DO.menu(); }, mute: () => { meta.quiet = !meta.quiet; Sound.volume(...levels()); saveMeta(); if (G) DO.menu(); else render(); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled || busy) return; wake(); if (el.closest('#app')) point = mid(el); DO[el.dataset.a](el.dataset.v, el); });
document.addEventListener('input', e => { const k = e.target.dataset.vol; if (!k) return; meta[k] = +e.target.value; meta.quiet = false; Sound.volume(...levels()); });
document.addEventListener('change', e => { if (e.target.dataset.vol) { saveMeta(); sfx.coin(); DO.menu(); } });
document.addEventListener('keydown', e => {
  if (busy || dlg.open || G?.screen !== 'fight' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const n = +e.key, k = e.key.toLowerCase();
  if (/^\d$/.test(e.key)) { const el = app.querySelectorAll('.hand .card')[(n || 10) - 1]; if (el) { wake(); DO.card(el.dataset.v); } }
  else if (e.key === 'Enter' && sel.size && (!document.activeElement?.dataset.a || document.activeElement.dataset.a === 'card')) { e.preventDefault(); if (!$('#bplay').disabled) DO.play(); }
  else if (k === 'd') DO.discard(); else if (k === 'e') DO.end(); else if (k === 's') DO.sort();
});

/* ---------- one frame ---------- */
const sea = $('#sea'), cx = sea.getContext('2d', { alpha: false }), DIM = { fight: 0, scene: .3, title: .25, over: .4 };
let looping = false, cost = 0, odd = false;
function paint() {
  if (!innerWidth || !innerHeight) return; // a pane that has not opened yet
  const now = performance.now();
  if (sea.width !== innerWidth || sea.height !== innerHeight) { sea.width = innerWidth; sea.height = innerHeight; }
  Scene.paint(cx, sea.width, sea.height, G?.act || 0, calm.matches ? 4 : now / 1000, DIM[G ? G.screen : 'title'] ?? .42);
  // On a slow device the cast is redrawn every other frame, which halves the heaviest work.
  if (cost < 7 || (odd = !odd)) drawCast(now);
  cost += (performance.now() - now - cost) * .05;
}
function loop() { looping = !calm.matches; if (looping) { requestAnimationFrame(loop); paint(); } }
render();
addEventListener('resize', () => { app.querySelectorAll('canvas').forEach(v => { v.sized = false; }); if (calm.matches) paint(); });
// A graphics reset or a long sleep wipes stored canvases to black, so rebuild whatever is only painted once.
const repaint = () => { Scene.reset(); Creatures.reset(); if (calm.matches) paint(); };
document.addEventListener('contextrestored', repaint, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) repaint(); });
loop();
if (!meta.introSeen && !calm.matches) { meta.introSeen = true; saveMeta(); intro(); }
