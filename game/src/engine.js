// BotArena engine: sealed-bid delivery orders, deterministic duels.
// Rules: 30 orders (size 1-5, ceiling 8-28), 24 capacity per bot per
// playing, cost 3/unit, bid integer > cost and <= ceiling with enough
// capacity, lowest valid bid wins, equal bids -> fixed seat priority
// (Seat 1 of the leg), winner earns bid - cost. The same order
// sequence is played twice with seats swapped; higher total wins.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  let a = hashSeed(seed) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rng = makeRng("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21); // 8..28
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function bidProblem(bid, order, capacity) {
  if (bid === null || bid === undefined || bid === "pass") return "passed";
  if (!Number.isInteger(bid)) return "not an integer bid";
  if (capacity < order.size) return "not enough capacity";
  if (bid <= order.cost) return "bid not above cost " + order.cost;
  if (bid > order.ceiling) return "bid above ceiling " + order.ceiling;
  return null;
}

function visibleState(bot, opp, order, leg, seat, capacity, score, history, seed) {
  // What a bot may see: order size, price ceiling, its own remaining
  // capacity (plus public history of already-revealed orders).
  return {
    rngSeed: hashSeed(seed + ":" + bot.id), leg, seat,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    myCapacity: capacity,
    myScore: score,
    me: bot.id,
    opponent: opp.id,
    history,
  };
}

function playLeg(botSeat1, botSeat2, orders, leg, seed, totals) {
  const cap = { [botSeat1.id]: START_CAPACITY, [botSeat2.id]: START_CAPACITY };
  const legScore = { [botSeat1.id]: 0, [botSeat2.id]: 0 };
  const history = [];
  const events = [];
  for (const order of orders) {
    const state1 = visibleState(botSeat1, botSeat2, order, leg, 1, cap[botSeat1.id], totals[botSeat1.id] + legScore[botSeat1.id], history.slice(), seed);
    const state2 = visibleState(botSeat2, botSeat1, order, leg, 2, cap[botSeat2.id], totals[botSeat2.id] + legScore[botSeat2.id], history.slice(), seed);
    const bid1 = botSeat1.bid(state1);
    const bid2 = botSeat2.bid(state2);
    const problem1 = bidProblem(bid1, order, cap[botSeat1.id]);
    const problem2 = bidProblem(bid2, order, cap[botSeat2.id]);
    let winner = null, profit = 0, why = "";
    if (!problem1 && !problem2) {
      if (bid1 < bid2) { winner = botSeat1; why = botSeat1.name + " bid lower (" + bid1 + " < " + bid2 + ")"; }
      else if (bid2 < bid1) { winner = botSeat2; why = botSeat2.name + " bid lower (" + bid2 + " < " + bid1 + ")"; }
      else { winner = botSeat1; why = "equal bids " + bid1 + " — Seat 1 priority decides for " + botSeat1.name; }
    } else if (!problem1) {
      winner = botSeat1; why = "only valid bid: " + botSeat2.name + " " + problem2;
    } else if (!problem2) {
      winner = botSeat2; why = "only valid bid: " + botSeat1.name + " " + problem1;
    } else {
      why = "no valid bid (" + botSeat1.name + " " + problem1 + "; " + botSeat2.name + " " + problem2 + ") — order goes to nobody";
    }
    if (winner) {
      const winningBid = winner === botSeat1 ? bid1 : bid2;
      profit = winningBid - order.cost;
      cap[winner.id] -= order.size;
      legScore[winner.id] += profit;
    }
    const event = {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seat1: botSeat1.id, seat2: botSeat2.id,
      bidSeat1: bid1 ?? null, bidSeat2: bid2 ?? null,
      validSeat1: !problem1, validSeat2: !problem2,
      winner: winner ? winner.id : null, profit, why,
      capacityAfter: { ...cap },
      legScoreAfter: { ...legScore },
    };
    events.push(event);
    history.push({ leg, index: order.index, size: order.size, ceiling: order.ceiling, bidSeat1: event.bidSeat1, bidSeat2: event.bidSeat2, winner: event.winner, profit: event.profit });
  }
  return { events, legScore };
}

export function runDuel(botA, botB, seed) {
  if (botA.id === botB.id) throw new Error("a duel needs two different bots");
  const orders = generateOrders(seed);
  const totals = { [botA.id]: 0, [botB.id]: 0 };
  // Leg 1: A in Seat 1. Leg 2: same orders, seats swapped, capacity reset.
  const leg1 = playLeg(botA, botB, orders, 1, seed, totals);
  totals[botA.id] += leg1.legScore[botA.id];
  totals[botB.id] += leg1.legScore[botB.id];
  const leg2 = playLeg(botB, botA, orders, 2, seed, totals);
  totals[botA.id] += leg2.legScore[botA.id];
  totals[botB.id] += leg2.legScore[botB.id];
  const events = [...leg1.events, ...leg2.events];
  // Running total after every event, for step-through screens.
  const running = { [botA.id]: 0, [botB.id]: 0 };
  for (const e of events) {
    if (e.winner) running[e.winner] += e.profit;
    e.totalAfter = { ...running };
  }
  const log = {
    game: "BotArena", version: 1, seed: String(seed),
    botA: botA.id, botB: botB.id,
    seatPriority: "Seat 1 of each leg wins equal bids",
    orders, events,
    legScores: [leg1.legScore, leg2.legScore],
    totals,
    winner: totals[botA.id] === totals[botB.id] ? null
      : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id),
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const core = JSON.stringify({
    seed: log.seed, botA: log.botA, botB: log.botB, orders: log.orders,
    events: log.events.map(e => [e.leg, e.index, e.size, e.ceiling, e.bidSeat1, e.bidSeat2, e.winner, e.profit, e.why]),
    totals: log.totals, winner: log.winner,
  });
  let h1 = hashSeed(core), h2 = hashSeed(core.split("").reverse().join(""));
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).slice(0, 12);
}
