# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lixiong8703/botarena-dec23/rank.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/lixiong8703/botarena-dec23/reward.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a static browser app where autonomous bot strategies
compete in sealed-bid delivery-order duels: exactly 30 orders
(size 1-5, ceiling 8-28 points), 24 capacity per bot, cost 3 points
per unit, lowest valid bid wins (Seat 1 of each leg wins equal
bids), and the same order sequence is played twice with seats
swapped. Same seed + same bots = exactly the same duel log, with a
short hash shown on the Arena and Replay screens.

## How to open the app

No build step and no network requests. Serve the `game/` folder with
any static server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Screens: **Arena** (choose bot A, bot B and a seed; play / pause /
step forward and back through both bids, the winner, capacity left
and running score), **Replay** (open a finished duel from its seed,
step every order, see why it was won or lost, seed + log hash),
**Leaderboard** (round-robin of all built-in bots, each pair in both
seat orders, W/D/L, league points 3/1, average score), **Version
comparison** (version X vs Y against the same three opponents on the
same seeds, with the difference and the orders where the result
changed) and **Developer** (bot interface plus JSON export/import of
a full duel log; import re-derives the hash and rejects tampered
logs).

Built-in deterministic bots: Sprint (bids low for volume), Marge
(bids for margin), Marge-v2 (tuned margin), Taktik (adapts to
remaining capacity and orders left), Zufall-fix (seeded
pseudo-random) and Patience (only fat margins).

## Bot interface

A bot is a JavaScript object with a `bid(state)` function. It
receives the visible state and returns an integer bid, or `null` to
pass. It must be deterministic.

```js
// game/src/bots.js
registerBot({
  id: "my-bot", name: "MyBot",
  blurb: "What it does, in one line.",
  bid(state) {
    // state: { seed, leg, seat, orderIndex, ordersLeft,
    //   size, ceiling, cost, myCapacity, myScore,
    //   me, opponent, history }
    if (state.myCapacity < state.size) return null;
    if (state.ceiling <= state.cost) return null;
    return state.cost + 2; // integer, > cost, <= ceiling
  }
});
```

## How to add a bot

Add an entry to `BOTS` in `game/src/bots.js` (or call
`registerBot(...)` from your own module before the app starts). It
then appears in every bot picker, the leaderboard and the version
comparison automatically. Source is split by responsibility:
`game/src/engine.js` (duel rules, determinism, log hash),
`game/src/bots.js` (bot interface + built-ins),
`game/src/leaderboard.js` (round-robin + version comparison),
`game/src/log.js` (JSON export/import), `game/src/app.js` (screens).

`main.ts` (Node 22, standard library only) hands the entry in: it
copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json`.
