// node test.js          rule checks, then a bot plays whole runs looking for crashes and stuck states
// node test.js 1000     same, with more runs, for balance numbers
const assert = require('node:assert');
const E = require('./engine.js');
const Key = require('./key.js');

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

{ // black strikes, red guards, clubs burn, hearts heal
  const G = E.newRun('gambler', 0, 1); G.charms = []; G.hp = 50;
  E.startFight(G, ['crab'], 'fight');
  const find = (r, s) => G.deck.find(c => c.r === r && c.s === s);
  let s = E.score(G, [find(8, 'S'), find(8, 'C')]);
  assert.deepEqual([s.atk, s.def, s.burn], [(6 + 11 + 8) * 2, 0, 2]);
  s = E.score(G, [find(8, 'H'), find(8, 'D')]);
  assert.deepEqual([s.atk, s.def, s.heal], [0, 50, 1]);
  G.fight.mute = 'S';
  assert.equal(E.score(G, [find(8, 'S'), find(8, 'C')]).atk, (6 + 8) * 2);
  assert.equal(E.play(G, [9999]), null, 'cannot play a card you do not hold');
  assert.equal(E.play(G, [G.fight.hand[0], G.fight.hand[0]]), null, 'cannot play a card twice');
}

/* bot */
function subsets(a) { const out = []; for (let m = 1; m < 1 << a.length; m++) { const s = a.filter((_, i) => m >> i & 1); if (s.length <= 5) out.push(s); } return out; }
function best(G) {
  const B = G.fight, hand = B.hand.filter(i => !B.locked.includes(i));
  const pool = E.alive(G).reduce((n, e) => n + e.hp + e.ward, 0), need = Math.max(0, E.incoming(G) - B.ward);
  const w = G.hp < G.maxHp * .5 ? 3 : 1.8;
  let top = null;
  for (const ids of subsets(hand)) {
    const s = E.score(G, ids.map(i => E.cardOf(G, i)));
    const v = s.atk >= pool ? 1e6 : Math.min(s.atk, pool) + s.burn * 3 + s.heal * 2 + Math.min(s.def, need) * w - ids.length * .01;
    if (!top || v > top.v) top = { ids, v, s };
  }
  return top;
}
function botFight(G) {
  let turns = 0;
  while (G.screen === 'fight') {
    assert(++turns < 80, 'fight never ends');
    const B = G.fight;
    while (G.screen === 'fight' && B.plays > 0) {
      let b = best(G);
      while (b && B.discards > 0 && ['high', 'pair', 'two'].includes(b.s.type) && b.v < 1e6) {
        const keep = new Set(b.s.scoring.map(c => c.id));
        const bySuit = E.SUITS.split('').map(s => B.hand.filter(i => E.cardOf(G, i).s === s)).sort((x, y) => y.length - x.length)[0];
        if (bySuit.length >= 4) { keep.clear(); bySuit.forEach(i => keep.add(i)); }
        const toss = B.hand.filter(i => !keep.has(i) && !B.locked.includes(i)).slice(0, 5);
        if (!toss.length) break;
        E.discard(G, toss); b = best(G);
      }
      if (!b) break;
      const hpBefore = E.alive(G).reduce((n, e) => n + e.hp, 0), r = E.play(G, b.ids);
      assert(r, 'bot made an illegal play');
      assert.equal(r.score.atk, b.s.atk, 'preview must match the result');
      assert(E.alive(G).reduce((n, e) => n + e.hp, 0) <= hpBefore);
    }
    if (G.screen === 'fight') {
      assert.equal(new Set([...B.hand, ...B.draw, ...B.disc]).size, G.deck.length + B.junk.length, 'cards lost or duplicated');
      E.endTurn(G);
    }
  }
  return turns;
}
function botRun(seed, runner, depth) {
  let G = E.newRun(runner, depth, seed), steps = 0; const turns = [];
  const rand = n => Math.floor(Math.random() * n);
  while (G.screen !== 'over') {
    assert(++steps < 600, 'run never ends on ' + G.screen);
    G = Key.parse(JSON.stringify(G)); // a save and reload at every step must be harmless, and any state must fit in a key
    if (G.screen === 'boon') E.takeBoon(G, G.boons[0]);
    else if (G.screen === 'map') {
      const w = { rest: G.hp < G.maxHp * .5 ? 9 : 1, shop: G.gold > 90 ? 6 : 1, elite: G.hp > G.maxHp * .7 ? 5 : 0, treasure: 8, event: 3, fight: 3, boss: 1 };
      const a = E.available(G).sort((x, y) => w[G.map[y.r][y.c].t] - w[G.map[x.r][x.c].t]); assert(a.length, 'dead end'); E.enter(G, a[0].r, a[0].c);
    }
    else if (G.screen === 'fight') { const act = G.act, t = G.fight.type; turns.push([act, t, botFight(G)]); }
    else if (G.screen === 'reward') { if (G.reward.charms.length) E.takeReward(G, 'charms', 0); E.takeReward(G, 'items', G.levels[G.reward.items[2]?.chart] ? 2 : 0); E.leave(G); }
    else if (G.screen === 'shop') { for (const k of ['charms', 'charts']) G.shop[k].forEach((_, i) => E.buy(G, k, i)); if (!E.buyRemove(G)) E.leave(G); }
    else if (G.screen === 'rest') E.rest(G, G.hp < G.maxHp * .7 ? 'sleep' : 'etch');
    else if (G.screen === 'event') { if (G.event.result) E.leave(G); else E.choose(G, rand(3)); }
    else if (G.screen === 'pick') { if (!E.pickCard(G, G.deck[rand(G.deck.length)].id)) E.pickCancel(G); }
    assert(G.hp <= G.maxHp && G.gold >= 0 && Number.isFinite(G.hp), 'bad state');
  }
  return { G, turns };
}
const N = +process.argv[2] || 60;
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

(async () => { // progress keys
  const runners = Object.keys(E.RUNNERS), mine = { runs: 5, wins: 2, best: 900, maxDepth: 1, helped: true, speed: 2, unlocked: ['gambler', 'stoker'] };
  const run = E.newRun('gambler', 0, 3), key = await Key.make({ meta: mine, run });
  assert.deepEqual(await Key.read(key.replace(/(.{60})/g, '$1\n ')), { meta: mine, run }, 'survives line breaks');
  for (const bad of ['', 'hello', key.slice(0, -9), key.slice(0, 60) + 'AAAA' + key.slice(64), 'FATHOM1-']) await assert.rejects(Key.read(bad));
  for (const run of [{ v: 1, hp: '<img src=x>' }, { v: 1, id: '1" onclick="x' }, { v: 2 }]) await assert.rejects(async () => Key.read(await Key.make({ meta: {}, run })));
  const m = Key.merge(mine, { runs: 1, wins: 9, best: 'x', maxDepth: 99, speed: 7, unlocked: ['warden', 'nobody'] }, runners);
  assert.deepEqual(m, { ...mine, wins: 9, maxDepth: 8, unlocked: runners });
  assert.deepEqual(Key.merge(mine, {}, runners), mine);
  console.log(`ok, a fresh run makes a ${key.length} character key`);
})();
