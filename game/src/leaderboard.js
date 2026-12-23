// Round-robin leaderboard and version comparison, built on runDuel.
import { runDuel } from "./engine.js";
import { BOTS, botById } from "./bots.js";

export function roundRobinLeaderboard(seed) {
  const rows = new Map(BOTS.map(b => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  const duels = [];
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      // Each pair, both seat orders (A-vs-B and B-vs-A), same seed.
      for (const [a, b] of [[BOTS[i], BOTS[j]], [BOTS[j], BOTS[i]]]) {
        const log = runDuel(a, b, seed);
        duels.push(log);
        for (const bot of [a, b]) {
          const row = rows.get(bot.id);
          row.played++;
          row.scoreSum += log.totals[bot.id];
          if (log.winner === bot.id) { row.wins++; row.points += 3; }
          else if (log.winner === null) { row.draws++; row.points += 1; }
          else row.losses++;
        }
      }
    }
  }
  const table = [...rows.values()].map(r => ({ ...r, avgScore: r.scoreSum / r.played }));
  table.sort((x, y) => y.points - x.points || y.avgScore - x.avgScore || x.bot.name.localeCompare(y.bot.name));
  return { table, duels };
}

// Version comparison: X and Y face the same three opponents on the
// same seeds. Returns totals, the difference, and every order whose
// result for the focal bot changed between the X game and Y game.
export function compareVersions(idX, idY, seed) {
  const X = botById(idX), Y = botById(idY);
  const opponents = BOTS.filter(b => b.id !== idX && b.id !== idY).slice(0, 3);
  const seeds = [seed, String(Number(seed) + 1 || seed + "-2"), String(Number(seed) + 2 || seed + "-3")];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  const matches = [], changedOrders = [];
  for (const opp of opponents) {
    for (const s of seeds) {
      const logX = runDuel(X, opp, s);
      const logY = runDuel(Y, opp, s);
      totalX += logX.totals[X.id]; totalY += logY.totals[Y.id];
      if (logX.winner === X.id) winsX++;
      if (logY.winner === Y.id) winsY++;
      matches.push({ opponent: opp, seed: s, scoreX: logX.totals[X.id], scoreY: logY.totals[Y.id], oppVsX: logX.totals[opp.id], oppVsY: logY.totals[opp.id] });
      for (let k = 0; k < logX.events.length; k++) {
        const ex = logX.events[k], ey = logY.events[k];
        const focalX = ex.winner === X.id ? "won +" + ex.profit : (ex.winner ? "lost" : "nobody");
        const focalY = ey.winner === Y.id ? "won +" + ey.profit : (ey.winner ? "lost" : "nobody");
        if (focalX !== focalY) {
          changedOrders.push({
            opponent: opp.name, seed: s, leg: ex.leg, index: ex.index,
            size: ex.size, ceiling: ex.ceiling, resultX: focalX, resultY: focalY,
          });
        }
      }
    }
  }
  return { X, Y, opponents, seeds, matches, totalX, totalY, diff: totalY - totalX, winsX, winsY, changedOrders };
}
