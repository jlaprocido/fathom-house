<div align="center">

# Fathom House

**A poker roguelike deckbuilder set in the casino of a sunken liner.**

![JavaScript](https://img.shields.io/badge/JavaScript-no_dependencies-dba545)
![Runs in the browser](https://img.shields.io/badge/runs_in-the_browser-12323a)

[Play](https://jameslaprocido.com/fathom-house/) · [How it plays](#how-it-plays) · [Run it locally](#run-it-locally) · [Development](#development)

![A boss fight against the Lantern Widow, one hand into a called chain, about to break her with Three of a Kind](docs/images/fight.png)

</div>

## Why

- **Hands are moves, and turns are combos.** A Pair guards, a Straight sweeps, a Full House hammers. Chain them from small to large and each one multiplies the next.
- **Nothing is hidden.** Foes show their next move, what breaks them and the rule that makes them dangerous, and the preview uses the same code as the real play.
- **Somebody remembers.** Three characters, each with their own part in the sinking, and three endings that depend on what you chose to do about it.
- **Nothing to install.** Plain HTML, CSS and JavaScript. It also runs from a double-clicked file, offline.

## How it plays

| | |
|---|---|
| **Chain** | Play as many hands as your cards allow. Each one that ranks above the last raises the multiplier and draws 2 cards. |
| **Break** | Every foe shows what breaks it: a hand, or cards to score. A broken foe loses its turn and takes double damage. It also shows a suit it resists that turn. |
| **Call** | Bet on a chain of 3 or 4 before you start. Make it for double or triple, miss it and your chain pays nothing extra. |
| **Explore** | Three decks of branching rooms: fights, elites, shops, rests, events and a boss on each. |
| **Build** | 31 charms that trigger left to right, 8 fusions between them, 6 card marks, levels for every hand type, and a deck you can add to, copy from or thin out. |
| **Survive** | 18 foes, each with its own rule. The luggage eats your cards, the shark shrugs you off until you win a bet, the angler wants your highest card, the jellyfish stings you for every hand that touches it. |
| **Remember** | Seven story scenes, eleven events and three endings. Choices cost something now and change the last fight. |
| **Return** | Three characters, two of them unlockable, and 8 extra depths of difficulty. |

![The map, with branching paths leading to the boss](docs/images/map.png)

**Keys:** `1` to `9` and `0` pick cards, `Enter` plays, `D` discards, `E` ends the turn, `S` sorts. Animation speed, motion and sound are in the menu.

### Keeping your progress

Runs save automatically in the browser's local storage, and clearing site data erases them. To back up or move your progress, open **Progress key** on the title screen or in the menu and copy the key. It holds your unlocks, records and current run. Paste it into the game on any device to carry on. Loading a key never lowers your records.

A key is a snapshot, so copy a new one after you play more. There is no account and nothing is sent to a server.

### Motion

The game follows your system's reduced-motion setting until you choose otherwise with the **Motion** button on the title screen or in the menu.

## Run it locally

```bash
git clone https://github.com/jlaprocido/fathom-house.git
```

Open `index.html` in a browser. There is no build step.

## Development

```
engine.js     Rules and content. No DOM, and the run state is plain JSON.
story.js      Every scene, line of dialogue and ending.
creatures.js  The cast, drawn and animated live on canvas.
scene.js      The three rooms, painted once and lit every frame.
ui.js         Screens, input, sound and saving.
fx.js         Opening, transitions and effects. Never changes the run.
key.js        Progress keys: makes, checks and merges them. No DOM.
sound.js      The score and every effect, synthesised live. No audio files.
style.css     Styles.
test.js       Rule checks, plus a bot that plays full runs.
```

With [Node.js](https://nodejs.org) installed:

```bash
node test.js        # rule checks, then 12 bot runs in each of four setups, and every ending
node test.js 100    # more runs, for balance work
```

The bot checks that no run gets stuck, no card is lost or duplicated, the preview always matches the result, and the state survives a save and reload at every step. The script also tests that progress keys survive a round trip and that damaged or unsafe ones are refused. It prints win rates, fight lengths and causes of death.
