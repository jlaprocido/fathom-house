// The dance band of the Meridian. Every instrument is synthesised, so there are no audio files to load.
// Songs are written out as chords and melodies. A bar is scheduled just before it is heard.
const Sound = (() => {
  const TONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pc = s => TONES[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
  const midi = s => pc(s) + 12 * (+s.at(-1) + 1);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const QUALITY = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], maj7: [0, 4, 7, 11] };
  const chord = s => { const n = s[1] === '#' || s[1] === 'b' ? 2 : 1; return { root: (pc(s) + 12) % 12, tones: QUALITY[s.slice(n)] }; };
  // 'A4:2 D5:1 | R:3' becomes one list per bar of [beat, midi, length].
  const tune = s => s.split('|').map(bar => { let b = 0; const out = []; for (const n of bar.trim().split(/\s+/)) { const [k, d] = n.split(':'); if (k !== 'R') out.push([b, midi(k), +d]); b += +d; } out.beats = b; return out; });

  const WALTZ = 'A4:2 D5:1 | F5:2 E5:1 | D5:2 Bb4:1 | G4:3 | A4:2 C#5:1 | E5:2 G5:1 | F5:2 E5:1 | D5:3 | D5:2 F5:1 | Bb5:2 A5:1 | A5:2 G5:1 | F5:2 C5:1 | D5:1 E5:1 F5:1 | E5:2 C#5:1 | D5:3 | R:3';
  const WALTZ_CHORDS = 'Dm Dm Gm Gm A7 A7 Dm Dm Bb Bb F F Gm A7 Dm A7';
  const SONGS = {
    title: { beats: 3, bpm: 92, chords: WALTZ_CHORDS, melody: WALTZ, lead: 'violin', band: 'waltz', pad: 1 },
    map:   { beats: 3, bpm: 104, chords: WALTZ_CHORDS, melody: WALTZ, lead: 'vibes', band: 'waltz', rest: 1 },
    story: { beats: 3, bpm: 66, chords: WALTZ_CHORDS, melody: WALTZ, lead: 'box', band: 'still', pad: 1 },
    rest:  { beats: 3, bpm: 58, chords: 'F F Bb Bb Gm Gm C7 C7', melody: 'C5:2 F5:1 | A5:3 | G5:2 F5:1 | D5:3 | Bb4:2 D5:1 | G5:3 | E5:2 D5:1 | C5:3', lead: 'box', band: 'still', pad: 1 },
    lose:  { beats: 3, bpm: 54, chords: WALTZ_CHORDS, melody: WALTZ, lead: 'box', band: 'still', pad: 1, shift: -5 },
    // The same waltz, turned to the major at last.
    fold:  { beats: 3, bpm: 84, chords: 'D D G G A7 A7 D D Bm Bm F#m F#m G A7 D D', melody: WALTZ.replaceAll('F5', 'F#5').replaceAll('Bb', 'B').replaceAll(' C5', ' C#5'), lead: 'violin', band: 'waltz', pad: 1 },
    shop:  { beats: 4, bpm: 106, chords: 'Fmaj7 Dm7 Gm7 C7 Am7 D7 Gm7 C7', melody: 'A5:1.5 G5:.5 F5:1 C5:1 | D5:3 R:1 | Bb5:1.5 A5:.5 G5:1 D5:1 | E5:3 R:1 | C5:1 E5:1 G5:1 E5:1 | F#5:2 A5:2 | G5:1.5 F5:.5 D5:1 Bb4:1 | C5:4', lead: 'vibes', band: 'bossa', rest: 1 },
    fight0: { beats: 4, bpm: 128, swing: 1, chords: 'Dm6 Dm6 Gm6 Gm6 Dm6 Bb7 A7 Dm6 Gm6 Gm6 Dm6 Dm6 E7 E7 A7 A7', lead: 'trumpet', band: 'swing', rest: 1,
      melody: 'R:1 A4:.5 D5:.5 F5:1 E5:1 | D5:1.5 A4:.5 F4:2 | R:1 G4:.5 Bb4:.5 E5:1 D5:1 | Bb4:1.5 G4:.5 D4:2 | R:1 A4:.5 D5:.5 F5:1 A5:1 | Ab5:1.5 F5:.5 D5:2 | C#5:1 E5:1 G5:1 E5:1 | D5:4 | Bb4:1 D5:1 E5:1 G5:1 | Bb5:3 R:1 | A5:1 F5:1 D5:1 A4:1 | F5:3 R:1 | E5:1 G#5:1 B5:1 D6:1 | B5:2 G#5:2 | A5:1 G5:1 E5:1 C#5:1 | A4:4' },
    fight1: { beats: 4, bpm: 118, chords: 'Am Am E7 E7 E7 E7 Am Am Dm Dm Am Am B7 E7 Am E7', lead: 'violin', band: 'tango', rest: 1,
      melody: 'E5:1.5 D#5:.5 E5:1 A5:1 | C6:2 B5:.5 A5:.5 G#5:1 | B5:1.5 A5:.5 G#5:1 E5:1 | D5:3 R:1 | D5:1.5 C#5:.5 D5:1 G#5:1 | B5:2 A5:.5 G#5:.5 F5:1 | E5:1.5 D#5:.5 E5:1 C5:1 | A4:3 R:1 | F5:1.5 E5:.5 D5:1 A5:1 | D6:2 C6:.5 B5:.5 A5:1 | C6:1.5 B5:.5 A5:1 E5:1 | C5:3 R:1 | D#5:1 F#5:1 B5:1 A5:1 | G#5:1 B5:1 D6:1 B5:1 | A5:2 E5:1 C5:1 | B4:2 E5:2' },
    fight2: { beats: 5, bpm: 144, chords: 'Em Em Fmaj7 Fmaj7 Em G Fmaj7 B7 Am Am Em Em Fmaj7 Fmaj7 B7 B7', lead: 'brass', band: 'five', rest: 1,
      melody: 'E4:3 F4:2 | E4:3 B3:2 | C5:3 A4:2 | F4:5 | G4:3 B4:2 | D5:3 B4:2 | C5:3 A4:2 | B4:3 D#5:2 | E5:3 C5:2 | A4:5 | B4:3 G4:2 | E4:5 | A4:3 C5:2 | E5:3 C5:2 | D#5:3 F#5:2 | B4:5' },
    boss: { beats: 4, bpm: 152, chords: 'Dm Dm Bb Bb Gm Gm A7 A7 Dm C Bb A7 Gm Dm A7 A7', lead: 'brass', band: 'drive', pad: 1,
      melody: 'A4:1 D5:1 F5:2 | E5:1 D5:1 A4:2 | D5:1 F5:1 Bb5:2 | A5:1 F5:1 D5:2 | G4:1 Bb4:1 D5:2 | G5:1 F5:1 D5:2 | E5:1 C#5:1 A4:2 | G5:2 E5:2 | F5:2 A5:2 | G5:2 E5:2 | F5:2 D5:2 | E5:2 C#5:2 | Bb4:2 D5:2 | F5:2 D5:2 | C#5:1 E5:1 G5:1 Bb5:1 | A5:4' },
  };
  for (const s of Object.values(SONGS)) { s.chords = s.chords.split(' ').map(chord); s.melody = tune(s.melody); }

  /* ---------- the band: one rig per audio context, so songs can also be rendered offline for testing ---------- */
  const MIX = [.7, 2.3]; // effects have to be heard over the band
  function rig(ac) {
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const press = ac.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.connect(ac.destination);
    const master = gain(1, press), music = gain(.6 * MIX[0], master), sound = gain(.8 * MIX[1], master);
    const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const hall = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * 2.4, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let low = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length; low += (Math.random() * 2 - 1 - low) * (.5 - u * .42); d[i] = low * (1 - u) ** 3; } }
    hall.buffer = ir; hall.connect(gain(.55, music));
    const wow = ac.createOscillator(), warp = gain(7); wow.frequency.value = .43; wow.connect(warp); wow.start(); // a slightly warped record

    const env = (to, t, a, v, d) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(to); return g; };
    const hold = (to, t, a, v, d, r) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + d - .02)); g.gain.linearRampToValueAtTime(.0001, t + d + r); g.connect(to); return g; };
    const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    function osc(type, f, t, d, to, { bend, cents = 0, vib } = {}) {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + d); o.detune.value = cents; warp.connect(o.detune);
      if (vib) { const l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = 5.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vib, t + .35); l.connect(g).connect(o.detune); l.start(t); l.stop(t + d + .1); }
      o.connect(to); o.start(t); o.stop(t + d + .1);
    }
    function hiss(t, d, to, rate = 1) { const s = ac.createBufferSource(); s.buffer = noise; s.playbackRate.value = rate; s.connect(to); s.start(t, Math.random()); s.stop(t + d + .05); }

    const play = {
      piano: (o, t, m, d, v) => { const f = hz(m), e = env(filter('lowpass', 900 + v * 5200, .4, o), t, .004, v * .5, .5 + d * .8); osc('triangle', f, t, d + .6, e); osc('sine', f * 2.002, t, .5, env(o, t, .003, v * .14, .4)); osc('sine', f * 4.01, t, .12, env(o, t, .002, v * .07, .1)); },
      bass: (o, t, m, d, v) => { const f = hz(m), e = env(filter('lowpass', 620, 1, o), t, .008, v * .85, d * .9 + .12); osc('triangle', f, t, d + .2, e); osc('sine', f, t, d + .2, e); hiss(t, .03, env(filter('bandpass', 1500, 2, o), t, .002, v * .07, .03)); },
      vibes: (o, t, m, d, v) => { const f = hz(m); osc('sine', f, t, d + 1.2, env(o, t, .003, v * .5, d + 1)); osc('sine', f * 4, t, .3, env(o, t, .002, v * .13, .22)); },
      box: (o, t, m, d, v) => { const f = hz(m + 12); osc('sine', f, t, 1.6, env(o, t, .002, v * .42, 1.5)); osc('sine', f * 2.76, t, .5, env(o, t, .001, v * .1, .4)); osc('sine', f * 5.4, t, .15, env(o, t, .001, v * .06, .12)); },
      violin: (o, t, m, d, v) => { const f = hz(m), e = hold(filter('lowpass', 2100, .7, filter('peaking', 480, 1, o)), t, .09, v * .2, d * .96, .13); osc('sawtooth', f, t, d + .15, e, { vib: 17 }); osc('sawtooth', f, t, d + .15, e, { cents: 7, vib: 13 }); },
      trumpet: (o, t, m, d, v) => { const f = hz(m), e = hold(filter('bandpass', 1350, 1.1, o), t, .025, v * .52, d * .82, .07); osc('sawtooth', f, t, d + .1, e, { vib: 11 }); osc('square', f, t, d + .1, gain(.3, e), { cents: 4 }); },
      brass: (o, t, m, d, v) => { const f = hz(m - 12), low = filter('lowpass', 500, 1.2, o), e = hold(low, t, .05, v * .3, d * .9, .12); low.frequency.setValueAtTime(420, t); low.frequency.linearRampToValueAtTime(1500 + v * 900, t + .12); low.frequency.linearRampToValueAtTime(800, t + d); for (const c of [-8, 0, 9]) osc('sawtooth', f, t, d + .15, e, { cents: c }); osc('sawtooth', f * 2, t, d + .15, gain(.35, e)); },
      pad: (o, t, m, d, v) => { const e = hold(filter('lowpass', 620, .5, o), t, d * .35, v * .09, d, .6); osc('sawtooth', hz(m), t, d + .7, e, { cents: -9 }); osc('sawtooth', hz(m), t, d + .7, e, { cents: 9 }); },
      kick: (o, t, v) => { osc('sine', 120, t, .2, env(o, t, .003, v, .22), { bend: 42 }); },
      tom: (o, t, v, f = 110) => { osc('sine', f, t, .3, env(o, t, .003, v * .8, .3), { bend: f * .55 }); hiss(t, .05, env(filter('lowpass', 900, 1, o), t, .002, v * .25, .06)); },
      brush: (o, t, v, d = .16) => hiss(t, d, env(filter('bandpass', 3200, .6, o), t, .012, v * .4, d)),
      snare: (o, t, v) => { hiss(t, .16, env(filter('highpass', 1400, .7, o), t, .002, v * .45, .15)); osc('triangle', 190, t, .1, env(o, t, .002, v * .3, .09), { bend: 130 }); },
      hat: (o, t, v, d = .05) => hiss(t, d, env(filter('highpass', 7600, .8, o), t, .002, v * .3, d), 1.4),
      rim: (o, t, v) => { osc('sine', 1700, t, .03, env(o, t, .001, v * .25, .035)); osc('triangle', 820, t, .03, env(o, t, .001, v * .3, .03)); },
    };

    // One bar. heat: 0 calm, 1 dangerous, 2 a boss past half health.
    function bar(song, o, t, n, heat, shift) {
      const B = 60 / song.bpm, N = song.beats, len = song.chords.length, i = n % len, c = song.chords[i], next = song.chords[(i + 1) % len], round = Math.floor(n / len);
      const at = b => t + (song.swing && b % 1 === .5 ? Math.floor(b) + .64 : b) * B, low = r => 36 + r + (r > 7 ? -12 : 0) + shift, voice = c.tones.map(x => { let m = 48 + c.root + x + shift; while (m < 53) m += 12; while (m > 66) m -= 12; return m; });
      const comp = (b, d, v, who = 'piano') => voice.forEach((m, k) => play[who](o, at(b) + k * .006, m, d * B, v)), root = low(c.root), fifth = root + 7;
      const P = play;
      if (song.pad || heat) voice.slice(0, 3).forEach(m => P.pad(o, t, m, N * B, heat ? 1.2 : 1));
      if (song.band === 'waltz') { P.bass(o, at(0), i % 2 ? fifth : root, B, .5); comp(1, .5, .2); comp(2, .4, .16); P.brush(o, at(1), .2); P.brush(o, at(2), .16); }
      if (song.band === 'still') { P.bass(o, at(0), root, N * B, .3); voice.forEach((m, k) => P.box(o, at(k % 3), m, B, .13)); }
      if (song.band === 'swing') {
        const line = [root, root + c.tones[1], fifth, low(next.root) + (n % 2 ? 1 : -1)]; line.forEach((m, b) => P.bass(o, at(b), m, B * .9, .58));
        for (const b of [0, 1, 1.5, 2, 3, 3.5]) P.hat(o, at(b), b % 1 ? .3 : .42, b % 2 === 1 ? .1 : .04); P.brush(o, at(1), .34); P.brush(o, at(3), .38); P.kick(o, at(0), .3); if (heat) { P.kick(o, at(2), .4); P.snare(o, at(3.5), .3); }
        if (n % 2) { comp(1.5, .3, .24); comp(3, .25, .2); } else comp(.5, .35, .24);
      }
      if (song.band === 'tango') {
        [[0, root], [1.5, fifth], [2, root + 12], [3, fifth]].forEach(([b, m]) => P.bass(o, at(b), m, B * .7, .6)); for (const b of [0, 1, 2, 3]) comp(b, .16, b ? .18 : .27); if (i % 4 === 3) comp(3.5, .16, .24);
        P.rim(o, at(1.5), .5); P.rim(o, at(3), .4); P.snare(o, at(3.5), i % 2 ? .26 : .12); P.kick(o, at(0), .42); P.kick(o, at(2), .28); if (heat) for (let b = 0; b < 4; b += .5) P.hat(o, at(b), .3);
      }
      if (song.band === 'bossa') { [[0, root], [1.5, fifth], [2, fifth], [3.5, low(next.root)]].forEach(([b, m]) => P.bass(o, at(b), m, B * .8, .42)); for (const b of n % 2 ? [.5, 2, 3.5] : [0, 1.5, 3]) { comp(b, .3, .17); P.rim(o, at(b), .32); } for (let b = 0; b < 4; b += .5) P.hat(o, at(b), .14); }
      if (song.band === 'five') {
        [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5].forEach((b, k) => P.piano(o, at(b), [root, fifth, root + 12][k < 6 ? k % 3 : k % 2 * 2] + 12, B * .4, k === 0 || k === 6 ? .36 : .2));
        P.bass(o, at(0), root, B * 2.6, .62); P.bass(o, at(3), root, B * 1.7, .56); P.kick(o, at(0), .6); P.kick(o, at(3), .5); P.tom(o, at(1.5), .3, 95); P.tom(o, at(4), .36, 78); P.rim(o, at(2), .3); if (heat) for (let b = 0; b < 5; b++) P.snare(o, at(b + .5), .16);
      }
      if (song.band === 'drive') {
        for (let b = 0; b < 4; b += .5) { P.bass(o, at(b), b % 1 ? root + 12 : root, B * .42, .52); P.hat(o, at(b), heat ? .4 : .24); } P.kick(o, at(0), .75); P.kick(o, at(2), .7); P.kick(o, at(2.5), .4); P.snare(o, at(1), .5); P.snare(o, at(3), .55);
        if (i % 4 === 3) [2, 2.5, 3, 3.25, 3.5, 3.75].forEach((b, k) => P.tom(o, at(b), .5, 150 - k * 14)); if (heat > 1) { comp(0, .3, .3); comp(1.5, .3, .28); P.kick(o, at(1.5), .5); P.kick(o, at(3.5), .5); }
      }
      // Songs marked rest let the band play alone every third time round, so a long fight does not repeat one tune.
      if (!(song.rest && round % 3 === 2)) for (const [b, m, d] of song.melody[i]) { play[song.lead](o, at(b), m + shift, d * B, .5); if (heat > 1) P.violin(o, at(b), m + 12 + shift, d * B, .28); }
      else if (i % 2 === 0) voice.forEach((m, k) => P.vibes(o, at(k * (N > 3 ? .5 : 1)), m + 12, B, .16));
      return N * B;
    }

    /* ---------- effects ---------- */
    const S = sound, n = () => ac.currentTime, bell = (f, t, v, d = .5) => { osc('sine', f, t, d, env(S, t, .002, v, d)); osc('sine', f * 2.76, t, d * .5, env(S, t, .001, v * .35, d * .4)); osc('sine', f * 5.4, t, .1, env(S, t, .001, v * .2, .08)); };
    const chip = (t, v, f = 3100) => { for (const [k, a] of [[1, 1], [1.47, .7], [2.09, .5]]) osc('sine', f * k, t, .06, env(S, t, .001, v * a, .05)); hiss(t, .02, env(filter('highpass', 4000, 1, S), t, .001, v * .6, .02)); };
    const swish = (t, v, from, to, d) => { const f = filter('bandpass', from, 1.3, env(S, t, d * .35, v, d * .7)); f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + d); hiss(t, d + .1, f); };
    const SCALE = [0, 2, 3, 5, 7, 9, 10], climb = i => { const k = Math.min(i, 20); return hz(62 + SCALE[k % 7] + 12 * Math.floor(k / 7)); };
    const sfx = {
      tap: () => { swish(n(), .1, 2600, 4200, .05); osc('triangle', 420, n(), .04, env(S, n(), .001, .12, .04)); },
      deal: () => { for (let i = 0; i < 4; i++) swish(n() + i * .045, .24, 1500 + i * 250, 3900, .08); },
      tick: i => { chip(n(), .11, 2600 + Math.min(i, 20) * 60); const f = climb(i); osc('triangle', f, n(), .22, env(S, n(), .003, .22, .2)); osc('sine', f * 2, n(), .12, env(S, n(), .002, .09, .1)); },
      charm: i => { bell(climb(i) * 2, n(), .16); swish(n(), .07, 3000, 8000, .18); },
      slam: big => { const t = n(); osc('sine', 130, t, .45, env(S, t, .003, big ? .95 : .7, big ? .6 : .4), { bend: 34 }); hiss(t, .3, env(filter('lowpass', big ? 2600 : 1700, .8, S), t, .002, big ? .75 : .5, big ? .34 : .2)); hiss(t, .04, env(filter('highpass', 2500, 1, S), t, .001, .35, .04)); if (big) for (let i = 0; i < 9; i++) osc('sine', 260 + Math.random() * 500, t + .15 + i * .06, .09, env(S, t + .15 + i * .06, .01, .09, .08), { bend: 900 + Math.random() * 500 }); },
      ward: () => { const t = n(); for (const [f, v] of [[523, .13], [787, .11], [1244, .07], [1661, .05]]) osc('sine', f, t, .6, env(S, t, .004, v, .55)); swish(t, .13, 900, 3600, .16); },
      hurt: () => { const t = n(); osc('sawtooth', 170, t, .22, env(filter('lowpass', 700, 2, S), t, .003, .5, .22), { bend: 52 }); hiss(t, .15, env(filter('bandpass', 700, .8, S), t, .002, .6, .13)); osc('sine', 72, t, .3, env(S, t, .003, .6, .3), { bend: 32 }); },
      burn: () => { const t = n(); swish(t, .3, 400, 1900, .4); for (let i = 0; i < 9; i++) { const at = t + Math.random() * .4; hiss(at, .02, env(filter('highpass', 3000, 1, S), at, .001, .2, .02)); } },
      door: () => { const t = n(); osc('sawtooth', 64, t, .55, env(filter('bandpass', 340, 5, S), t, .1, .3, .5), { bend: 92 }); osc('sine', 78, t + .4, .7, env(S, t + .4, .004, .5, .7), { bend: 30 }); hiss(t + .4, .3, env(filter('lowpass', 800, 1, S), t + .4, .003, .4, .3)); },
      coin: () => { for (let i = 0; i < 6; i++) chip(n() + i * .055 + Math.random() * .02, .13, 2500 + Math.random() * 1300); bell(1568, n() + .3, .07, .4); },
      growl: f => { const t = n(); const l = filter('lowpass', 480, 4, env(S, t, .07, .3, .4)); l.frequency.setValueAtTime(260, t); l.frequency.linearRampToValueAtTime(900, t + .16); l.frequency.linearRampToValueAtTime(240, t + .5); for (const c of [-30, 0, 38]) osc('sawtooth', f, t, .5, l, { cents: c, bend: f * .7 }); },
      key: () => { for (const [i, d] of [[0, .05], [.11, .05], [.22, .14], [.43, .05], [.54, .14]]) { osc('square', 660, n() + i, d, hold(filter('bandpass', 900, 3, S), n() + i, .003, .12, d, .01)); } },
      win: () => [[62, 0], [66, .11], [69, .22], [74, .36], [69, .54], [74, .66]].forEach(([m, d], i) => play.trumpet(S, n() + d, m + 12, i === 5 ? .7 : .14, .35)),
      lose: () => [62, 61, 60, 57].forEach((m, i) => play.brass(S, n() + i * .34, m, i === 3 ? 1.4 : .3, .5)),
    };
    const under = filter('lowpass', 210, .5, gain(.05, music)), sea = ac.createBufferSource(); sea.buffer = noise; sea.loop = true; sea.playbackRate.value = .5; sea.connect(under); sea.start(); // the sea, always
    return { ac, music, sound, sfx, bar, stage: () => { const dry = gain(1, music), send = gain(.3, hall); dry.connect(send); return dry; } };
  }

  /* ---------- the conductor ---------- */
  let R, now = null, want = null, heat = 0;
  const live = f => { if (R && R.ac.state === 'running') f(); };
  function start(name, act) {
    if (now) { const g = now.out; g.gain.setTargetAtTime(.0001, R.ac.currentTime, .3); setTimeout(() => g.disconnect(), 3000); }
    const id = SONGS[name + act] ? name + act : name, song = SONGS[id];
    now = { id: name + act, song, out: R.stage(), n: 0, at: R.ac.currentTime + .25, shift: (song.shift || 0) + (name === 'boss' ? act * 2 : name === 'map' ? -act * 2 : 0) };
  }
  function conduct() {
    if (!R || R.ac.state !== 'running' || !want) return;
    if (!now || now.id !== want.name + want.act) start(want.name, want.act);
    if (now.at < R.ac.currentTime) now.at = R.ac.currentTime + .1; // the tab slept: carry on, do not catch up
    while (now.at < R.ac.currentTime + .4) now.at += R.bar(now.song, now.out, now.at, now.n++, heat, now.shift);
  }
  function volume(music, sound) { if (!R) return; R.music.gain.setTargetAtTime(music * MIX[0], R.ac.currentTime, .05); R.sound.gain.setTargetAtTime(sound * MIX[1], R.ac.currentTime, .05); }
  return {
    SONGS,
    // Browsers only allow sound after a click or key press.
    wake(music, sound) { if (R) { if (R.ac.state === 'suspended' && !document.hidden) R.ac.resume(); return; } R = rig(new AudioContext()); volume(music, sound); setInterval(conduct, 80); document.addEventListener('visibilitychange', () => document.hidden ? R.ac.suspend() : R.ac.resume()); },
    volume, song(name, act = 0, h = 0) { want = { name, act }; heat = h; },
    sfx: new Proxy({}, { get: (_, k) => (...a) => live(() => R.sfx[k]?.(...a)) }),
    // For testing: render a song or an effect to samples without playing it.
    async render(what, secs, { act = 0, heat = 0, args = [] } = {}) {
      const ac = new OfflineAudioContext(2, 44100 * secs, 44100), r = rig(ac), song = SONGS[what];
      if (song) { const o = r.stage(); for (let t = .05, n = 0; t < secs; n++) t += r.bar(song, o, t, n, heat, 0); } else r.sfx[what](...args);
      return ac.startRendering();
    },
  };
})();
if (typeof module !== 'undefined') module.exports = Sound;
