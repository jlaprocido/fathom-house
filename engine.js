// Rules and content. No DOM. The run state G is plain JSON, so saving is JSON.stringify(G).
const Engine = (() => {
  const STORY = typeof module !== 'undefined' ? require('./story.js') : Story;
  const SUITS = 'SCHD';
  const RANKS = [7, 8, 9, 10, 11, 12, 13, 14];
  const SLOTS = 5, MIN_DECK = 10, LAST_ROW = 6;
  const isBlack = c => c.s === 'S' || c.s === 'C';
  const pips = c => c.r === 14 ? 11 : Math.min(c.r, 10);

  // Weakest first: a hand must beat the best one so far this turn to raise the chain.
  // c/m: base chips and mult. lc/lm: gained per level. d/w: share of the hand's power dealt as damage, gained as Ward.
  const HANDS = {
    high:     { n: 'High Card',       v: 'Jab',     c: 3,  m: 1, lc: 5,  lm: 1, d: 1,   w: 0,  t: 'A small hit. Once a turn. Does not chain.' },
    pair:     { n: 'Pair',            v: 'Guard',   c: 6,  m: 2, lc: 6,  lm: 1, d: 0,   w: .7, t: 'All Ward, no damage.' },
    two:      { n: 'Two Pair',        v: 'Parry',   c: 10, m: 2, lc: 7,  lm: 1, d: .6,  w: .4, t: 'Damage and Ward.' },
    trips:    { n: 'Three of a Kind', v: 'Stagger', c: 14, m: 3, lc: 8,  lm: 1, d: .8,  w: 0,  t: 'Damage, and the foe hits for half this turn.' },
    straight: { n: 'Straight',        v: 'Sweep',   c: 14, m: 3, lc: 8,  lm: 1, d: .9,  w: 0,  t: 'Hits every foe in full.', all: 1 },
    flush:    { n: 'Flush',           v: 'Surge',   c: 18, m: 3, lc: 9,  lm: 1, d: 1,   w: 0,  t: 'Damage plus its suit: ♠ ignores Ward, ♣ burns, ♥ heals 10, ♦ gives Ward.', surge: 1 },
    full:     { n: 'Full House',      v: 'Hammer',  c: 20, m: 3, lc: 9,  lm: 1, d: 1.5, w: 0,  t: 'One huge blow.' },
    quads:    { n: 'Four of a Kind',  v: 'Execute', c: 28, m: 5, lc: 12, lm: 2, d: 1.2, w: 0,  t: 'A finishing blow. Always breaks the foe.' },
    sflush:   { n: 'Straight Flush',  v: 'Deluge',  c: 35, m: 6, lc: 14, lm: 2, d: 1,   w: 0,  t: 'A Sweep and a Surge at once.', all: 1, surge: 1 },
    five:     { n: 'Five of a Kind',  v: 'Impossible', c: 40, m: 7, lc: 15, lm: 2, d: 1.5, w: 0, t: 'It should not exist. Breaks every foe.', all: 1 },
  };
  const ORDER = Object.keys(HANDS);
  const DRAW = 2, MAX_HAND = 11;
  // Call a chain before you act. Until you reach it your chain pays nothing. From then on it pays this many times over.
  const CALLS = { 3: 2, 4: 3 };

  const MARKS = {
    keen:  { n: 'Keen',    d: '+8 chips when scored' },
    fever: { n: 'Fevered', d: '+1 Mult when scored' },
    gild:  { n: 'Gilded',  d: '+3 gold when scored' },
    glass: { n: 'Glass',   d: '×1.5 Mult when scored, 1 in 5 chance to shatter for good' },
    echo:  { n: 'Echo',    d: 'Scores twice' },
    veil:  { n: 'Veiled',  d: 'Counts as any suit for flushes' },
  };

  // r: rarity. card() runs for each scored card, then on() runs left to right, so slot order matters.
  const CHARMS = {
    knuckle:  { r: 0, g: '✊', n: 'Brass Knuckle',    d: '+1 Mult for each step of your chain', on: c => { c.mult += c.chain; } },
    twins:    { r: 0, g: '⚭', n: 'Twin Coins',       d: 'Pairs also deal their Ward as damage' },
    harpoon:  { r: 0, g: '♠', n: 'Harpoon',          d: 'Scored ♠ give +8 chips', card: (c, k) => { if (k.s === 'S') c.chips += 8; } },
    tar:      { r: 0, g: '♣', n: 'Tar Lamp',         d: '+1 chip for every 4 Burn on your target', on: (c, G) => { c.chips += Math.floor((G.fight.enemies[G.fight.target]?.burn || 0) / 4); } },
    rosary:   { r: 0, g: '♥', n: 'Coral Rosary',     d: 'Hands that score 2 or more ♥ heal 5 more', on: c => { if (c.scoring.filter(k => k.s === 'H').length > 1) c.heal += 5; } },
    plate:    { r: 0, g: '♦', n: 'Hull Plate',       d: 'Scored ♦ give 5 more Ward', card: (c, k) => { if (k.s === 'D') c.dia += 5; } },
    straw:    { r: 0, g: '☰', n: 'Short Straw',      d: '+2 Mult on hands of 3 cards or fewer', on: c => { if (c.scoring.length <= 3) c.mult += 2; } },
    court:    { r: 0, g: '♛', n: 'Court Invitation', d: 'Scored J, Q and K give +6 chips', card: (c, k) => { if (k.r > 10 && k.r < 14) c.chips += 6; } },
    sounding: { r: 0, g: '⚲', n: 'Sounding Line',    d: '+4 chips for each card left in hand', on: c => { c.chips += 4 * c.held.length; } },
    lung:     { r: 0, g: '◎', n: 'Spare Lung',       d: '+1 discard each turn' },
    coat:     { r: 0, g: '☂', n: 'Oilskin Coat',     d: 'Keep half your unused Ward between turns' },
    pawn:     { r: 0, g: '⚖', n: 'Pawn Ticket',      d: 'Breaking a foe gives 7 gold' },
    finger:   { r: 1, g: '☟', n: 'Missing Finger',   d: 'Straights and Flushes need only 4 cards' },
    pocket:   { r: 1, g: '⊞', n: 'Deep Pockets',     d: '+1 hand size' },
    tally:    { r: 1, g: '☠', n: 'Tally Knife',      d: '+1 Mult for each time you broke a foe this fight', on: (c, G) => { c.mult += G.fight.breaks; } },
    hymnal:   { r: 1, g: '♪', n: 'Drowned Hymnal',   d: '+1 chip for each card discarded this fight', on: (c, G) => { c.chips += G.fight.discarded; } },
    bell:     { r: 1, g: '♨', n: 'Opening Bell',     d: 'Your first hand each turn draws 1 more card' },
    candle:   { r: 1, g: '☼', n: 'Last Candle',      d: '×1.5 Mult if it leaves 3 or fewer cards in your hand', on: c => { if (c.held.length <= 3) c.mult *= 1.5; } },
    sails:    { r: 1, g: '⚑', n: 'Black Sails',      d: '×1.5 Mult if every scored card is the same colour', on: c => { if (c.scoring.every(isBlack) || !c.scoring.some(isBlack)) c.mult *= 1.5; } },
    keel:     { r: 1, g: '⚓', n: 'Spiked Keel',      d: 'A third of the Ward a hand gives is also dealt as damage' },
    mirror:   { r: 1, g: '◐', n: 'Mirror Shard',     d: 'The first scored card scores 2 more times' },
    hook:     { r: 1, g: '☾', n: 'Gilt Hook',        d: '+1 Mult per 40 gold held', on: (c, G) => { c.mult += Math.floor(G.gold / 40); } },
    ladder:   { r: 1, g: '☷', n: 'Rope Ladder',      d: 'Straights have ×1.75 Mult', on: c => { if (c.type === 'straight' || c.type === 'sflush') c.mult *= 1.75; } },
    wheel:    { r: 2, g: '☸', n: "Captain's Wheel",  d: 'Called chains need one less step' },
    company:  { r: 2, g: '♟', n: 'Low Company',      d: 'Scored 7, 8 and 9 score twice' },
    deadman:  { r: 2, g: '✝', n: "Dead Man's Hand",  d: '×4 Mult on Two Pair with an Ace or an 8', on: c => { if (c.type === 'two' && c.scoring.some(k => k.r === 14 || k.r === 8)) c.mult *= 4; } },
    crown:    { r: 2, g: '♚', n: 'Abyssal Crown',    d: '×1.3 Mult for each King left in hand', on: c => { c.mult *= 1.3 ** c.held.filter(k => k.r === 13).length; } },
    compass:  { r: 2, g: '✦', n: 'Blood Compass',    d: '×1.75 Mult while at half HP or less', on: (c, G) => { if (G.hp <= G.maxHp / 2) c.mult *= 1.75; } },
    cork:     { r: 2, g: '❤', n: 'Cork Heart',       d: 'The first time you would die, rise with half HP. Then it is gone.' },
    idol:     { r: 2, g: '♆', n: 'Furnace Idol',     d: 'Burn never fades' },
    house:    { r: 2, g: '⌂', n: 'House Edge',       d: '×1.75 Mult on hands of 5 scored cards', on: c => { if (c.scoring.length >= 5) c.mult *= 1.75; } },
    // Fused from two others. Never offered.
    mirrors:  { r: 3, from: ['twins', 'mirror'], g: '❖', n: 'Hall of Mirrors', d: 'Every card in a Pair or Two Pair scores twice, and Pairs also deal their Ward as damage' },
    boiler:   { r: 3, from: ['tar', 'idol'], g: '♨', n: 'Boiler Heart', d: 'Burn never fades. +1 chip for every 2 Burn on your target', on: (c, G) => { c.chips += Math.floor((G.fight.enemies[G.fight.target]?.burn || 0) / 2); } },
    spiral:   { r: 3, from: ['finger', 'ladder'], g: '§', n: 'Spiral Stair', d: 'Straights need only 3 cards and have ×2 Mult. Flushes need 4', on: c => { if (c.type === 'straight' || c.type === 'sflush') c.mult *= 2; } },
    maiden:   { r: 3, from: ['plate', 'keel'], g: '⚙', n: 'Iron Maiden', d: 'Scored ♦ give 5 more Ward, and all Ward a hand gives is also dealt as damage', card: (c, k) => { if (k.s === 'D') c.dia += 5; } },
    ballroom: { r: 3, from: ['court', 'crown'], g: '♕', n: 'Drowned Court', d: 'Scored J, Q and K give +6 chips. ×1.25 Mult for each one left in hand', card: (c, k) => { if (k.r > 10 && k.r < 14) c.chips += 6; }, on: c => { c.mult *= 1.25 ** c.held.filter(k => k.r > 10 && k.r < 14).length; } },
    loaded:   { r: 3, from: ['house', 'wheel'], g: '⚄', n: 'Loaded Table', d: 'Called chains need one less step and pay one more time over. ×1.75 Mult on 5 scored cards', on: c => { if (c.scoring.length >= 5) c.mult *= 1.75; } },
    midnight: { r: 3, from: ['bell', 'candle'], g: '☽', n: 'Midnight Service', d: 'Your first hand each turn is worth two steps of the chain and draws 1 more card' },
    second:   { r: 3, from: ['rosary', 'cork'], g: '❥', n: 'Second Heart', d: 'Every hand heals 2. Once on each deck, rise from death with half HP', on: c => { c.heal += 2; } },
  };
  const FUSED = Object.keys(CHARMS).filter(k => CHARMS[k].from);
  const RARITY = ['Common', 'Uncommon', 'Rare', 'Fused'];
  const PRICE = [45, 70, 105, 180];

  // Moves cycle in order and are shown a turn ahead.
  const FOES = {
    crab:     { n: 'Brine Crab',         hp: 1720,  trait: 'shell', moves: [{ n: 'Pinch', atk: 34 }, { n: 'Shell Up', ward: 260, atk: 18 }, { n: 'Crush', atk: 50 }] },
    gull:     { n: 'Ragged Gull',        hp: 940,   trait: 'flit', moves: [{ n: 'Peck', atk: 11, x: 2 }, { n: 'Snatch', atk: 13, snag: 1 }] },
    jelly:    { n: 'Lamp Jelly',         hp: 1135,   trait: 'sting', moves: [{ n: 'Numb', atk: 13, chill: 2 }, { n: 'Sting', atk: 28 }] },
    hand:     { n: 'Drowned Deckhand',   hp: 1910,  trait: 'brawl', moves: [{ n: 'Haul', atk: 32 }, { n: 'Shanty', rage: 4 }, { n: 'Flail', atk: 21, x: 2 }] },
    figure:   { n: 'The Figurehead',     hp: 4150,  rule: 'proud', moves: [{ n: 'Ram', atk: 50 }, { n: 'Creak', ward: 425, rage: 4 }, { n: 'Splinter', atk: 25, x: 2 }] },
    harbour:  { n: 'The Harbourmaster',  hp: 5340,  rule: 'officers', moves: [{ n: 'Toll', atk: 55 }, { n: 'Impound', atk: 32, snag: 1, junk: 1 }, { n: 'Chain', atk: 28, x: 2 }, { n: 'Closing Time', rage: 5, ward: 455 }], moves2: [{ n: 'Final Notice', atk: 72 }, { n: 'Chain', atk: 29, x: 2, chill: 1 }] },
    eel:      { n: 'Cable Eel',          hp: 4420,  trait: 'charge', moves: [{ n: 'Arc', atk: 32, x: 3 }, { n: 'Charge', rage: 5 }, { n: 'Lash', atk: 92 }] },
    angler:   { n: 'Parlour Angler',     hp: 5175,  trait: 'drain', moves: [{ n: 'Lure', atk: 58, mute: 1 }, { n: 'Bite', atk: 116 }] },
    mimic:    { n: 'Lost Luggage',       hp: 4855,  trait: 'swallow', moves: [{ n: 'Latch', ward: 645, atk: 40 }, { n: 'Swallow', atk: 127 }, { n: 'Spill', atk: 64, junk: 2 }] },
    bellman:  { n: 'Bellman',            hp: 3185,  trait: 'service', moves: [{ n: 'Ring', atk: 46, chill: 2 }, { n: 'Service', rage: 5 }, { n: 'Toll', atk: 76 }] },
    chandel:  { n: 'The Chandelier',     hp: 11875,  rule: 'small', moves: [{ n: 'Glare', atk: 70, mute: 1 }, { n: 'Shards', atk: 38, x: 3 }, { n: 'Swing', atk: 140 }] },
    widow:    { n: 'The Lantern Widow',  hp: 16540, rule: 'grief', moves: [{ n: 'Dim', atk: 82, mute: 1 }, { n: 'Keening', atk: 40, x: 3 }, { n: 'Veil', ward: 1230, rage: 7 }, { n: 'Embrace', atk: 150 }], moves2: [{ n: 'Lights Out', atk: 98, mute: 1, chill: 1 }, { n: 'Embrace', atk: 162 }] },
    dealer:   { n: 'Croupier',           hp: 10025,  trait: 'rake', moves: [{ n: 'Rake', atk: 116, mute: 1 }, { n: 'Bad Deal', atk: 104, junk: 2 }, { n: 'Collect', atk: 210 }] },
    diver:    { n: 'Hollow Diver',       hp: 12085,  trait: 'suit', moves: [{ n: 'Brace', ward: 1495, atk: 73 }, { n: 'Boot', atk: 217 }, { n: 'Drag Down', atk: 73, x: 3 }] },
    squid:    { n: 'Ink Croaker',        hp: 6615,  trait: 'ink', moves: [{ n: 'Ink', atk: 74, chill: 2 }, { n: 'Coil', atk: 42, x: 3 }] },
    shark:    { n: 'Loan Shark',         hp: 10610,  trait: 'stakes', moves: [{ n: 'Circle', rage: 10, ward: 560 }, { n: 'Interest', atk: 104, x: 2 }, { n: 'Foreclose', atk: 228 }] },
    pit:      { n: 'The Pit Boss',       hp: 28010, rule: 'count', moves: [{ n: 'Watch', atk: 135, snag: 1 }, { n: 'Break Fingers', atk: 86, x: 3 }, { n: 'Raise', rage: 10, ward: 1405 }, { n: 'Throw Out', atk: 272 }] },
    fathom:   { n: 'The House',          hp: 26685, rule: 'most', moves: [{ n: 'Shuffle', atk: 148, junk: 2 }, { n: 'Cut', atk: 93, x: 3 }, { n: 'Marked Deck', atk: 160, mute: 1 }, { n: 'House Rules', ward: 2430, rage: 12 }, { n: 'Call', atk: 296 }], moves2: [{ n: 'All In', atk: 324 }, { n: 'Undertow', atk: 104, x: 3, chill: 2 }, { n: 'Marked Deck', atk: 192, mute: 1 }] },
  };
  const RULES = {
    small: 'Hands with fewer than 4 scoring cards work at a quarter strength.',
    officers: 'Admits officers only. Hands that score no J, Q or K work at a quarter strength.',
    most: 'It has studied you. Your two most-played hand types work at a quarter strength.',
    proud: 'It scorns low cards. Your 7s, 8s and 9s give no chips.',
    grief: 'Hands that score no red card work at a quarter strength.',
    count: 'Each hand must score more cards than your last one this turn, or it works at a quarter strength.',
  };
  const TRAITS = {
    shell: 'Takes half damage until you break it.',
    flit: 'Takes a quarter damage from hands below chain ×2.',
    sting: 'Each hand that hits it costs you 3 HP.',
    brawl: 'Takes a quarter damage unless you score a 7, 8 or 9.',
    charge: 'Takes a quarter damage from hands that score a J, Q or K.',
    drain: 'Takes a quarter damage unless you score the highest card in your hand. Heals from the damage it does.',
    swallow: 'Takes a quarter damage from hands of 4 or more cards. Eats your highest card left each turn, up to 3, until it dies.',
    service: 'Takes a quarter damage from an odd number of scored cards. Heals other foes by 12% each turn.',
    rake: 'Takes a cut: your chain pays one step less.',
    suit: 'Takes a quarter damage unless you score the lowest card in your hand. Keeps its Ward until broken.',
    ink: 'Inks the suit of the first card you score. Takes a quarter damage from hands that score the inked suit.',
    stakes: 'Takes half damage until you make a chain you called this turn.',
  };
  // What breaks a foe, drawn each turn: a hand type, or a kind of card to score. Repeats make one more likely.
  const NEEDS = [['pair', 'two', 'two', 'trips', 'trips', 'straight', 'suit2', 'suit2', 'suit2', 'low', 'face'], ['two', 'trips', 'trips', 'straight', 'flush', 'suit3', 'suit3', 'suit3', 'low', 'face'], ['two', 'trips', 'straight', 'flush', 'full', 'suit3', 'suit3', 'suit3', 'low', 'face']];
  const MARK = { S: '♠', C: '♣', H: '♥', D: '♦' };
  const needName = n => HANDS[n]?.n || (n === 'low' ? '3 cards, all 7–9' : n === 'face' ? '3 of J, Q, K' : `${n[1]} or more ${MARK[n[0]]}`);

  const ACTS = [
    { n: 'The Promenade', intro: 'Deckchairs drift against the ceiling of the dark. The dance band is still playing somewhere forward, slightly slow.',
      fights: [['crab'], ['gull', 'gull'], ['hand'], ['jelly', 'gull'], ['jelly', 'jelly']], elites: [['figure'], ['hand', 'crab']], boss: ['harbour'] },
    { n: 'The Grand Saloon', intro: 'The water is warmer here, and someone has lit the lamps. Every portrait on the stair is of you, a little older each time.',
      fights: [['eel'], ['angler'], ['mimic'], ['bellman', 'bellman'], ['bellman', 'angler']], elites: [['chandel'], ['eel', 'mimic']], boss: ['widow'] },
    { n: 'The Fathom Room', intro: 'There is one table left. The dealer has no face, only a very good memory. You recognise the seat because it is still wet.',
      fights: [['dealer'], ['diver'], ['shark'], ['squid', 'squid'], ['squid', 'dealer']], elites: [['pit'], ['shark', 'squid']], boss: ['fathom'] },
  ];

  const RUNNERS = {
    gambler: { n: 'Jack Vane, the Gambler', d: 'He would not leave the table. A clean 32-card deck, sevens to aces.', hp: 75, charms: [], suits: 'SCHD', unlock: '' },
    stoker:  { n: 'Nell Pike, the Stoker', d: 'She heard the hull go and said nothing. Extra 7 and 8 of clubs in place of spades. Starts with Tar Lamp.', hp: 42, charms: ['tar'], suits: 'CHDC', high: 'S', unlock: 'Beat the Harbourmaster' },
    warden:  { n: 'Orrin Cade, the Warden', d: 'He locked the lower gates. Extra 7 and 8 of diamonds in place of clubs. Starts with Spiked Keel.', hp: 60, charms: ['keel'], suits: 'SHDD', high: 'C', unlock: 'Beat the Lantern Widow' },
  };

  const EVENTS = [
    { n: 'The Coat Check', t: 'A row of coats sways on its hooks. The attendant has gills and a ledger. "Leave something. You will feel lighter."', o: [
      { t: 'Leave a card', d: 'Remove a card', f: G => pick(G, { mode: 'remove' }) },
      { t: 'Search the coats', d: 'Gain 30 gold, lose 7 HP', f: G => { G.gold += 30; hurt(G, 7); return 'The pockets have teeth. The gold is real.'; } }] },
    { n: 'The Wheel Still Spins', t: 'A roulette wheel turns in the silt, unattended. The ball has not settled in ninety years.', o: [
      { t: 'Bet 25 gold', d: 'Even odds: win 75 or nothing', c: G => G.gold >= 25, f: G => { G.gold -= 25; if (rnd(G) < .5) { G.gold += 75; return 'Black. The wheel pays, reluctantly.'; } return 'Red. It was always going to be red.'; } },
      { t: 'Bet blood', d: 'Lose 12 HP, gain a random charm', c: G => G.charms.length < SLOTS && G.hp > 12, f: G => { hurt(G, 12); const k = rollCharms(G, 1)[0]; if (!k) return 'The wheel has nothing you lack.'; gainCharm(G, k); return `The ball drops into your palm. It is a ${CHARMS[k].n}.`; } },
      { t: 'Walk on', d: 'Nothing happens', f: () => 'Behind you, the ball finally lands.' }] },
    { n: 'The Pianist', t: 'He plays with his back to you. You know the tune. You were humming it when the hull went.', o: [
      { t: 'Play along', d: 'Lose 8 HP. Your most-played hand gains a level', c: G => G.hp > 8, f: G => { hurt(G, 8); const h = favourites(G)[0] || 'pair'; G.levels[h]++; return `Your fingers remember. ${HANDS[h].n} is now level ${G.levels[h]}.`; } },
      { t: 'Just listen', d: 'Heal 16 HP', f: G => { heal(G, 16); return 'For four minutes nothing hurts.'; } }] },
    { n: 'The Mirror Ballroom', t: 'Couples waltz in the glass. The room itself is empty. One reflection stops and holds out a card.', o: [
      { t: 'Take the card', d: 'Copy a card in your deck', f: G => pick(G, { mode: 'copy' }) },
      { t: 'Step through', d: 'Lose 10 max HP, gain a rare charm', c: G => G.charms.length < SLOTS && G.maxHp > 30, f: G => { G.maxHp -= 10; G.hp = Math.min(G.hp, G.maxHp); const k = rollCharms(G, 1, 2)[0]; if (!k) return 'Only your own face comes back.'; gainCharm(G, k); return `Less of you comes back. It is holding the ${CHARMS[k].n}.`; } }] },
    { n: 'The Card Sharp', t: 'She deals to four empty chairs and wins every hand. "I can teach you something. It will cost a finger or a card."', o: [
      { t: 'Learn the double', d: 'Lose 10 HP. A card gains Echo', c: G => G.hp > 10, f: G => { hurt(G, 10); return pick(G, { mode: 'etch', mark: 'echo' }); } },
      { t: 'Learn the glass', d: 'Two cards gain Glass', f: G => pick(G, { mode: 'etch', mark: 'glass', left: 2 }) }] },
    { n: 'The Galley', t: 'Every burner is lit. A cook with no face ladles something into a bowl and waits, in the patient way of cooks, for you to try it.', o: [
      { t: 'Eat', d: 'Gain 6 max HP. A random card gains Fevered', f: G => { G.maxHp += 6; G.hp += 6; any(G, G.deck).e = 'fever'; return 'It tastes of the last good dinner you had. You try not to work out why.'; } },
      { t: 'Take the knife', d: 'Two cards gain Keen', f: G => pick(G, { mode: 'etch', mark: 'keen', left: 2 }) }] },
    { n: 'The Stowaway', t: 'A girl of about nine is sitting inside a grand piano with her knees drawn up. She was never on the passenger list, so nothing down here has thought to look for her.', o: [
      { t: 'Give her your coat and some money', d: 'Lose 20 gold and 5 HP', c: G => G.gold >= 20 && G.hp > 5, f: G => { G.gold -= 20; hurt(G, 5); G.flags.girl = true; return '“I am Bea,” she says. “I know all the ways through the walls.”'; } },
      { t: 'Point her toward the crew', d: 'Gain 35 gold', f: G => { G.gold += 35; return 'The crew thank you for your honesty. You do not hear the piano again.'; } }] },
    { n: 'Through the Wall', when: G => G.flags.girl && G.act > 0, t: 'A panel slides open at knee height. Bea is wearing your coat with the sleeves rolled up. “I found the place where it keeps the good ones,” she whispers.', o: [
      { t: 'Reach in', d: 'Gain a rare charm', c: G => G.charms.length < SLOTS, f: G => { const k = rollCharms(G, 1, 2)[0]; if (!k) return 'You already have the best of them.'; gainCharm(G, k); return `It is the ${CHARMS[k].n}. She closes the panel before you can thank her.`; } },
      { t: 'Ask her the quiet way down', d: 'Heal 30 HP', f: G => { heal(G, 30); return 'You crawl for an hour behind the music. Nothing finds you.'; } }] },
    { n: 'The Photographer', t: '“Hold still.” A flash goes off under the black cloth. In the picture you are standing with a great many people. In the room you are alone.', o: [
      { t: 'Buy the print', d: 'Pay 30 gold. A card gains Gilded and another gains Echo', c: G => G.gold >= 30, f: G => { G.gold -= 30; const [a, b] = shuffle(G, [...G.deck]); a.e = 'gild'; b.e = 'echo'; return 'You look happy in it. That is how you know it is old.'; } },
      { t: 'Smash the plate', d: 'Remove a card', f: G => pick(G, { mode: 'remove' }) }] },
    { n: 'Table Four', t: 'Four skeletons, mid-hand. The pot is enormous. The one with your cufflinks has not looked at his last card.', o: [
      { t: 'Look at the card', d: 'Copy a card in your deck. Lose 6 HP', c: G => G.hp > 6, f: G => { hurt(G, 6); return pick(G, { mode: 'copy' }); } },
      { t: 'Rake in the pot', d: 'Gain 60 gold and add 2 plain cards', f: G => { G.gold += 60; for (let i = 0; i < 2; i++) addCard(G, rollCard(G, 0)); return 'They do not object. One of them slides you the deck.'; } }] },
    { n: "The Purser's Safe", t: 'The safe is open a crack. Inside: a stack of chips, a sleeping eel, and a navigation chart with your name on it.', o: [
      { t: 'Reach for the chips', d: 'Gain 40 gold. 1 in 2 chance to lose 12 HP', f: G => { G.gold += 40; if (rnd(G) < .5) { hurt(G, 12); return 'The eel was not asleep.'; } return 'The eel opens one eye and allows it.'; } },
      { t: 'Take the chart', d: 'A random hand gains a level', f: G => { const h = rollChart(G); G.levels[h]++; return `${HANDS[h].n} is now level ${G.levels[h]}.`; } }] },
  ];

  /* ---------- helpers ---------- */
  function rnd(G) { // mulberry32, state kept in G so a reload cannot reroll
    let t = G.rng = (G.rng + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ t >>> 15, 1 | t);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const int = (G, a, b) => a + Math.floor(rnd(G) * (b - a + 1));
  const any = (G, a) => a[Math.floor(rnd(G) * a.length)];
  const shuffle = (G, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(G, 0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const has = (G, k) => G.charms.some(c => c.k === k);
  const heal = (G, n) => { G.hp = Math.min(G.maxHp, G.hp + n); };
  const hurt = (G, n) => { G.hp = Math.max(1, G.hp - n); }; // events never kill
  const cardOf = (G, id) => G.deck.find(c => c.id === id) || G.fight.junk.find(c => c.id === id);
  const addCard = (G, c) => { G.deck.push({ ...c, id: G.nextId++ }); };
  const favourites = G => Object.keys(G.counts).sort((a, b) => G.counts[b] - G.counts[a]).slice(0, 2);
  const gainCharm = (G, k) => { G.charms.push({ k, n: 0 }); };

  function rollCard(G, markChance = .5) {
    return { r: any(G, RANKS), s: any(G, [...SUITS]), e: rnd(G) < markChance ? any(G, Object.keys(MARKS)) : null };
  }
  function rollChart(G) { return any(G, ['high', 'pair', 'pair', 'two', 'two', 'trips', 'trips', 'straight', 'straight', 'full', 'full', 'flush', 'flush', 'quads', 'sflush']); }
  function rollCharms(G, n, minRarity = 0) {
    const out = [], spent = new Set(G.charms.flatMap(c => CHARMS[c.k].from || []));
    while (out.length < n) {
      const x = rnd(G), y = rnd(G), want = Math.max(minRarity, x < .58 ? 0 : x < .88 ? 1 : 2);
      const free = Object.keys(CHARMS).filter(k => CHARMS[k].r < 3 && !has(G, k) && !out.includes(k) && !spent.has(k));
      if (!free.length) break;
      const partners = free.filter(k => CHARMS[k].r >= minRarity && FUSED.some(f => CHARMS[f].from.includes(k) && CHARMS[f].from.some(o => o !== k && has(G, o))));
      const pool = free.filter(k => CHARMS[k].r === want);
      out.push(any(G, y < .3 && partners.length ? partners : pool.length ? pool : free)); // leans toward finishing a fusion
    }
    return out;
  }
  const canFuse = G => ['fight', 'over', 'title'].includes(G.screen) ? [] : FUSED.filter(f => CHARMS[f].from.every(k => has(G, k)));
  function fuse(G, f) {
    if (!canFuse(G).includes(f)) return false;
    const at = Math.min(...CHARMS[f].from.map(k => G.charms.findIndex(c => c.k === k)));
    G.charms[at] = { k: f, n: 0 }; G.charms = G.charms.filter(c => !CHARMS[f].from.includes(c.k));
    return true;
  }
  function shift(G, i, by) { const j = i + by; if (!G.charms[i] || !G.charms[j] || G.screen === 'over') return false; [G.charms[i], G.charms[j]] = [G.charms[j], G.charms[i]]; return true; }

  /* ---------- run and map ---------- */
  function newRun(runner = 'gambler', depth = 0, seed = Date.now() | 0, past = {}) {
    const R = RUNNERS[runner];
    const G = { v: 3, past, truths: [], flags: {}, rng: seed, runner, depth, act: 0, hp: R.hp, maxHp: R.hp, gold: 40, deck: [], charms: [], nextId: 1, removals: 0,
      levels: Object.fromEntries(Object.keys(HANDS).map(k => [k, 1])), counts: {}, stats: { best: 0, bestHand: '', kills: 0, floors: 0 }, screen: 'scene', scene: { id: 'wake', said: false } };
    [...R.suits].forEach((s, i) => RANKS.forEach(r => addCard(G, { r, s: i === 3 && r > 8 && R.high || s, e: null }))); // high: the last suit from 9 up, because a deck of only three suits breaks foes too easily
    R.charms.forEach(k => gainCharm(G, k));
    G.boons = rollCharms(G, 3);
    makeMap(G);
    return G;
  }
  function takeBoon(G, k) { if (G.screen !== 'boon' || !G.boons.includes(k)) return; gainCharm(G, k); G.screen = 'map'; }

  function makeMap(G) {
    const rows = Array.from({ length: LAST_ROW + 1 }, () => [null, null, null, null]);
    for (let p = 0; p < 4; p++) {
      let c = p < 2 ? p * 2 + int(G, 0, 1) : int(G, 0, 3);
      for (let r = 0; r <= LAST_ROW; r++) {
        const node = rows[r][c] ??= { t: null, next: [] };
        if (r === LAST_ROW) { node.next = [0]; break; }
        let to = Math.max(0, Math.min(3, c + int(G, -1, 1)));
        if (to !== c && rows[r][to]?.next.includes(c)) to = c; // no crossed paths
        if (!node.next.includes(to)) node.next.push(to);
        c = to;
      }
    }
    rows.forEach((row, r) => row.forEach(n => {
      if (!n) return;
      const x = rnd(G);
      n.t = r === 0 ? 'fight' : r === LAST_ROW ? 'rest' : r === 3 && x < .35 ? 'treasure'
        : x < .42 ? 'fight' : x < .64 ? 'event' : x < .8 ? (r > 1 ? 'elite' : 'fight') : x < .93 ? 'shop' : 'rest';
    }));
    const mid = rows.slice(2, LAST_ROW).flat().filter(Boolean);
    if (!mid.some(n => n.t === 'shop')) any(G, mid).t = 'shop';
    rows.push([{ t: 'boss', next: [] }, null, null, null]);
    G.map = rows; G.pos = null; G.path = [];
  }
  function available(G) {
    if (!G.pos) return G.map[0].flatMap((n, c) => n ? [{ r: 0, c }] : []);
    return G.map[G.pos.r][G.pos.c].next.map(c => ({ r: G.pos.r + 1, c }));
  }
  function enter(G, r, c) {
    if (G.screen !== 'map' || !available(G).some(a => a.r === r && a.c === c)) return;
    G.pos = { r, c }; G.path.push(c); G.stats.floors++;
    const t = G.map[r][c].t, A = ACTS[G.act];
    if (t === 'fight') {
      const pool = r < 2 ? A.fights.slice(0, 3) : A.fights;
      startFight(G, any(G, pool.filter(f => f.join() !== G.lastFight)), t);
      G.lastFight = G.fight.enemies.map(e => e.k).join();
    }
    else if (t === 'elite') startFight(G, any(G, A.elites), t);
    else if (t === 'boss') startFight(G, A.boss, t);
    else if (t === 'treasure') { G.reward = { gold: int(G, 15, 25), items: [], charms: rollCharms(G, 2) }; G.gold += G.reward.gold; G.screen = 'reward'; }
    else if (t === 'shop') openShop(G);
    else if (t === 'rest') { G.rest = { mark: any(G, Object.keys(MARKS)) }; G.screen = 'rest'; }
    else {
      G.seen ??= [];
      const open = EVENTS.map((_, i) => i).filter(i => !EVENTS[i].when || EVENTS[i].when(G));
      let left = open.filter(i => !G.seen.includes(i));
      if (!left.length) { G.seen = []; left = open; }
      G.event = { i: any(G, left), result: null }; G.seen.push(G.event.i); G.screen = 'event';
    }
  }

  /* ---------- poker ---------- */
  function evaluate(cards, need = 5, run3 = need) {
    const cs = cards.filter(c => c.r);
    if (!cs.length) return { type: 'high', scoring: [] };
    const by = {};
    cs.forEach(c => (by[c.r] ??= []).push(c));
    const g = Object.values(by).sort((a, b) => b.length - a.length || b[0].r - a[0].r);
    const n0 = g[0].length, n1 = g[1]?.length || 0;
    let flush = null, straight = null;
    for (const s of SUITS) { const f = cs.filter(c => c.s === s || c.e === 'veil'); if (f.length >= need && f.length > (flush?.length || 0)) flush = f; }
    const one = r => by[r === 6 ? 14 : r]?.[0]; // the ace also sits below the seven
    for (let lo = 6, run = []; lo <= 15; lo++) { if (one(lo)) run.push(one(lo)); else { if (run.length >= run3) straight = run; run = []; } }
    const res = (type, sc) => ({ type, scoring: cards.filter(c => sc.includes(c)) });
    if (n0 >= 5) return res('five', g[0]);
    if (flush && straight) return res('sflush', [...flush, ...straight]);
    if (n0 === 4) return res('quads', g[0]);
    if (flush) return res('flush', flush);
    if (n0 === 3 && n1 >= 2) return res('full', [...g[0], ...g[1]]);
    if (straight) return res('straight', straight);
    if (n0 === 3) return res('trips', g[0]);
    if (n0 === 2 && n1 === 2) return res('two', [...g[0], ...g[1]]);
    if (n0 === 2) return res('pair', g[0]);
    return res('high', g[0]);
  }

  // What a hand at this step of the chain pays, given the call and the foes.
  const madeAt = (G, chain) => !!G.fight.call && chain >= G.fight.call - (has(G, 'wheel') || has(G, 'loaded') ? 1 : 0);
  function paysAt(G, chain) {
    const B = G.fight, made = madeAt(G, chain);
    const step = alive(G).some(e => FOES[e.k].trait === 'rake') ? Math.max(1, chain - 1) : chain;
    return !B.call ? step : made ? step * (CALLS[B.call] + has(G, 'loaded')) : 1;
  }
  function chainFor(G, type) {
    const B = G.fight, raised = type !== 'high' && ORDER.indexOf(type) > B.peak;
    if (!raised) return { raised, chain: 1, pays: 1 };
    const chain = B.chain + (!B.chain && has(G, 'midnight') ? 2 : 1);
    return { raised, chain, pays: paysAt(G, chain) };
  }
  const handOf = (G, cards) => evaluate(cards, has(G, 'finger') || has(G, 'spiral') ? 4 : 5, has(G, 'spiral') ? 3 : undefined);

  // Deterministic, so the UI preview is always exactly what the hand will do.
  function score(G, cards) {
    const B = G.fight, { type, scoring } = handOf(G, cards), h = HANDS[type], lv = G.levels[type] - 1, rules = alive(G).map(e => FOES[e.k].rule);
    const c = { type, scoring, played: cards, held: B.hand.map(id => cardOf(G, id)).filter(k => !cards.includes(k)), ...chainFor(G, type),
      chips: h.c + lv * h.lc, mult: h.m + lv * h.lm, x: 1, dia: 0, burn: 0, heal: 0, gold: 0, halved: false, steps: [] };
    const step = who => c.steps.push({ ...who, chips: c.chips, mult: c.mult * c.x });
    step({});
    scoring.forEach((k, i) => {
      if (k.s === B.mute) return step({ id: k.id, muted: true });
      const times = 1 + (k.e === 'echo') + (i === 0 && has(G, 'mirror') ? 2 : 0) + (k.r <= 9 && has(G, 'company')) + ((type === 'pair' || type === 'two') && has(G, 'mirrors'));
      for (let t = 0; t < times; t++) {
        c.chips += (k.r < 10 && rules.includes('proud') ? 0 : pips(k)) + (k.s === 'S' ? 4 : 0) + (k.e === 'keen' ? 8 : 0);
        if (k.s === 'C') c.burn += 3;
        if (k.s === 'H') c.heal += 1;
        if (k.s === 'D') c.dia += 3;
        if (k.e === 'fever') c.mult += 1;
        if (k.e === 'glass') c.mult *= 1.5;
        if (k.e === 'gild') c.gold += 3;
        G.charms.forEach(m => CHARMS[m.k].card?.(c, k));
        step({ id: k.id });
      }
    });
    if (scoring.length) G.charms.forEach(m => {
      const was = c.chips + ',' + c.mult;
      CHARMS[m.k].on?.(c, G);
      if (c.chips + ',' + c.mult !== was) step({ charm: m.k });
    });
    if ((rules.includes('small') && scoring.length < 4) || (rules.includes('officers') && !scoring.some(k => k.r > 10 && k.r < 14)) || (rules.includes('most') && B.marked?.includes(type))
      || (rules.includes('grief') && scoring.every(isBlack)) || (rules.includes('count') && B.lastCount >= scoring.length)) {
      c.x *= .25; c.halved = true; step({ rule: true });
    }
    if (c.pays > 1) { c.x *= c.pays; step({ chain: true }); }
    const power = c.chips * c.mult * c.x;
    c.burn = Math.round(c.burn * c.mult * c.x * .25);
    c.def = Math.round(power * h.w + c.dia * c.mult * c.x * .5);
    c.atk = Math.round(power * h.d);
    if (h.surge) {
      c.suit = SUITS.split('').sort((a, b) => scoring.filter(k => k.s === b && k.e !== 'veil').length - scoring.filter(k => k.s === a && k.e !== 'veil').length)[0];
      if (c.suit === 'S') c.pierce = true;
      if (c.suit === 'C') c.burn += Math.round(c.atk * .25);
      if (c.suit === 'H') c.heal += 10;
      if (c.suit === 'D') c.def += Math.round(c.atk * .5);
    }
    if (type === 'pair' && (has(G, 'twins') || has(G, 'mirrors'))) c.atk += c.def;
    c.atk += has(G, 'maiden') ? c.def : has(G, 'keel') ? Math.round(c.def / 3) : 0;
    return c;
  }

  // The best few ways to make each hand from the cards you can use, best against the current target first. Blind ignores the foes.
  function options(G, each = 1, blind = false) {
    const B = G.fight, free = B.hand.filter(id => !B.locked.includes(id)).map(id => cardOf(G, id)).filter(c => c.r), by = {};
    for (let m = 1; m < 1 << free.length; m++) {
      let n = m, bits = 0; while (n) { n &= n - 1; bits++; }
      if (bits > 5) continue;
      const cards = free.filter((_, i) => m >> i & 1), t = handOf(G, cards);
      if (t.scoring.length !== bits || (t.type === 'high' && B.jabbed)) continue;
      (by[t.type] ??= []).push({ cards, rough: cards.reduce((a, c) => a + pips(c) + (c.e ? 9 : 0) + (c.s === 'S' ? 3 : 0), 0) });
    }
    const foe = !blind && (B.enemies[B.target]?.hp > 0 ? B.enemies[B.target] : alive(G)[0]), shrug = foe && SHRUGS[FOES[foe.k].trait], hand = B.hand.map(id => cardOf(G, id));
    const fit = (type, cards) => { const c = { type, scoring: cards, held: hand.filter(k => !cards.includes(k)), chain: 9 }; return breaks(foe, c) ? 500 : (shrug && shrug(G, c)) || cards.some(k => k.s === foe.wary) ? 0 : 200; };
    const worth = s => { if (!foe) return s.atk + s.def + s.burn; const f = forecast(G, s); return f.hits.reduce((n, h) => n + h.dmg + h.blocked, 0) + s.def + f.burn + (f.broke.length ? foe.maxHp / 4 : 0); };
    return ORDER.filter(t => by[t]).flatMap(type => {
      let list = by[type];
      if (list.length > 12) { if (foe) for (const o of list) o.rough += fit(type, o.cards); list = list.sort((a, b) => b.rough - a.rough).slice(0, 12); }
      return list.map(({ cards }) => { const s = score(G, cards); return { type, ids: cards.map(c => c.id), s, w: worth(s) }; }).sort((a, b) => b.w - a.w).slice(0, each);
    });
  }

  /* ---------- fights ---------- */
  const maxDiscards = G => 2 + has(G, 'lung');
  const handSize = G => 8 + has(G, 'pocket');
  const alive = G => G.fight.enemies.filter(e => e.hp > 0);
  function intent(e) { const F = FOES[e.k], list = F.moves2 && e.hp <= e.maxHp / 2 ? F.moves2 : F.moves; return list[e.m % list.length]; }
  const hitOf = (G, e, m = intent(e)) => m.atk && !e.broken ? Math.round((Math.round(m.atk * (1 + .07 * G.depth)) + e.rage) * (e.weak ? .5 : 1)) : 0;
  const incoming = G => alive(G).reduce((n, e) => n + hitOf(G, e) * (intent(e).x || 1), 0);
  // HP you would lose if the turn ended now with this much Ward.
  function threat(G, ward = G.fight.ward) {
    let lost = 0;
    for (const e of alive(G)) if (e.burn < e.hp) for (let n = 0, hit = hitOf(G, e); hit && n < (intent(e).x || 1); n++) { const b = Math.min(ward, hit); ward -= b; lost += hit - b; }
    return lost;
  }
  // Elites and bosses brace for a turn after being broken.
  function newNeeds(G) { for (const e of alive(G)) { e.need = e.broken && G.fight.type !== 'fight' ? null : drawNeed(G); e.wary = any(G, [...new Set(G.deck.map(c => c.s))].filter(s => s !== e.need?.[0])); e.broken = e.weak = false; } }
  const meets = (n, { type, scoring }) => HANDS[n] ? n === type || (type === 'sflush' && (n === 'straight' || n === 'flush'))
    : n === 'low' ? scoring.length > 2 && scoring.every(k => k.r < 10) : n === 'face' ? scoring.filter(k => k.r > 10 && k.r < 14).length > 2 : scoring.filter(k => k.s === n[0]).length >= +n[1];
  const breaks = (e, c) => !!e.need && !e.broken && (c.type === 'quads' || c.type === 'five' || meets(e.need, c));
  const drawNeed = G => { const n = any(G, NEEDS[G.act]); return n.startsWith('suit') ? any(G, [...new Set(G.deck.map(c => c.s))]) + n[4] : n; };

  function startFight(G, kinds, type) {
    const B = G.fight = { type, turn: 1, hand: [], disc: [], junk: [], draw: shuffle(G, G.deck.map(c => c.id)), ward: 0, discards: maxDiscards(G), chain: 0, peak: -1, call: null, acted: false, jabbed: false, breaks: 0,
      locked: [], mute: null, discarded: 0, marked: favourites(G), target: 0 };
    B.enemies = kinds.map(k => { const hp = Math.round(FOES[k].hp * (1 + .09 * G.depth) * (k === 'fathom' ? 1 - .08 * G.truths.length + (G.flags.debt ? .1 : 0) : 1)); return { k, hp, maxHp: hp, ward: 0, rage: k === 'fathom' && G.flags.comfort ? 12 : 0, burn: 0, ate: [], need: null, wary: null, broken: false, weak: false, m: type === 'boss' ? 0 : int(G, 0, 2) }; });
    newNeeds(G);
    drawCards(G, handSize(G));
    G.screen = 'fight';
  }
  function drawCards(G, n) {
    const B = G.fight;
    while (n-- > 0 && B.hand.length < MAX_HAND) {
      if (!B.draw.length) { if (!B.disc.length) break; B.draw = shuffle(G, B.disc); B.disc = []; }
      B.hand.push(B.draw.pop());
    }
  }
  function usable(G, ids) {
    const B = G.fight;
    return G.screen === 'fight' && ids.length > 0 && ids.length <= 5 && new Set(ids).size === ids.length && ids.every(id => B.hand.includes(id) && !B.locked.includes(id));
  }
  function slay(G, e) { e.hp = 0; G.stats.kills++; G.fight.disc.push(...e.ate); e.ate = []; }

  // Traits that shrug off a hand unless the foe is broken.
  const SHRUGS = {
    flit: (G, c) => c.chain < 2,
    drain: (G, c) => { const top = Math.max(...c.scoring.map(k => k.r)); return c.held.some(k => k.r > top && !G.fight.locked.includes(k.id)); },
    suit: (G, c) => { const low = Math.min(...c.scoring.map(k => k.r)); return c.held.some(k => k.r && k.r < low && !G.fight.locked.includes(k.id)); }, // junk has no rank
    brawl: (G, c) => !c.scoring.some(k => k.r < 10),
    charge: (G, c) => c.scoring.some(k => k.r > 10 && k.r < 14),
    swallow: (G, c) => c.scoring.length > 3,
    service: (G, c) => c.scoring.length % 2 === 1,
    ink: (G, c) => c.scoring.some(k => k.s === G.fight.lastSuit),
  };
  // Everything a scored hand will do to the foes. The preview and the real hand both use this. Overkill spills onto the next foe.
  function forecast(G, c) {
    const B = G.fight, hits = [], t = B.enemies[B.target]?.hp > 0 ? B.target : B.enemies.findIndex(e => e.hp > 0), all = HANDS[c.type].all;
    const line = [t, ...B.enemies.keys()].filter((i, n, a) => a.indexOf(i) === n && B.enemies[i]?.hp > 0), broke = (all ? line : [t]).filter(i => breaks(B.enemies[i], c));
    // Damage factor against foe i. A resisted suit and the foe's own rule do not stack.
    const power = i => {
      const e = B.enemies[i], T = FOES[e.k].trait;
      return e.broken || broke.includes(i) ? 2 : c.scoring.some(k => k.s === e.wary) || SHRUGS[T]?.(G, c) ? .25 : T === 'shell' || (T === 'stakes' && !madeAt(G, Math.max(c.chain, B.chain))) ? .5 : 1;
    };
    let left = c.atk;
    for (const i of line) {
      if (left < 1) break;
      const e = B.enemies[i], T = FOES[e.k].trait, down = e.broken || broke.includes(i), k = power(i);
      const hit = Math.floor((all ? c.atk : left) * k), blocked = c.pierce || (T === 'suit' && down) ? 0 : Math.min(e.ward, hit), dmg = Math.min(e.hp, hit - blocked);
      if (!all) left -= (blocked + dmg) / k;
      hits.push({ i, dmg, blocked, k, half: k < 1, dead: dmg >= e.hp });
    }
    return { target: t, hits, broke, burn: Math.round(c.burn * Math.min(1, power(t))) };
  }

  function call(G, n) {
    const B = G.fight;
    if (G.screen !== 'fight' || B.acted || !(CALLS[n] || n === null)) return false;
    B.call = n; return true;
  }
  function play(G, ids) {
    const B = G.fight;
    if (!usable(G, ids)) return null;
    const cards = ids.map(id => cardOf(G, id)), c = score(G, cards), shattered = [];
    if (!c.scoring.length || (c.type === 'high' && B.jabbed)) return null;
    const { target, hits, broke, burn } = forecast(G, c), first = B.enemies[target], opening = !B.chain;
    B.target = target; B.acted = true;
    G.counts[c.type] = (G.counts[c.type] || 0) + 1;
    if (c.type === 'high') B.jabbed = true;
    if (c.raised) { B.chain = c.chain; B.peak = ORDER.indexOf(c.type); }
    B.lastCount = c.scoring.length; B.lastSuit = c.scoring[0].s;
    B.ward += c.def; heal(G, c.heal); G.gold += c.gold;
    if (c.atk > G.stats.best) { G.stats.best = c.atk; G.stats.bestHand = c.type; }
    G.stats.chain = Math.max(G.stats.chain || 0, B.chain);
    for (const i of broke) { const e = B.enemies[i]; e.broken = true; B.breaks++; if (FOES[e.k].trait === 'suit') e.ward = 0; if (has(G, 'pawn')) G.gold += 7; }
    first.burn += burn;
    if (c.type === 'trips') first.weak = true;
    let stung = 0;
    for (const h of hits) {
      const e = B.enemies[h.i];
      e.ward -= h.blocked; e.hp -= h.dmg;
      if (FOES[e.k].trait === 'sting') { const was = G.hp; hurt(G, 3); stung += was - G.hp; }
      if (e.hp <= 0) slay(G, e);
    }
    B.hand = B.hand.filter(id => !ids.includes(id));
    const won = !alive(G).length, held = B.hand.length;
    if (!won && c.raised) drawCards(G, DRAW + (opening && (has(G, 'bell') || has(G, 'midnight')) ? 1 : 0)); // before the played cards go back, so they cannot be drawn again at once
    const drawn = B.hand.length - held;
    for (const k of cards) {
      if (k.e === 'glass' && c.scoring.includes(k) && k.s !== B.mute && G.deck.length > MIN_DECK && rnd(G) < .2) { G.deck = G.deck.filter(d => d !== k); shattered.push(k.id); }
      else B.disc.push(k.id);
    }
    if (won) win(G);
    else if (!(first.hp > 0)) B.target = B.enemies.findIndex(e => e.hp > 0);
    return { score: c, hits, broke, shattered, won, stung, drawn };
  }
  function discard(G, ids) {
    const B = G.fight;
    if (!usable(G, ids) || B.discards < 1) return false;
    B.discards--; B.discarded += ids.length; B.acted = true;
    B.hand = B.hand.filter(id => !ids.includes(id));
    drawCards(G, ids.length); B.disc.push(...ids);
    return true;
  }

  function endTurn(G) {
    if (G.screen !== 'fight') return null;
    const B = G.fight, log = [];
    let snag = 0, lock = 0;
    B.mute = null; B.locked = [];
    for (const e of B.enemies) {
      if (e.hp <= 0) continue;
      const i = B.enemies.indexOf(e);
      if (e.burn) {
        const dmg = Math.min(e.hp, e.burn);
        e.hp -= dmg; if (!has(G, 'idol') && !has(G, 'boiler')) e.burn = Math.floor(e.burn / 2);
        log.push({ i, burn: dmg, dead: e.hp <= 0 });
        if (e.hp <= 0) { slay(G, e); continue; }
      }
      const m = intent(e), hit = hitOf(G, e, m), act = { i, name: m.n, hits: [] }, trait = FOES[e.k].trait;
      e.ward = (trait === 'suit' ? e.ward : 0) + (m.ward || 0);
      if (e.broken) { e.ward = 0; e.m++; log.push({ i, name: 'Broken', broken: true, hits: [] }); continue; }
      for (let n = 0; hit && n < (m.x || 1) && G.hp > 0; n++) {
        const blocked = Math.min(B.ward, hit);
        B.ward -= blocked; G.hp -= hit - blocked;
        act.hits.push({ dmg: hit - blocked, blocked });
        if (trait === 'drain') { const back = Math.min(e.maxHp - e.hp, hit - blocked); e.hp += back; act.healed = (act.healed || 0) + back; }
      }
      if (trait === 'service') for (const o of B.enemies) if (o !== e && o.hp > 0) { const back = Math.min(o.maxHp - o.hp, Math.round(o.maxHp * .12)); o.hp += back; (act.served ??= []).push({ i: B.enemies.indexOf(o), back }); }
      if (trait === 'swallow' && e.ate.length < 3 && B.hand.length) { const id = [...B.hand].sort((a, b) => cardOf(G, b).r - cardOf(G, a).r)[0]; B.hand = B.hand.filter(h => h !== id); e.ate.push(id); act.ate = id; }
      if (m.rage) e.rage += m.rage;
      if (m.mute) B.mute = any(G, [...new Set(G.deck.map(c => c.s))]);
      if (m.chill) lock += m.chill;
      if (m.snag) snag += m.snag;
      for (let n = 0; n < (m.junk || 0); n++) { const id = G.nextId++; B.junk.push({ id, r: 0, s: 'X', e: null }); B.disc.push(id); }
      e.m++;
      log.push(act);
      if (G.hp <= 0) {
        const again = has(G, 'second') && !G.flags['rose' + G.act];
        if (!again && !has(G, 'cork')) { G.hp = 0; G.killer = e.k; finish(G, false); return log; }
        if (again) G.flags['rose' + G.act] = true; else G.charms.splice(G.charms.findIndex(c => c.k === 'cork'), 1);
        G.hp = Math.ceil(G.maxHp / 2); act.cork = true;
      }
    }
    if (!alive(G).length) { win(G); return log; }
    B.turn++;
    if (B.turn > 8) { alive(G).forEach(e => { e.rage += [4, 10, 24][G.act]; }); log.push({ tide: true }); }
    B.discards = Math.max(0, maxDiscards(G) - snag); B.ward = has(G, 'coat') ? Math.floor(B.ward / 2) : 0;
    B.lastCount = 0; B.chain = 0; B.peak = -1; B.call = null; B.acted = B.jabbed = false;
    newNeeds(G);
    B.marked = favourites(G);
    if (!(B.enemies[B.target]?.hp > 0)) B.target = B.enemies.findIndex(e => e.hp > 0);
    drawCards(G, handSize(G) - B.hand.length);
    B.locked = shuffle(G, [...B.hand]).slice(0, lock);
    return log;
  }

  function win(G) {
    const t = G.fight.type;
    if (t === 'boss' && G.act === ACTS.length - 1) return openScene(G, 'table');
    const gold = t === 'boss' ? 70 : t === 'elite' ? int(G, 32, 42) : int(G, 16, 24);
    G.gold += gold;
    if (t === 'boss') heal(G, Math.round(G.maxHp * .5));
    G.reward = { gold, items: [{ card: rollCard(G) }, { card: rollCard(G) }, { chart: rollChart(G) }], charms: t === 'boss' ? rollCharms(G, 3, 1) : t === 'elite' ? rollCharms(G, 2) : G.pos?.r === 0 ? rollCharms(G, 2) : [], boss: t === 'boss' };
    G.screen = 'reward';
  }
  function finish(G, ending) { G.won = !!ending; G.ending = ending || null; G.screen = 'over'; }

  /* ---------- between fights ---------- */
  function takeReward(G, kind, i) {
    const R = G.reward;
    if (G.screen !== 'reward' || !R[kind]?.[i]) return false;
    if (kind === 'charms') { if (G.charms.length >= SLOTS) return false; gainCharm(G, R.charms[i]); R.charms = []; }
    else { const it = R.items[i]; it.card ? addCard(G, it.card) : G.levels[it.chart]++; R.items = []; }
    return true;
  }
  /* ---------- story ---------- */
  const MIDWAY = ['passenger', 'wireless', 'offer'], AFTER = ['ledger', 'lamp'];
  const remember = (G, k) => { if (!G.truths.includes(k)) G.truths.push(k); };
  const rareOr = (G, gold) => { const k = G.charms.length < SLOTS && rollCharms(G, 1, 2)[0]; if (k) gainCharm(G, k); else G.gold += gold; };
  const level = (G, n, by) => Object.keys(G.levels).sort((a, b) => (G.counts[b] || 0) - (G.counts[a] || 0)).slice(0, n).forEach(k => { G.levels[k] += by; });
  // What each choice does, in the order story.js lists them.
  const DEEDS = {
    wake: [() => {}],
    passenger: [G => { remember(G, 'name'); G.maxHp -= 8; G.hp = Math.min(G.hp, G.maxHp); }, G => { G.gold += 45; }],
    ledger: [G => { G.flags.debt = true; rareOr(G, 60); }, G => { G.scene.then = { mode: 'remove', left: 2 }; }],
    wireless: [G => { remember(G, 'message'); hurt(G, 15); }, G => level(G, 2, 1)],
    lamp: [G => { remember(G, 'lamp'); if (G.gold >= 40) G.gold -= 40; else hurt(G, 10); }, G => rareOr(G, 60)],
    offer: [G => { G.flags.comfort = true; G.hp = G.maxHp; }, G => level(G, 1, 2)],
    table: [G => finish(G, 'walk'), G => finish(G, 'sit'), G => finish(G, 'fold')],
  };
  function openScene(G, id) { G.scene = { id, said: false }; G.screen = 'scene'; }
  const canDo = (G, i) => !(G.scene.id === 'table' && i === 2 && G.truths.length < 3);
  function decide(G, i) {
    if (G.screen !== 'scene' || G.scene.said !== false || !DEEDS[G.scene.id][i] || !canDo(G, i)) return false;
    G.scene.said = i; DEEDS[G.scene.id][i](G);
    if (G.screen === 'scene' && !STORY.SCENES[G.scene.id].choices[i].say) moveOn(G);
    return true;
  }
  function moveOn(G) {
    if (G.screen !== 'scene' || G.scene.said === false) return false;
    const { id, then } = G.scene;
    if (id === 'wake') { G.screen = 'boon'; return true; }
    if (AFTER.includes(id)) { G.act++; makeMap(G); }
    G.screen = 'map';
    if (then) pick(G, then);
    return true;
  }
  function toMap(G) {
    if (G.pos?.r === 2 && !G.flags['met' + G.act]) { G.flags['met' + G.act] = true; return openScene(G, MIDWAY[G.act]); }
    G.screen = 'map';
  }
  function leave(G) {
    if (!['reward', 'shop', 'rest', 'event'].includes(G.screen)) return;
    const next = G.screen === 'reward' && G.reward.boss;
    if (next) openScene(G, AFTER[G.act]); else toMap(G);
  }
  function openShop(G) {
    const off = () => 1 + (rnd(G) - .5) * .2;
    G.shop = {
      charms: rollCharms(G, 3).map(k => ({ k, price: Math.round(PRICE[CHARMS[k].r] * off()) })),
      cards: [0, 1, 2].map(() => ({ card: rollCard(G, .85), price: Math.round(24 * off()) })),
      charts: [0, 1].map(() => ({ chart: rollChart(G), price: Math.round(36 * off()) })),
      healed: false,
    };
    G.screen = 'shop';
  }
  const removeCost = G => 30 + 15 * G.removals;
  function buy(G, kind, i) {
    const it = G.screen === 'shop' && G.shop[kind]?.[i];
    if (!it || it.sold || G.gold < it.price || (kind === 'charms' && G.charms.length >= SLOTS)) return false;
    G.gold -= it.price; it.sold = true;
    if (kind === 'charms') gainCharm(G, it.k); else if (kind === 'cards') addCard(G, it.card); else G.levels[it.chart]++;
    return true;
  }
  function buyHeal(G) { if (G.screen !== 'shop' || G.shop.healed || G.gold < 30) return false; G.gold -= 30; G.shop.healed = true; heal(G, Math.round(G.maxHp * .3)); return true; }
  function buyRemove(G) { if (G.screen !== 'shop' || G.gold < removeCost(G) || G.deck.length <= MIN_DECK) return false; pick(G, { mode: 'remove', cost: removeCost(G), back: 'shop', done: 'shop' }); return true; }
  const sellPrice = c => Math.floor(PRICE[CHARMS[c.k].r] / 2);
  function sell(G, i) { const c = G.charms[i]; if (!c || G.screen === 'over') return false; G.gold += sellPrice(c); G.charms.splice(i, 1); return true; }
  function rest(G, what) {
    if (G.screen !== 'rest') return;
    if (what === 'sleep') { heal(G, Math.round(G.maxHp * .35)); leave(G); }
    else pick(G, what === 'etch' ? { mode: 'etch', mark: G.rest.mark, back: 'rest' } : { mode: 'remove', back: 'rest' });
  }
  function choose(G, i) {
    const o = G.screen === 'event' && !G.event.result && EVENTS[G.event.i].o[i];
    if (!o || (o.c && !o.c(G))) return false;
    G.event.result = o.f(G) || null;
    return true;
  }
  function pick(G, p) { G.pick = { left: 1, back: 'map', done: 'map', cost: 0, ...p }; G.screen = 'pick'; }
  function pickCard(G, id) {
    const P = G.pick, c = G.deck.find(c => c.id === id);
    if (G.screen !== 'pick' || !c) return false;
    if (P.mode === 'remove') { if (G.deck.length <= MIN_DECK) return false; G.deck = G.deck.filter(d => d !== c); }
    if (P.mode === 'etch') c.e = P.mark;
    if (P.mode === 'copy') addCard(G, c);
    if (P.cost) { G.gold -= P.cost; G.removals++; }
    if (--P.left < 1) P.done === 'map' ? toMap(G) : G.screen = P.done;
    else P.back = P.done; // cannot undo half a pick
    return true;
  }
  function pickCancel(G) { if (G.screen === 'pick') G.pick.back === 'map' ? toMap(G) : G.screen = G.pick.back; }

  return { TRAITS, STORY, forecast, decide, moveOn, canDo, HANDS, MARKS, CHARMS, RARITY, FOES, RULES, ACTS, RUNNERS, EVENTS, SLOTS, MIN_DECK, SUITS, ORDER, CALLS, DRAW, FUSED, NEEDS, needName, canFuse, fuse, shift, call, paysAt, options, threat, breaks, isBlack, pips, has, cardOf, evaluate, score, newRun, takeBoon, available, enter, startFight,
    play, discard, endTurn, intent, hitOf, incoming, alive, takeReward, leave, buy, buyHeal, buyRemove, removeCost, sell, sellPrice, rest, choose, pickCard, pickCancel };
})();
if (typeof module !== 'undefined') module.exports = Engine;
