// node test.js          rule checks, then a bot plays whole runs looking for crashes and stuck states
// node test.js 1000     same, with more runs, for balance numbers
const assert = require('node:assert');
const E = require('./engine.js');
const Key = require('./key.js');

for (const [k, s] of Object.entries(require('./sound.js').SONGS)) { // every bar is full, and every chord has a bar of tune
  assert.equal(s.melody.length, s.chords.length, k); s.melody.forEach((b, i) => assert.equal(b.beats, s.beats, `${k} bar ${i + 1}`)); assert(s.chords.every(c => c.tones && c.root >= 0), k);
}

/* rules */
let id = 1;
const C = str => str.split(' ').map(x => ({ id: id++, r: { J: 11, Q: 12, K: 13, A: 14 }[x.slice(0, -1)] || +x.slice(0, -1), s: x.slice(-1), e: null }));
const type = (s, n) => E.evaluate(C(s), n).type;
assert.equal(type('7S'), 'high');
assert.equal(type('7S 7H KD'), 'pair');
assert.equal(type('7S 7H KD KS 9C'), 'two');
assert.equal(type('7S 7H 7D'), 'trips');
assert.equal(type('7S 8H 9D 10S JC'), 'straight');
assert.equal(type('AS 7H 8D 9S 10C'), 'straight', 'ace is low');
assert.equal(type('10S JH QD KS AC'), 'straight', 'ace is high');
assert.equal(type('QS KH AD 7S 8C'), 'high', 'no wrapping');
assert.equal(type('7S 9S JS QS AS'), 'flush');
assert.equal(type('7S 7H 7D 8S 8C'), 'full');
assert.equal(type('7S 7H 7D 7C 8C'), 'quads');
assert.equal(type('7S 8S 9S 10S JS'), 'sflush');
assert.equal(type('7S 7H 7D 7C 7C'), 'five');
assert.equal(type('7S 8H 9D 10S'), 'high');
assert.equal(type('7S 8H 9D 10S', 4), 'straight', 'Missing Finger');
const veiled = C('7S 9S JS QS AH'); veiled[4].e = 'veil';
assert.equal(E.evaluate(veiled).type, 'flush');
assert.deepEqual(E.evaluate([{ id: 0, r: 0, s: 'X' }]).scoring, []);

