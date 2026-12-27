// Rules and content. No DOM. The run state G is plain JSON, so saving is JSON.stringify(G).
const Engine = (() => {
  const STORY = typeof module !== 'undefined' ? require('./story.js') : Story;
  const SUITS = 'SCHD';
  const RANKS = [7, 8, 9, 10, 11, 12, 13, 14];
  const SLOTS = 5, MIN_DECK = 10, LAST_ROW = 6;
  const isBlack = c => c.s === 'S' || c.s === 'C';
  const pips = c => c.r === 14 ? 11 : Math.min(c.r, 10);

  // c/m: base chips and mult. lc/lm: gained per level.
  const HANDS = {
    high:     { n: 'High Card',       c: 3,  m: 1, lc: 5,  lm: 1 },
    pair:     { n: 'Pair',            c: 6,  m: 2, lc: 5,  lm: 1 },
    two:      { n: 'Two Pair',        c: 10, m: 2, lc: 6,  lm: 1 },
    trips:    { n: 'Three of a Kind', c: 14, m: 3, lc: 8,  lm: 1 },
    straight: { n: 'Straight',        c: 14, m: 3, lc: 8,  lm: 1 },
    full:     { n: 'Full House',      c: 18, m: 3, lc: 9,  lm: 1 },
    flush:    { n: 'Flush',           c: 20, m: 3, lc: 9,  lm: 1 },
    quads:    { n: 'Four of a Kind',  c: 28, m: 5, lc: 12, lm: 2 },
    sflush:   { n: 'Straight Flush',  c: 35, m: 6, lc: 14, lm: 2 },
    five:     { n: 'Five of a Kind',  c: 40, m: 7, lc: 15, lm: 2 },
  };
  const PAIRED = ['pair', 'two', 'trips', 'full', 'quads', 'five'];

  const MARKS = {
    keen:  { n: 'Keen',    d: '+8 chips when scored' },
    fever: { n: 'Fevered', d: '+1 Mult when scored' },
    gild:  { n: 'Gilded',  d: '+3 gold when scored' },
    glass: { n: 'Glass',   d: '×1.5 Mult when scored, 1 in 5 chance to shatter for good' },
    echo:  { n: 'Echo',    d: 'Scores twice' },
    veil:  { n: 'Veiled',  d: 'Counts as any suit for flushes' },
  };

  // r: rarity. card() runs per scored card, add() then mul() once per hand, so slot order never matters.
  const CHARMS = {
    knuckle:  { r: 0, g: '✊', n: 'Brass Knuckle',    d: '+1 Mult', add: c => { c.mult += 1; } },
    twins:    { r: 0, g: '⚭', n: 'Twin Coins',       d: '+2 Mult on a Pair or Two Pair', add: c => { if (c.type === 'pair' || c.type === 'two') c.mult += 2; } },
    harpoon:  { r: 0, g: '♠', n: 'Harpoon',          d: 'Scored ♠ give +9 chips', card: (c, k) => { if (k.s === 'S') c.black += 9; } },
    tar:      { r: 0, g: '♣', n: 'Tar Lamp',         d: 'Scored ♣ apply +3 Burn', card: (c, k) => { if (k.s === 'C') c.burn += 3; } },
    rosary:   { r: 0, g: '♥', n: 'Coral Rosary',     d: 'Scored ♥ give +4 chips and heal 1 more', card: (c, k) => { if (k.s === 'H') { c.red += 4; c.heal++; } } },
    plate:    { r: 0, g: '♦', n: 'Hull Plate',       d: 'Scored ♦ give +6 chips', card: (c, k) => { if (k.s === 'D') c.red += 6; } },
    straw:    { r: 0, g: '☰', n: 'Short Straw',      d: '+3 Mult if you play 3 cards or fewer', add: c => { if (c.played.length <= 3) c.mult += 3; } },
    court:    { r: 0, g: '♛', n: 'Court Invitation', d: 'Scored J, Q and K give +5 chips', card: (c, k) => { if (k.r > 10 && k.r < 14) side(c, k, 5); } },
    sounding: { r: 0, g: '⚲', n: 'Sounding Line',    d: '+4 chips for each card left in hand', add: c => { spread(c, 4 * c.held.length); } },
    lung:     { r: 0, g: '◎', n: 'Spare Lung',       d: '+1 discard each turn' },
    coat:     { r: 0, g: '☂', n: 'Oilskin Coat',     d: 'Start each turn with 8 Ward, doubled each deck down' },
    pawn:     { r: 0, g: '⚖', n: 'Pawn Ticket',      d: 'After a fight, gain 1 gold per 4 you hold (max 20)' },
    finger:   { r: 1, g: '☟', n: 'Missing Finger',   d: 'Straights and Flushes need only 4 cards' },
    pocket:   { r: 1, g: '⊞', n: 'Deep Pockets',     d: '+1 hand size' },
    tally:    { r: 1, g: '☠', n: 'Tally Knife',      d: '+1 Mult for every 5 enemies slain while you hold this', add: (c, G, me) => { c.mult += Math.floor(me.n / 5); } },
    hymnal:   { r: 1, g: '♪', n: 'Drowned Hymnal',   d: '+2 chips for each card discarded this fight', add: (c, G) => { spread(c, 2 * G.fight.discarded); } },
    bell:     { r: 1, g: '♨', n: 'Opening Bell',     d: 'First hand of each fight has ×2 Mult', mul: (c, G) => { if (!G.fight.handsPlayed) c.x *= 2; } },
    candle:   { r: 1, g: '☼', n: 'Last Candle',      d: 'Last hand of each turn has +3 Mult', add: (c, G) => { if (G.fight.plays === 1) c.mult += 3; } },
    sails:    { r: 1, g: '⚑', n: 'Black Sails',      d: '×2 Mult if every scored card is the same colour', mul: c => { if (c.scoring.every(isBlack) || !c.scoring.some(isBlack)) c.x *= 2; } },
    keel:     { r: 1, g: '⚓', n: 'Spiked Keel',      d: 'A quarter of the Ward a hand gives is also dealt as damage' },
    mirror:   { r: 1, g: '◐', n: 'Mirror Shard',     d: 'The first scored card scores again' },
    hook:     { r: 1, g: '☾', n: 'Gilt Hook',        d: '+1 Mult per 40 gold held', add: (c, G) => { c.mult += Math.floor(G.gold / 40); } },
    ladder:   { r: 1, g: '☷', n: 'Rope Ladder',      d: 'Straights have ×2 Mult', mul: c => { if (c.type === 'straight' || c.type === 'sflush') c.x *= 2; } },
    wheel:    { r: 2, g: '☸', n: "Captain's Wheel",  d: '+1 hand each turn, but −1 discard and −1 hand size' },
    company:  { r: 2, g: '♟', n: 'Low Company',      d: 'Scored 7, 8 and 9 score twice' },
    deadman:  { r: 2, g: '✝', n: "Dead Man's Hand",  d: '×3 Mult on Two Pair with an Ace or an 8', mul: c => { if (c.type === 'two' && c.scoring.some(k => k.r === 14 || k.r === 8)) c.x *= 3; } },
    crown:    { r: 2, g: '♚', n: 'Abyssal Crown',    d: '×1.3 Mult for each King left in hand', mul: c => { c.x *= 1.3 ** c.held.filter(k => k.r === 13).length; } },
    compass:  { r: 2, g: '✦', n: 'Blood Compass',    d: '×2 Mult while at two thirds HP or less', mul: (c, G) => { if (G.hp <= G.maxHp * 2 / 3) c.x *= 2; } },
    cork:     { r: 2, g: '❤', n: 'Cork Heart',       d: 'The first time you would die, rise with half HP. Then it is gone.' },
    idol:     { r: 2, g: '♆', n: 'Furnace Idol',     d: 'Burn fades by a quarter each turn instead of half, and scored ♣ apply +1 more', card: (c, k) => { if (k.s === 'C') c.burn += 1; } },
    house:    { r: 2, g: '⌂', n: 'House Edge',       d: '×1.5 Mult on hands of 5 scored cards', mul: c => { if (c.scoring.length >= 5) c.x *= 1.5; } },
  };
  const RARITY = ['Common', 'Uncommon', 'Rare'];
  const PRICE = [45, 70, 105];

  // Moves cycle in order and are shown a turn ahead.
  const FOES = {
    crab:     { n: 'Brine Crab',         hp: 265,  trait: 'shell', moves: [{ n: 'Pinch', atk: 21 }, { n: 'Shell Up', ward: 40, atk: 11 }, { n: 'Crush', atk: 31 }] },
    gull:     { n: 'Ragged Gull',        hp: 145,   trait: 'thief', moves: [{ n: 'Peck', atk: 7, x: 2 }, { n: 'Snatch', atk: 8, snag: 1 }] },
    jelly:    { n: 'Lamp Jelly',         hp: 175,   trait: 'sting', moves: [{ n: 'Numb', atk: 8, chill: 2 }, { n: 'Sting', atk: 17 }] },
    hand:     { n: 'Drowned Deckhand',   hp: 295,  trait: 'frenzy', moves: [{ n: 'Haul', atk: 20 }, { n: 'Shanty', rage: 4 }, { n: 'Flail', atk: 13, x: 2 }] },
    figure:   { n: 'The Figurehead',     hp: 640,  rule: 'proud', moves: [{ n: 'Ram', atk: 31 }, { n: 'Creak', ward: 65, rage: 4 }, { n: 'Splinter', atk: 15, x: 2 }] },
    harbour:  { n: 'The Harbourmaster',  hp: 1145,  rule: 'repeat', moves: [{ n: 'Toll', atk: 34 }, { n: 'Impound', atk: 20, snag: 1, junk: 1 }, { n: 'Chain', atk: 17, x: 2 }, { n: 'Closing Time', rage: 5, ward: 70 }], moves2: [{ n: 'Final Notice', atk: 45 }, { n: 'Chain', atk: 18, x: 2, chill: 1 }] },
    eel:      { n: 'Cable Eel',          hp: 755,  trait: 'charge', moves: [{ n: 'Arc', atk: 16, x: 3 }, { n: 'Charge', rage: 5 }, { n: 'Lash', atk: 46 }] },
    angler:   { n: 'Parlour Angler',     hp: 885,  trait: 'drain', moves: [{ n: 'Lure', atk: 29, mute: 1 }, { n: 'Bite', atk: 58 }] },
    mimic:    { n: 'Lost Luggage',       hp: 830,  trait: 'swallow', moves: [{ n: 'Latch', ward: 110, atk: 20 }, { n: 'Swallow', atk: 64 }, { n: 'Spill', atk: 32, junk: 2 }] },
    bellman:  { n: 'Bellman',            hp: 545,  trait: 'service', moves: [{ n: 'Ring', atk: 23, chill: 2 }, { n: 'Service', rage: 5 }, { n: 'Toll', atk: 38 }] },
    chandel:  { n: 'The Chandelier',     hp: 2030,  rule: 'small', moves: [{ n: 'Glare', atk: 35, mute: 1 }, { n: 'Shards', atk: 19, x: 3 }, { n: 'Swing', atk: 70 }] },
    widow:    { n: 'The Lantern Widow',  hp: 3770, rule: 'grief', moves: [{ n: 'Dim', atk: 41, mute: 1 }, { n: 'Keening', atk: 20, x: 3 }, { n: 'Veil', ward: 210, rage: 7 }, { n: 'Embrace', atk: 75 }], moves2: [{ n: 'Lights Out', atk: 49, mute: 1, chill: 1 }, { n: 'Embrace', atk: 81 }] },
    dealer:   { n: 'Croupier',           hp: 1905,  trait: 'rake', moves: [{ n: 'Rake', atk: 51, mute: 1 }, { n: 'Bad Deal', atk: 46, junk: 2 }, { n: 'Collect', atk: 92 }] },
    diver:    { n: 'Hollow Diver',       hp: 2295,  trait: 'suit', moves: [{ n: 'Brace', ward: 255, atk: 32 }, { n: 'Boot', atk: 95 }, { n: 'Drag Down', atk: 32, x: 3 }] },
    squid:    { n: 'Ink Croaker',        hp: 1570,  trait: 'ink', moves: [{ n: 'Ink', atk: 41, chill: 2 }, { n: 'Coil', atk: 23, x: 3 }] },
    shark:    { n: 'Loan Shark',         hp: 2015,  trait: 'greed', moves: [{ n: 'Circle', rage: 10, ward: 95 }, { n: 'Interest', atk: 46, x: 2 }, { n: 'Foreclose', atk: 100 }] },
    pit:      { n: 'The Pit Boss',       hp: 5320, rule: 'count', moves: [{ n: 'Watch', atk: 59, snag: 1 }, { n: 'Break Fingers', atk: 38, x: 3 }, { n: 'Raise', rage: 10, ward: 240 }, { n: 'Throw Out', atk: 119 }] },
    fathom:   { n: 'The House',          hp: 7920, rule: 'most', moves: [{ n: 'Shuffle', atk: 65, junk: 2 }, { n: 'Cut', atk: 41, x: 3 }, { n: 'Marked Deck', atk: 70, mute: 1 }, { n: 'House Rules', ward: 415, rage: 12 }, { n: 'Call', atk: 130 }], moves2: [{ n: 'All In', atk: 142 }, { n: 'Undertow', atk: 46, x: 3, chill: 2 }, { n: 'Marked Deck', atk: 84, mute: 1 }] },
  };
  const RULES = {
    small: 'Hands with fewer than 3 scoring cards are halved.',
    repeat: 'Repeating a hand type in the same turn halves it.',
    most: 'It has studied you. Your most-played hand type is halved.',
    proud: 'It scorns low cards. Your 7s, 8s and 9s give no chips.',
    grief: 'Hands that score no red card are halved.',
    count: 'Scoring the same number of cards twice in a row is halved.',
  };
  const TRAITS = {
    shell: 'Your first hand each turn deals it half damage.',
    thief: 'Hits that get past your Ward steal gold. Kill it to get it back.',
    sting: 'Each hand that hits it costs you 2 HP.',
    frenzy: 'Gains 5 Rage when it drops below half HP.',
    charge: 'Gains 2 Rage each time you discard.',
    drain: 'Heals for twice the damage that gets past your Ward.',
    swallow: 'Eats a card from your hand each turn, up to 3. Kill it to get them back.',
    service: 'Heals every other foe by 8% each turn.',
    rake: 'Your hands have 1 less Mult.',
    suit: 'Keeps its Ward between turns.',
    ink: 'Mutes the suit of the first card you scored last.',
    greed: 'Hits for 1 more per 12 gold you hold, up to 15.',
  };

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
    stoker:  { n: 'Nell Pike, the Stoker', d: 'She heard the hull go and said nothing. Double clubs, no spades. Starts with Tar Lamp.', hp: 95, charms: ['tar'], suits: 'CCHD', unlock: 'Beat the Harbourmaster' },
    warden:  { n: 'Orrin Cade, the Warden', d: 'He locked the lower gates. Double diamonds, no clubs. Starts with Spiked Keel.', hp: 42, charms: ['keel'], suits: 'SHDD', unlock: 'Beat the Lantern Widow' },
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
      { t: 'Play along', d: 'Lose 8 HP. Your most-played hand gains a level', c: G => G.hp > 8, f: G => { hurt(G, 8); const h = favourite(G) || 'pair'; G.levels[h]++; return `Your fingers remember. ${HANDS[h].n} is now level ${G.levels[h]}.`; } },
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
  const side = (c, k, n) => { c[isBlack(k) ? 'black' : 'red'] += n; };
  const spread = (c, n) => { const b = c.scoring.length ? c.scoring.filter(isBlack).length / c.scoring.length : 0; if (c.scoring.length) { c.black += n * b; c.red += n * (1 - b); } };
  const cardOf = (G, id) => G.deck.find(c => c.id === id) || G.fight.junk.find(c => c.id === id);
  const addCard = (G, c) => { G.deck.push({ ...c, id: G.nextId++ }); };
  const favourite = G => Object.keys(G.counts).sort((a, b) => G.counts[b] - G.counts[a])[0];
  const gainCharm = (G, k) => { G.charms.push({ k, n: 0 }); };

  function rollCard(G, markChance = .5) {
    return { r: any(G, RANKS), s: any(G, [...SUITS]), e: rnd(G) < markChance ? any(G, Object.keys(MARKS)) : null };
  }
  function rollChart(G) { return any(G, ['high', 'pair', 'pair', 'two', 'two', 'trips', 'trips', 'straight', 'straight', 'full', 'full', 'flush', 'flush', 'quads', 'sflush']); }
  function rollCharms(G, n, minRarity = 0) {
    const out = [];
    while (out.length < n) {
      const x = rnd(G), want = Math.max(minRarity, x < .58 ? 0 : x < .88 ? 1 : 2);
      const free = Object.keys(CHARMS).filter(k => !has(G, k) && !out.includes(k));
      const pool = free.filter(k => CHARMS[k].r === want);
      if (!free.length) break;
      out.push(any(G, pool.length ? pool : free));
    }
    return out;
  }

  /* ---------- run and map ---------- */
  function newRun(runner = 'gambler', depth = 0, seed = Date.now() | 0, past = {}) {
    const R = RUNNERS[runner];
    const G = { v: 2, past, truths: [], flags: {}, rng: seed, runner, depth, act: 0, hp: R.hp, maxHp: R.hp, gold: 40, deck: [], charms: [], nextId: 1, removals: 0,
      levels: Object.fromEntries(Object.keys(HANDS).map(k => [k, 1])), counts: {}, stats: { best: 0, bestHand: '', kills: 0, floors: 0 }, screen: 'scene', scene: { id: 'wake', said: false } };
    for (const s of R.suits) for (const r of RANKS) addCard(G, { r, s, e: null });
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
  function evaluate(cards, need = 5) {
    const cs = cards.filter(c => c.r);
    if (!cs.length) return { type: 'high', scoring: [] };
    const by = {};
    cs.forEach(c => (by[c.r] ??= []).push(c));
    const g = Object.values(by).sort((a, b) => b.length - a.length || b[0].r - a[0].r);
    const n0 = g[0].length, n1 = g[1]?.length || 0;
    let flush = null, straight = null;
    for (const s of SUITS) { const f = cs.filter(c => c.s === s || c.e === 'veil'); if (f.length >= need && f.length > (flush?.length || 0)) flush = f; }
    const one = r => by[r === 6 ? 14 : r]?.[0]; // the ace also sits below the seven
    for (let lo = 6, run = []; lo <= 15; lo++) { if (one(lo)) run.push(one(lo)); else { if (run.length >= need) straight = run; run = []; } }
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

  // Deterministic, so the UI preview is always exactly what the hand will do.
  function score(G, cards) {
    const B = G.fight, { type, scoring } = evaluate(cards, has(G, 'finger') ? 4 : 5);
    const h = HANDS[type], lv = G.levels[type] - 1;
    const c = { type, scoring, played: cards, held: B.hand.map(id => cardOf(G, id)).filter(k => !cards.includes(k)),
      black: 0, red: 0, mult: h.m + lv * h.lm, x: 1, burn: 0, heal: 0, gold: 0, halved: false, steps: [] };
    const foes = B.enemies.filter(e => e.hp > 0).map(e => FOES[e.k]), rules = foes.map(f => f.rule);
    if (foes.some(f => f.trait === 'rake')) c.mult = Math.max(1, c.mult - 1);
    spread(c, h.c + lv * h.lc);
    const step = who => c.steps.push({ ...who, black: c.black, red: c.red, mult: c.mult * c.x });
    step({});
    scoring.forEach((k, i) => {
      if (k.s === B.mute) return step({ id: k.id, muted: true });
      const times = 1 + (k.e === 'echo') + (i === 0 && has(G, 'mirror')) + (k.r <= 9 && has(G, 'company'));
      for (let t = 0; t < times; t++) {
        side(c, k, (k.r < 10 && rules.includes('proud') ? 0 : pips(k)) + (k.s === 'S' || k.s === 'D' ? 3 : 0) + (k.e === 'keen' ? 8 : 0));
        if (k.s === 'C') c.burn += 3;
        if (k.s === 'H') c.heal += 1;
        if (k.e === 'fever') c.mult += 1;
        if (k.e === 'glass') c.x *= 1.5;
        if (k.e === 'gild') c.gold += 3;
        G.charms.forEach(m => CHARMS[m.k].card?.(c, k));
        step({ id: k.id });
      }
    });
    if (scoring.length) for (const hook of ['add', 'mul']) G.charms.forEach(m => {
      const was = [c.black, c.red, c.mult, c.x].join();
      CHARMS[m.k][hook]?.(c, G, m);
      if ([c.black, c.red, c.mult, c.x].join() !== was) step({ charm: m.k });
    });
    if ((rules.includes('small') && scoring.length < 3) || (rules.includes('repeat') && B.typesThisTurn.includes(type)) || (rules.includes('most') && B.marked === type)
      || (rules.includes('grief') && !scoring.some(k => k.s === 'H' || k.s === 'D')) || (rules.includes('count') && B.lastCount === scoring.length)) {
      c.x *= .5; c.halved = true; step({ rule: true });
    }
    c.burn = Math.round(c.burn * c.mult * c.x);
    c.def = Math.round(c.red * c.mult * c.x);
    c.atk = Math.round(c.black * c.mult * c.x) + (has(G, 'keel') ? Math.round(c.def / 4) : 0);
    return c;
  }

  /* ---------- fights ---------- */
  const maxPlays = G => 2 + has(G, 'wheel');
  const maxDiscards = G => 2 + has(G, 'lung') - has(G, 'wheel');
  const handSize = G => 8 + has(G, 'pocket') - has(G, 'wheel');
  const baseWard = G => has(G, 'coat') ? 8 * 2 ** G.act : 0;
  const alive = G => G.fight.enemies.filter(e => e.hp > 0);
  function intent(e) { const F = FOES[e.k], list = F.moves2 && e.hp <= e.maxHp / 2 ? F.moves2 : F.moves; return list[e.m % list.length]; }
  const hitOf = (G, e, m = intent(e)) => m.atk ? Math.round(m.atk * (1 + .07 * G.depth)) + e.rage + (FOES[e.k].trait === 'greed' ? Math.min(15, Math.floor(G.gold / 12)) : 0) : 0;
  const incoming = G => alive(G).reduce((n, e) => n + hitOf(G, e) * (intent(e).x || 1), 0);

  function startFight(G, kinds, type) {
    const B = G.fight = { type, turn: 1, hand: [], disc: [], junk: [], draw: shuffle(G, G.deck.map(c => c.id)), ward: baseWard(G), plays: maxPlays(G), discards: maxDiscards(G),
      locked: [], mute: null, typesThisTurn: [], handsPlayed: 0, discarded: 0, marked: favourite(G) || null, target: 0 };
    B.enemies = kinds.map(k => { const hp = Math.round(FOES[k].hp * (1 + .12 * G.depth) * (k === 'fathom' ? 1 - .08 * G.truths.length + (G.flags.debt ? .1 : 0) : 1)); return { k, hp, maxHp: hp, ward: 0, rage: k === 'fathom' && G.flags.comfort ? 12 : 0, burn: 0, ate: [], loot: 0, mad: false, m: type === 'boss' ? 0 : int(G, 0, 2) }; });
    drawUp(G);
    G.screen = 'fight';
  }
  function drawUp(G) {
    const B = G.fight;
    while (B.hand.length < handSize(G)) {
      if (!B.draw.length) { if (!B.disc.length) break; B.draw = shuffle(G, B.disc); B.disc = []; }
      B.hand.push(B.draw.pop());
    }
  }
  function usable(G, ids) {
    const B = G.fight;
    return G.screen === 'fight' && ids.length > 0 && ids.length <= 5 && new Set(ids).size === ids.length && ids.every(id => B.hand.includes(id) && !B.locked.includes(id));
  }
  function slay(G, e) { e.hp = 0; G.stats.kills++; G.fight.disc.push(...e.ate); e.ate = []; G.gold += e.loot; e.loot = 0; G.charms.forEach(c => { if (c.k === 'tally') c.n++; }); }

  function enrage(e) { if (FOES[e.k].trait === 'frenzy' && !e.mad && e.hp <= e.maxHp / 2) { e.mad = true; e.rage += 5; } }
  // Who a strike will hit and for how much. The preview and the real hand both use this. Overkill spills onto the next foe.
  function forecast(G, atk) {
    const B = G.fight, out = [], t = B.enemies[B.target]?.hp > 0 ? B.target : B.enemies.findIndex(e => e.hp > 0);
    let left = atk;
    for (const i of [t, ...B.enemies.keys()].filter((i, n, a) => a.indexOf(i) === n)) {
      const e = B.enemies[i];
      if (left < 1 || !(e?.hp > 0)) continue;
      const k = FOES[e.k].trait === 'shell' && !B.typesThisTurn.length ? 2 : 1, hit = Math.floor(left / k);
      const blocked = Math.min(e.ward, hit), dmg = Math.min(e.hp, hit - blocked);
      left -= (blocked + dmg) * k;
      out.push({ i, dmg, blocked, dead: dmg >= e.hp });
    }
    return out;
  }

  function play(G, ids) {
    const B = G.fight;
    if (!usable(G, ids) || B.plays < 1) return null;
    const cards = ids.map(id => cardOf(G, id)), c = score(G, cards), hits = [], shattered = [];
    G.counts[c.type] = (G.counts[c.type] || 0) + 1;
    B.handsPlayed++; B.plays--;
    B.ward += c.def; heal(G, c.heal); G.gold += c.gold;
    if (c.atk > G.stats.best) { G.stats.best = c.atk; G.stats.bestHand = c.type; }
    if (!(B.enemies[B.target]?.hp > 0)) B.target = B.enemies.findIndex(e => e.hp > 0);
    const first = B.enemies[B.target];
    const strike = forecast(G, c.atk);
    B.typesThisTurn.push(c.type); B.lastCount = c.scoring.length; B.lastSuit = c.scoring[0]?.s;
    first.burn += c.burn;
    let stung = 0;
    for (const h of strike) {
      const e = B.enemies[h.i];
      e.ward -= h.blocked; e.hp -= h.dmg; hits.push(h);
      if (FOES[e.k].trait === 'sting') { stung += Math.min(2, G.hp - 1); hurt(G, 2); }
      if (e.hp <= 0) slay(G, e); else enrage(e);
    }
    B.hand = B.hand.filter(id => !ids.includes(id));
    for (const k of cards) {
      if (k.e === 'glass' && c.scoring.includes(k) && k.s !== B.mute && G.deck.length > MIN_DECK && rnd(G) < .2) { G.deck = G.deck.filter(d => d !== k); shattered.push(k.id); }
      else B.disc.push(k.id);
    }
    const won = !alive(G).length;
    if (won) win(G);
    else { if (!(B.enemies[B.target].hp > 0)) B.target = B.enemies.findIndex(e => e.hp > 0); drawUp(G); }
    return { score: c, hits, shattered, won, stung };
  }
  function discard(G, ids) {
    const B = G.fight;
    if (!usable(G, ids) || B.discards < 1) return false;
    B.discards--; B.discarded += ids.length;
    B.hand = B.hand.filter(id => !ids.includes(id)); B.disc.push(...ids);
    alive(G).forEach(e => { if (FOES[e.k].trait === 'charge') e.rage += 2; });
    drawUp(G);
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
        e.hp -= dmg; e.burn = Math.floor(e.burn * (has(G, 'idol') ? .75 : .5));
        log.push({ i, burn: dmg, dead: e.hp <= 0 });
        if (e.hp <= 0) { slay(G, e); continue; }
        enrage(e);
      }
      const m = intent(e), hit = hitOf(G, e, m), act = { i, name: m.n, hits: [] }, trait = FOES[e.k].trait;
      e.ward = (trait === 'suit' ? e.ward : 0) + (m.ward || 0);
      for (let n = 0; hit && n < (m.x || 1) && G.hp > 0; n++) {
        const blocked = Math.min(B.ward, hit);
        B.ward -= blocked; G.hp -= hit - blocked;
        act.hits.push({ dmg: hit - blocked, blocked });
        if (hit > blocked && trait === 'thief') { const take = Math.min(4, G.gold); G.gold -= take; e.loot += take; act.stole = (act.stole || 0) + take; }
        if (trait === 'drain') { const back = Math.min(e.maxHp - e.hp, (hit - blocked) * 2); e.hp += back; act.healed = (act.healed || 0) + back; }
      }
      if (trait === 'service') for (const o of B.enemies) if (o !== e && o.hp > 0) { const back = Math.min(o.maxHp - o.hp, Math.round(o.maxHp * .08)); o.hp += back; (act.served ??= []).push({ i: B.enemies.indexOf(o), back }); }
      if (trait === 'swallow' && e.ate.length < 3 && B.hand.length) { const id = any(G, B.hand); B.hand = B.hand.filter(h => h !== id); e.ate.push(id); act.ate = id; }
      if (trait === 'ink' && B.lastSuit) B.mute = B.lastSuit;
      if (m.rage) e.rage += m.rage;
      if (m.mute) B.mute = any(G, [...new Set(G.deck.map(c => c.s))]);
      if (m.chill) lock += m.chill;
      if (m.snag) snag += m.snag;
      for (let n = 0; n < (m.junk || 0); n++) { const id = G.nextId++; B.junk.push({ id, r: 0, s: 'X', e: null }); B.disc.push(id); }
      e.m++;
      log.push(act);
      if (G.hp <= 0) {
        if (!has(G, 'cork')) { G.hp = 0; G.killer = e.k; finish(G, false); return log; }
        G.charms.splice(G.charms.findIndex(c => c.k === 'cork'), 1);
        G.hp = Math.ceil(G.maxHp / 2); act.cork = true;
      }
    }
    if (!alive(G).length) { win(G); return log; }
    B.turn++;
    if (B.turn > 6) { alive(G).forEach(e => { e.rage += [4, 10, 24][G.act]; }); log.push({ tide: true }); }
    B.plays = maxPlays(G); B.discards = Math.max(0, maxDiscards(G) - snag); B.ward = baseWard(G); B.typesThisTurn = [];
    B.marked = favourite(G) || null;
    if (!(B.enemies[B.target]?.hp > 0)) B.target = B.enemies.findIndex(e => e.hp > 0);
    drawUp(G);
    B.locked = shuffle(G, [...B.hand]).slice(0, lock);
    return log;
  }

  function win(G) {
    const t = G.fight.type;
    if (t === 'boss' && G.act === ACTS.length - 1) return openScene(G, 'table');
    let gold = t === 'boss' ? 70 : t === 'elite' ? int(G, 32, 42) : int(G, 16, 24);
    if (has(G, 'pawn')) gold += Math.min(20, Math.floor(G.gold / 4));
    G.gold += gold;
    if (t === 'boss') heal(G, Math.round(G.maxHp * .5));
    G.reward = { gold, items: [{ card: rollCard(G) }, { card: rollCard(G) }, { chart: rollChart(G) }], charms: t === 'boss' ? rollCharms(G, 3, 1) : t === 'elite' ? rollCharms(G, 2) : [], boss: t === 'boss' };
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

  return { TRAITS, STORY, forecast, decide, moveOn, canDo, HANDS, MARKS, CHARMS, RARITY, FOES, RULES, ACTS, RUNNERS, EVENTS, SLOTS, MIN_DECK, SUITS, PAIRED, isBlack, pips, has, cardOf, evaluate, score, newRun, takeBoon, available, enter, startFight,
    play, discard, endTurn, intent, hitOf, incoming, alive, maxPlays, takeReward, leave, buy, buyHeal, buyRemove, removeCost, sell, sellPrice, rest, choose, pickCard, pickCancel };
})();
if (typeof module !== 'undefined') module.exports = Engine;
