// Every word of the plot. No rules here: what a choice does lives in engine.js under the same scene id.
// A line can be a string, or one string per character.
const Story = {
  CAST: { ada: 'Ada Marsh, wireless operator', tom: 'Tom Ferris, third class', harbour: 'The Harbourmaster', widow: 'Iris', fathom: 'The House' },
  TRUTHS: { name: 'His name', message: 'Her message', lamp: 'Her lamp' },

  SCENES: {
    wake: { who: 'ada', title: '2:14 a.m., again',
      lines: G => [
        !G.past.runs ? 'The liner Meridian went down in 1936 with every table still running. The brass telegraph on the landing starts tapping before you have finished coughing.'
          : G.past.fold ? 'The telegraph is quiet for a long time before it taps. The stair is cleaner than you remember. Fewer portraits.'
          : G.past.wins ? 'You walked out of here once. The telegraph taps as if you never had.'
          : 'You wake at the top of the grand stair. The telegraph is already tapping.',
        !G.past.runs ? '“This is Ada Marsh in the wireless room. You are dead, or near enough. So am I. Do not sit down at any table you can avoid.”'
          : G.past.fold ? '“You laid it down. I saw the lights go up through the water, hundreds of them. Then I woke here, and so did you. There must be someone still on the books.”'
          : G.past.wins ? '“They let you leave because you were winning. Nobody else gets up when you do. Did you know that?”'
          : `“${G.past.killer ? G.past.killer + ' this time' : 'Back again'}. I have been keeping count. I will not tell you the number.”`,
        { gambler: '“There are three decks below. At the bottom is the game you would not leave. You are Jack Vane, and you were holding the best hand of your life.”',
          stoker: '“There are three decks below. At the bottom is the man who gave you your orders. You are Nell Pike, and you heard the hull go before anyone.”',
          warden: '“There are three decks below. At the bottom is whoever is wearing your keys. You are Orrin Cade, and you locked the lower gates.”' },
      ], choices: [{ t: 'Go down', d: 'Something is in your coat pocket' }] },

    passenger: { who: 'tom', title: 'Lifeboat Nine',
      lines: () => [
        'One lifeboat is still on its davits. A young man sits in it, upright, with his hands on his knees and his collar done up for church.',
        { gambler: '“You won my place in this boat. Pair of nines. I laughed, because I thought you would hand it back after.”',
          stoker: '“You came up past us with coal on your face. I asked if something was wrong. You said to go back to bed.”',
          warden: '“I was on the other side of your gate. You could not look at me, so you looked at the lock.”' },
        '“I do not want it back. I only want one person on this ship to say my name.”',
      ], choices: [
        { t: 'Tom Ferris', d: 'Remember him. Lose 8 max HP', say: 'He shuts his eyes. “There,” he says. Something of yours goes over the side with him, and you find you can spare it.' },
        { t: 'Ask what he has in his pockets', d: 'Gain 45 gold', say: 'He turns them out for you, politely, the way he did the first time.' }] },

    ledger: { who: 'harbour', title: 'The Ledger',
      lines: () => [
        'The Harbourmaster sits down heavily on his own anchor. Without the coat done up there is not much of him. He opens a ledger as wide as a door.',
        '“I was the captain. A man offered me a great deal of money to let him finish the hand before I rang the bell. It was only going to be the one hand.”',
        '“Eleven hundred and six names. Yours is the one in red.”',
      ], choices: [
        { t: 'Sign for the debt', d: 'Take a rare charm. The House will have 10% more HP', say: 'The ink is cold. Three decks down, something that was not quite sure of you becomes sure.' },
        { t: 'Tear your page out', d: 'Remove up to 2 cards', say: '' }] },

    wireless: { who: 'ada', title: 'The Wireless Room',
      lines: () => [
        'She is smaller than her voice. The headset has grown into her hair like coral. Her hand never stops moving on the key.',
        '“I sent the distress at 2:14. The ice was at 1:31. Forty-three minutes. Everyone asks what I was doing.”',
        { gambler: '“I was waiting for the captain, and the captain was waiting for you. The whole message is still on the wire. It is not kind.”',
          stoker: '“I was waiting for someone below to say it was bad. You knew. The whole message is still on the wire. It is not kind.”',
          warden: '“I was told the gates were open and there was no hurry. The whole message is still on the wire. It is not kind.”' },
      ], choices: [
        { t: 'Listen to all of it', d: 'Remember her message. Lose 15 HP', say: 'It takes forty-three minutes. She holds your sleeve the whole way through. “Now two of us know,” she says.' },
        { t: 'Ask her to send something for you', d: 'Your two most-played hands gain a level', say: 'She taps out your cards to the empty sea, one by one. She does not look up again.' }] },

    lamp: { who: 'widow', title: 'Iris',
      lines: () => [
        'The candles gutter out. Under the veil is a face you have been careful not to picture.',
        { gambler: '“You kissed me and said one more hand, Jack. I thought, I will keep the lamp lit so he can find the door.”',
          stoker: '“You told me it was only the pumps, Nell. I thought, I will keep the lamp lit so she can find the stairs.”',
          warden: '“You said you would come back and unlock it, Orrin. I thought, I will keep the lamp lit so he can find the key.”' },
        '“I am so tired of holding it.”',
      ], choices: [
        { t: 'Take the lamp from her', d: 'Remember her lamp. Lose 40 gold, or 10 HP if you cannot pay', say: 'It weighs nothing. She folds her hands as if they were new. “Go on, then,” she says. “I will be behind you.”' },
        { t: 'Take the ring from her finger', d: 'Gain a rare charm, or 60 gold if you are full', say: 'She lets you. She has seen you do it before.' }] },

    offer: { who: 'fathom', title: 'An Offer',
      lines: G => [
        'All the portraits on this deck are of you. The mouths move together.',
        '“You are tired. I am not. Sit out the rest and I will make you comfortable. I only ask that you be a little less trouble.”',
        G.truths.length >= 2 ? '“You have been talking to the passengers.” The mouths stop smiling, one after another. “That is against the rules of the house.”' : '“Nobody down here will miss you. You have not even asked their names.”',
      ], choices: [
        { t: 'Accept its comfort', d: 'Heal fully. The House starts with 12 Rage', say: 'It is warm, and it lasts exactly as long as it takes to notice the price.' },
        { t: 'Turn the portraits to the wall', d: 'Your most-played hand gains 2 levels', say: 'It takes a while. By the last one your hands have stopped shaking.' }] },

    table: { who: 'fathom', title: 'The Last Hand',
      lines: G => [
        'The great eye lowers until it is level with yours. The wheel slows. The ball drops, and does not bounce.',
        '“You win,” says the House. “You always could. That was never what kept you here.”',
        G.truths.length >= 3 ? 'There are people standing behind your chair. Tom Ferris. Ada Marsh. Iris, with her hands free. Behind them, all the way up the stair, eleven hundred more.'
          : 'The cards are in your hand and they are the best you have ever held. Behind your chair there is only the sound of water.',
      ], choices: [
        { t: 'Take your winnings and walk', d: 'Leave the ship' },
        { t: 'Take the dealer’s seat', d: 'Somebody has to run the table' },
        { t: 'Fold', d: 'Lay down the winning hand', locked: 'Nobody here trusts you to. Remember a name, a message and a lamp' }] },
  },

  ENDINGS: {
    walk: { n: 'The Winner', t: 'You take the stairs two at a time and come up into grey morning with your pockets full. You live a long while. You never learn to like the sound of cards. And one night, at 2:14, a telegraph starts tapping in a room where there is no telegraph.' },
    sit: { n: 'The House', t: 'The chair is still warm. You put on the visor. The rules come to you the way a tune does. Far above, someone wakes on the grand stair, coughing up seawater, and you find you have already begun to shuffle.' },
    fold: { n: 'The Fold', t: 'You lay it face down and push it across the felt. For the first time in ninety years the House has nothing to say. Then the lights go up through the water, hundreds of them, like lamps being carried by people who know the way. The last one waits for you.' },
  },
  LOSS: ['The water closes, the lamps come up, and somewhere above a chair scrapes back.', 'Your name goes back in the book, under all the other times it is written there.', 'Somebody sweeps your cards off the felt. Somebody deals again.'],

  // open: first meeting, then every later run. half: when it changes tactics. end: as it falls.
  BARKS: {
    harbour: { open: ['“Nobody leaves the dock with unpaid chips.”', '“You again. I have started a second book.”'], half: '“Bell’s rung. Too late now, isn’t it? It was always too late.”', end: '“Forty-three minutes. God forgive me.”' },
    widow: { open: ['“You said one more hand. I have kept the lamp lit since.”', '“You came back. You always come back this far.”'], half: '“Then we will both sit in the dark.”', end: '“...is that you?”' },
    fathom: { open: ['“You have played this hand before. You have never once folded.”', '“Sit. I have kept your chair exactly as you left it.”'], half: '“ALL IN, THEN.”', end: '“Well played. Again.”' },
    figure: { open: ['“I went in first. I saw what was down here before any of you.”'] },
    chandel: { open: ['The crystals chime. It sounds a little like applause.'] },
    pit: { open: ['“Management would like a word about your luck.”'] },
  },
  LORE: {
    crab: 'It moved into the hull through a porthole and took the porthole with it.', gull: 'It followed the ship down for the scraps and never found the way back up.', jelly: 'The bulbs from the promenade had to go somewhere.', hand: 'Still hauling on a rope that rotted ninety years ago.',
    figure: 'Carved to look forward. The crack appeared the night of the ice.', harbour: 'He was the captain. He took a bribe to let a card game finish.', eel: 'Four miles of ship’s cable, grown restless.', angler: 'It keeps the parlour just bright enough to be inviting.',
    mimic: 'Never claimed. Always hungry. Someone packed it in a hurry.', bellman: 'Ring once for service. Ring twice and it comes whether you like it or not.', chandel: 'It watched every dance. Now it leads.', widow: 'Iris. She kept a lamp lit so that you could find the door.',
    dealer: 'He takes a small cut of everything, including the air.', diver: 'He came down in 1951 to rob the place. The fish are his now, or he is theirs.', squid: 'It has read every card in the room by touch.', shark: 'He lent the third class their fares. He is still collecting.', pit: 'Seven eyes for the tables, and two for you.', fathom: 'A game nobody would leave, for long enough that it learned to want things.',
  },
};
if (typeof module !== 'undefined') module.exports = Story;