const fight = (...foes) => { const G = E.newRun('gambler', 0, 1); G.charms = []; E.startFight(G, foes, 'fight'); G.fight.enemies.forEach(e => { e.need = e.wary = null; }); return G; };
const give = (G, str) => { const ids = str.split(' ').map(x => { const [k] = C(x); return G.deck.find(c => c.r === k.r && c.s === k.s).id; }); const B = G.fight; B.hand = [...ids, ...B.hand.filter(i => !ids.includes(i))].slice(0, 8); B.draw = G.deck.map(c => c.id).filter(i => !B.hand.includes(i)); B.disc = []; return ids; };
const read = (G, str) => E.score(G, give(G, str).map(i => E.cardOf(G, i)));
{ const suits = r => E.newRun(r, 0, 1).deck.map(c => c.s).sort().join('').replace(/(.)\1*/g, m => m[0] + m.length); assert.equal(suits('warden'), 'C6D10H8S8'); assert.equal(suits('stoker'), 'C10D8H8S6'); }
{ // each hand has its own job
  let G = fight('hand'), s = read(G, '8S 8C');
  assert.deepEqual([s.atk, s.def, s.burn], [0, Math.round(26 * 2 * .7), 2], 'a pair only guards');
  s = read(G, '8S 8C 8H'); assert.equal(s.atk, Math.round((14 + 24 + 4) * 3 * .8)); assert.equal(s.heal, 1);
  E.play(G, give(G, '8S 8C 8H')); assert(G.fight.enemies[0].weak);
  G = fight('hand', 'jelly'); let r = E.play(G, give(G, '7S 8H 9D 10S JC')); assert.equal(r.hits.length, 2, 'a straight sweeps'); assert.equal(r.hits[0].dmg, Math.min(r.score.atk, G.fight.enemies[0].maxHp));
  G = fight('hand'); assert(read(G, '7S 9S JS QS AS').pierce);
  assert.equal(E.play(G, [9999]), null, 'cannot play a card you do not hold'); assert.equal(E.play(G, [G.fight.hand[0], G.fight.hand[0]]), null, 'cannot play a card twice');
}
{ // chain: only a better hand raises it and draws
  const G = fight('fathom'); G.fight.marked = []; const pay = () => G.fight.hand.length;
  let r = E.play(G, give(G, '7S 7H')); assert.deepEqual([r.score.chain, r.score.pays, r.drawn, pay()], [1, 1, 2, 8]);
  r = E.play(G, give(G, '8S 8H')); assert.deepEqual([r.score.pays, r.drawn, pay()], [1, 0, 6], 'an equal hand does not raise it');
  r = E.play(G, give(G, '9S 9H 9D')); assert.deepEqual([r.score.chain, r.score.pays, r.drawn], [2, 2, 2]);
  r = E.play(G, give(G, 'KS')); assert.equal(r.score.pays, 1); assert.equal(E.play(G, give(G, 'QS')), null, 'one jab a turn');
}
{ // calls
  const G = fight('hand'); assert(!E.call(G, 5)); assert(E.call(G, 3)); G.fight.enemies[0].hp = G.fight.enemies[0].maxHp = 1e6;
  assert.equal(E.play(G, give(G, '7S 7H')).score.pays, 1); assert(!E.call(G, null), 'no backing out');
  assert.equal(E.play(G, give(G, '9S 9H 9D')).score.pays, 1, 'nothing until you make it');
  assert.equal(E.play(G, give(G, '7S 8H 9C 10S JC')).score.pays, 6, 'then double');
}
{ // breaking, and one check for each trait
  let G = fight('crab'), e = G.fight.enemies[0]; const atk = read(G, '8S 8C 8H').atk;
  assert.equal(E.forecast(G, read(G, '8S 8C 8H')).hits[0].dmg, Math.floor(atk / 2), 'shell halves'); e.need = 'trips';
  assert.equal(E.play(G, give(G, '8S 8C 8H')).hits[0].dmg, atk * 2, 'until broken'); assert.equal(E.incoming(G), 0); G.hp = 50; E.endTurn(G); assert.equal(G.hp, 50, 'a broken foe does nothing');
  G = fight('gull'); assert.equal(E.forecast(G, { type: 'full', scoring: [], atk: 40, chain: 1 }).hits[0].dmg, 10); assert.equal(E.forecast(G, { type: 'full', scoring: [], atk: 40, chain: 2 }).hits[0].dmg, 40);
  G = fight('shark'); const bite = chain => E.forecast(G, { type: 'full', scoring: [], atk: 40, chain }).hits[0].dmg; assert.equal(bite(3), 20); E.call(G, 3); assert.deepEqual([bite(2), bite(3)], [20, 40]); G.fight.chain = 3; assert.equal(bite(1), 40, 'stays won over');
  const opens = (need, str) => { const G = fight('hand'); G.fight.enemies[0].need = need; return E.forecast(G, read(G, str)).broke.length === 1; };
  assert(opens('H2', '8H 8C 9H 9D') && !opens('H2', '8H 8C')); assert(opens('low', '8S 8C 8H') && !opens('low', '8S 8C') && !opens('low', '10S 10C 10H')); assert(opens('face', 'JS JC JH') && !opens('face', 'AS AC AH'));
  const half = (foe, str) => { const G = fight(foe); return E.forecast(G, read(G, str)).hits[0].half; };
  assert(half('mimic', '7S 8H 9D 10S JC') && !half('mimic', '8S 8C 8H'), 'luggage'); assert(half('bellman', '8S 8C 8H') && !half('bellman', '8S 8C 9H 9D'), 'bellman');
  G = fight('squid'); assert(!E.forecast(G, read(G, '8S 8C')).hits[0]?.half, 'no ink yet'); E.play(G, give(G, '8S 8C')); const inked = str => E.forecast(G, read(G, str)).hits[0].half;
  assert(inked('9S 9H 9D') && !inked('9C 9H 9D'), 'only the first suit is inked'); G.hp = 75; G.fight.enemies[0].broken = true; E.endTurn(G); assert(inked('9S 9H 9D'), 'ink lasts into the next turn');
  assert(half('hand', '10S 10C 10H') && !half('hand', '9S 9C 9H'), 'deckhand'); assert(half('eel', 'JS JC JH') && !half('eel', 'AS AC AH') && !half('eel', '10S 10C 10H'), 'eel');
  const bait = str => E.forecast(G, E.score(G, C(str).map(k => G.deck.find(c => c.r === k.r && c.s === k.s)))).hits[0].half;
  G = fight('angler'); give(G, '8S 8C 8H AS AD AC'); assert(bait('8S 8C 8H') && !bait('AS AD AC'), 'angler');
  G = fight('diver'); const low = give(G, '8S 8C 8H 7S AS AD AC 9D')[3]; assert(bait('8S 8C 8H')); G.fight.locked = [low]; assert(!bait('8S 8C 8H') && bait('AS AD AC'), 'diver ignores locked cards');
  G.fight.junk = [{ id: 999, r: 0, s: 'X', e: null }]; G.fight.hand.push(999); assert(!bait('8S 8C 8H'), 'diver ignores junk');
  G = fight('eel'); G.fight.enemies[0].wary = 'S'; const at = str => E.forecast(G, read(G, str)), full = str => read(G, str).atk;
  assert.equal(at('8S 8C 8H').hits[0].dmg, Math.floor(full('8S 8C 8H') / 4), 'a resisted suit'); assert.equal(at('8C 8H 8D').hits[0].dmg, full('8C 8H 8D')); assert.equal(at('JS JC JH').hits[0].dmg, Math.floor(full('JS JC JH') / 4), 'does not stack with a rule');
  const ash = read(G, '8S 8C 8H').burn; assert(ash > 1); assert.equal(at('8S 8C 8H').burn, Math.round(ash / 4)); E.play(G, give(G, '8S 8C 8H')); assert.equal(G.fight.enemies[0].burn, Math.round(ash / 4), 'weak hands burn less');
  for (let i = 0; i < 40; i++) { G = E.newRun('gambler', 0, i); E.startFight(G, ['crab'], 'fight'); const e = G.fight.enemies[0]; assert('SCHD'.includes(e.wary) && e.wary !== e.need[0], 'never resists the suit that breaks it'); }
  G = fight('chandel'); assert(read(G, '8S 8C 8H').halved && !read(G, '8S 8C 9H 9D').halved);
  G = fight('pit'); E.play(G, give(G, '8S 8C 9H 9D')); assert(read(G, '7S 7C 7H').halved && !read(G, '7S 8H 9D 10S JC').halved);
  G = fight('jelly', 'jelly'); G.fight.enemies[0].hp = 10; assert.deepEqual(E.forecast(G, { type: 'full', scoring: [], atk: 100, chain: 1 }).hits.map(h => h.dmg), [10, 90], 'overkill spills');
  G = fight('diver'); G.fight.enemies[0].ward = 500; G.fight.enemies[0].need = 'trips'; E.play(G, give(G, '8S 8C 8H')); assert.equal(G.fight.enemies[0].ward, 0);
  G = fight('dealer'); E.play(G, give(G, '7S 7H')); assert.equal(read(G, '8S 8C 8H').pays, 1, 'rake takes a step');
  G = fight('figure'); assert.equal(read(G, '8S 8C 8H').chips, 14 + 4);
  G = fight('widow'); assert(read(G, 'KS KC').halved); assert(!read(G, 'KS KH').halved);
  G = fight('harbour'); assert(read(G, '8S 8C 8H').halved && !read(G, 'JS JC JH').halved);
  G = fight('mimic'); G.hp = 75; E.endTurn(G); assert.equal(G.fight.enemies[0].ate.length, 1); G.fight.enemies[0].hp = 1; G.fight.enemies[0].ward = 0; const n = G.fight.disc.length; E.play(G, G.fight.hand.slice(0, 1)); assert(!G.fight.enemies[0].ate.length && G.fight.disc.length > n, 'eaten cards come back');
}
{ // charm order and fusions
  const G = fight('hand'); G.charms = [{ k: 'straw' }, { k: 'sails' }]; assert.equal(read(G, '8S 8C').mult, (2 + 2) * 1.5); E.shift(G, 0, 1); assert.equal(read(G, '8S 8C').mult, 2 * 1.5 + 2);
  G.charms = [{ k: 'lung' }, { k: 'cork' }, { k: 'rosary' }]; assert(!E.fuse(G, 'second'), 'not in a fight'); G.screen = 'map'; assert.deepEqual(E.canFuse(G), ['second']); assert(E.fuse(G, 'second')); assert.deepEqual(G.charms.map(c => c.k), ['lung', 'second']);
  for (const f of E.FUSED) for (const k of E.CHARMS[f].from) assert(E.CHARMS[k] && E.CHARMS[k].r < 3);
}
for (const s of Object.values(E.STORY.SCENES)) for (const r of Object.keys(E.RUNNERS)) for (const truths of [[], ['a', 'b', 'c']]) for (const past of [{}, { runs: 1, killer: 'X' }, { runs: 2, wins: 1 }, { runs: 3, wins: 2, fold: true }]) for (const l of s.lines({ past, truths })) assert(typeof (l[r] || l) === 'string');

/* bot */
const copy = G => { const B = G.fight, H = { ...G, counts: { ...G.counts }, stats: { ...G.stats }, fight: { ...B, enemies: B.enemies.map(e => ({ ...e })), draw: [], disc: [] } }; return H; };
// Worth of ending the turn here: share of foe HP removed, less share of your HP lost.
function worth(G, from) {
  if (G.screen !== 'fight') return 3 - (from.hp - G.hp) / from.hp;
  const left = E.alive(G).reduce((n, e) => n + Math.max(0, e.hp - e.burn * 1.3) + e.ward * .3, 0) + E.alive(G).length * from.pool * .06;
  return (from.pool - left) / from.pool - Math.min(3, (E.threat(G) / Math.max(1, G.hp)) ** 1.3 * 2 + (E.threat(G) >= G.hp ? 3 : 0)) + (G.hp - from.hp) / G.maxHp;
}
// Looks through whole turns made from the cards in hand. Returns the best line for each opening hand, best first.
function plan(G, each = 2, deep = 3) {
  const from = { hp: G.hp, pool: E.alive(G).reduce((n, e) => n + e.hp + e.ward * .3, 0) * 1.06 || 1 };
  const go = (S, d) => {
    let top = { v: worth(S, from), line: [] };
    if (d && S.screen === 'fight') for (const o of E.options(S, d === deep ? each : 1)) { const H = copy(S); if (!E.play(H, o.ids)) continue; const r = go(H, d - 1); if (r.v > top.v) top = { v: r.v, line: [o, ...r.line] }; }
    return top;
  };
  const stop = worth(G, from), out = [];
  for (const o of E.options(G, each)) { const H = copy(G); if (!E.play(H, o.ids)) continue; const r = go(H, deep - 1); out.push({ v: r.v, gain: r.v - stop, line: [o, ...r.line] }); }
  return out.sort((a, b) => b.v - a.v);
}
const plain = G => { const o = E.options(G, 1, true).sort((a, b) => b.s.atk + b.s.def - a.s.atk - a.s.def)[0]; return o ? [{ gain: 1, line: [o] }] : []; }; // plays the biggest number and ignores the foes
function botFight(G, opts = {}) {
  const think = opts.naive ? plain : plan; let turns = 0;
  while (G.screen === 'fight') {
    assert(++turns < 80, 'fight never ends');
    const B = G.fight; let first = true;
    for (let n = 0; G.screen === 'fight'; n++) {
      assert(n < 40, 'turn never ends');
      let ways = think(G), top = ways[0];
      if (first && !opts.naive) { first = false; // call a chain when the cards in hand already make it, or nearly
        const steps = top ? top.line.filter(o => o.type !== 'high').length : 0, need = E.alive(G).some(e => E.FOES[e.k].trait === 'stakes');
        if (steps >= 3 || need) { E.call(G, 3); const alt = think(G); if (need || alt[0].v > top.v) { ways = alt; top = ways[0]; } else E.call(G, null); }
      }
      opts.watch?.(G, ways);
      const use = new Set(top?.gain > 0 ? top.line.flatMap(o => o.ids) : []), toss = B.hand.filter(i => !use.has(i) && !B.locked.includes(i)).slice(0, 5);
      if (B.discards > 0 && toss.length > 1 && !(top?.v > 2)) { E.discard(G, toss); continue; }
      if (!top || top.gain <= 0) break;
      const o = top.line[0], foe = E.forecast(G, o.s), hp = B.enemies.map(e => e.hp), r = E.play(G, o.ids);
      assert(r, 'bot made an illegal play'); assert.deepEqual([r.score.atk, r.score.def, r.hits, r.broke], [o.s.atk, o.s.def, foe.hits, foe.broke], 'preview must match the result');
      r.hits.forEach(h => assert.equal(B.enemies[h.i].hp, hp[h.i] - h.dmg));
    }
    if (G.screen === 'fight') {
      assert.equal(new Set([...B.hand, ...B.draw, ...B.disc]).size, G.deck.length + B.junk.length - B.enemies.reduce((n, e) => n + e.ate.length, 0), 'cards lost or duplicated');
      const guess = E.threat(G), hp = G.hp, lucky = B.enemies.length > 1 || B.enemies.some(e => e.burn) || G.charms.some(c => c.k === 'cork' || c.k === 'second'); E.endTurn(G);
      if (!lucky && G.screen === 'fight') assert.equal(G.hp, hp - guess, 'the threat shown must be what you lose');
    }
  }
  return turns;
}
const scenes = new Set(), fused = new Set();
function botRun(seed, runner, depth, opts = {}) {
  let G = E.newRun(runner, depth, seed), steps = 0; if (opts.charm) G.boons = [opts.charm]; const turns = [];
  const rand = n => Math.floor(Math.random() * n);
  while (G.screen !== 'over') {
    assert(++steps < 600, 'run never ends on ' + G.screen);
    G = Key.parse(JSON.stringify(G)); // a save and reload at every step must be harmless, and any state must fit in a key
    if (G.screen === 'scene') { const S = G.scene; if (S.said !== false) E.moveOn(G); else { scenes.add(S.id + ':' + G.runner); const n = E.STORY.SCENES[S.id].choices.length; let i = opts.choice ? opts.choice(S.id) : rand(n); if (!E.canDo(G, i)) i = 0; assert(E.decide(G, i), 'choice refused'); } }
    else if (G.screen === 'boon') E.takeBoon(G, G.boons[0]);
    else if (G.screen === 'map') {
      const w = { rest: G.hp < G.maxHp * .5 ? 9 : 1, shop: G.gold > 90 ? 6 : 1, elite: G.hp > G.maxHp * .7 ? 5 : 0, treasure: 8, event: 3, fight: 3, boss: 1 };
      const a = E.available(G).sort((x, y) => w[G.map[y.r][y.c].t] - w[G.map[x.r][x.c].t]); assert(a.length, 'dead end'); E.enter(G, a[0].r, a[0].c);
    }
    else if (G.screen === 'fight') { const act = G.act, t = G.fight.type; turns.push([act, t, botFight(G, opts)]); }
    else if (G.screen === 'reward') { if (G.reward.charms.length) E.takeReward(G, 'charms', 0); E.takeReward(G, 'items', G.levels[G.reward.items[2]?.chart] ? 2 : 0); E.leave(G); }
    else if (G.screen === 'shop') { for (const k of ['charms', 'charts']) G.shop[k].forEach((_, i) => E.buy(G, k, i)); if (!E.buyRemove(G)) E.leave(G); }
    else if (G.screen === 'rest') E.rest(G, G.hp < G.maxHp * .7 ? 'sleep' : 'etch');
    else if (G.screen === 'event') { if (G.event.result) E.leave(G); else E.choose(G, rand(3)); }
    else if (G.screen === 'pick') { if (!E.pickCard(G, G.deck[rand(G.deck.length)].id)) E.pickCancel(G); }
    const f = E.canFuse(G)[0]; if (f) { E.fuse(G, f); fused.add(f); }
    assert(G.hp <= G.maxHp && G.gold >= 0 && Number.isFinite(G.hp), 'bad state');
  }
  return { G, turns };
}
if (require.main !== module) { module.exports = { E, botRun, plan, copy }; return; }
const N = +process.argv[2] || 12;
for (const [k, pick] of [['walk', 0], ['sit', 1], ['fold', 2]]) { // every ending can be reached
  let G; for (let s = 1; s < 80 && G?.ending !== k; s++) G = botRun(s, 'gambler', 0, { choice: id => id === 'table' ? pick : 0 }).G;
  assert.equal(G.ending, k);
}
for (const [runner, depth] of [['gambler', 0], ['stoker', 0], ['warden', 0], ['gambler', 5]]) {
  const ends = {}, len = {}; let wins = 0, bestHit = 0;
  for (let i = 0; i < N; i++) {
    const { G, turns } = botRun(i * 7919 + 1, runner, depth);
    if (G.won) wins++; else { const k = `${G.act + 1}:${G.killer}`; ends[k] = (ends[k] || 0) + 1; }
    bestHit = Math.max(bestHit, G.stats.best);
    turns.forEach(([a, t, n]) => { const L = len[`${a + 1}${t}`] ??= [0, 0]; L[0] += n; L[1]++; });
  }
  console.log(`${runner} depth ${depth}: ${wins}/${N} won, best hit ${bestHit}`);
  console.log('  deaths', Object.entries(ends).sort((a, b) => b[1] - a[1]).map(e => e.join(' ')).join(', '));
  console.log('  turns ', Object.entries(len).sort().map(([k, [t, n]]) => `${k} ${(t / n).toFixed(1)}`).join(', '));
}

assert.equal(scenes.size, Object.keys(E.STORY.SCENES).length * 3, 'every character sees every scene');
(async () => { // progress keys
  const runners = Object.keys(E.RUNNERS), mine = { runs: 5, wins: 2, best: 900, maxDepth: 1, helped: true, speed: 2, endings: ['walk'], unlocked: ['gambler', 'stoker'] };
  const run = E.newRun('gambler', 0, 3), key = await Key.make({ meta: mine, run });
  assert.deepEqual(await Key.read(key.replace(/(.{60})/g, '$1\n ')), { meta: mine, run }, 'survives line breaks');
  for (const bad of ['', 'hello', key.slice(0, -9), key.slice(0, 60) + 'AAAA' + key.slice(64), 'FATHOM1-']) await assert.rejects(Key.read(bad));
  for (const run of [{ v: 3, hp: '<img src=x>' }, { v: 3, id: '1" onclick="x' }, { v: 2 }]) await assert.rejects(async () => Key.read(await Key.make({ meta: {}, run })));
  const m = Key.merge(mine, { runs: 1, wins: 9, best: 'x', maxDepth: 99, speed: 7, unlocked: ['warden', 'nobody'], endings: ['fold', 'nope'] }, runners);
  assert.deepEqual(m, { ...mine, wins: 9, maxDepth: 8, unlocked: runners, endings: ['walk', 'fold'] });
  assert.deepEqual(Key.merge(mine, {}, runners), mine);
  console.log(`ok, a fresh run makes a ${key.length} character key`);
})();
