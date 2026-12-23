// Bot interface: a bot is { id, name, blurb, bid(state) } where
// bid(state) returns an integer bid or null to pass. state carries
// size, ceiling, cost, myCapacity, ordersLeft, leg, seat, rngSeed,
// history. Bots must be deterministic: same state, same bid.
import { hashSeed } from "./engine.js";

function clampBid(state, bid) {
  if (state.myCapacity < state.size) return null;
  if (state.ceiling <= state.cost) return null; // no bid above cost fits
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

export const BOTS = [
  {
    id: "sprint", name: "Sprint", blurb: "Bids cost+1 to win volume before capacity runs out.",
    bid: (s) => clampBid(s, s.cost + 1),
  },
  {
    id: "marge", name: "Marge", blurb: "Bids for margin: 75% of the way from cost to ceiling.",
    bid: (s) => clampBid(s, s.cost + Math.ceil((s.ceiling - s.cost) * 0.75)),
  },
  {
    id: "marge-v2", name: "Marge-v2", blurb: "Marge tuned: 90% margin (winning cheap leaves points behind), sharper late with idle capacity.",
    bid: (s) => {
      const late = s.ordersLeft <= 8 && s.myCapacity >= 10;
      return clampBid(s, s.cost + Math.ceil((s.ceiling - s.cost) * (late ? 0.35 : 0.9)));
    },
  },
  {
    id: "taktik", name: "Taktik", blurb: "Adapts to remaining capacity vs orders left; hoards capacity for fat orders.",
    bid: (s) => {
      const margin = s.ceiling - s.cost;
      const capacityPerOrder = s.myCapacity / Math.max(1, s.ordersLeft);
      if (margin <= 2) return null;
      if (capacityPerOrder > 1.6) return clampBid(s, s.cost + 2);       // plenty: win cheap
      if (capacityPerOrder < 0.55 && margin < 9) return null;           // scarce: wait
      if (s.ordersLeft <= 5 && s.myCapacity >= s.size) return clampBid(s, s.cost + 1); // spend it or lose it
      return clampBid(s, s.cost + Math.max(2, Math.ceil(margin * 0.45)));
    },
  },
  {
    id: "zufall-fix", name: "Zufall-fix", blurb: "Seeded pseudo-random bid in the valid range; fully replayable.",
    bid: (s) => {
      if (s.myCapacity < s.size || s.ceiling <= s.cost) return null;
      const r = hashSeed(s.rngSeed + ":zufall:" + s.leg + ":" + s.orderIndex) / 4294967296;
      return s.cost + 1 + Math.floor(r * (s.ceiling - s.cost));
    },
  },
  {
    id: "patience", name: "Patience", blurb: "Passes unless the margin is fat (>=10), then bids cost+3.",
    bid: (s) => (s.ceiling - s.cost >= 10 ? clampBid(s, s.cost + 3) : null),
  },
];

export function botById(id) {
  return BOTS.find(b => b.id === id) || BOTS[0];
}

// Add your own bot: push { id, name, blurb, bid(state){...} } here,
// or call registerBot() from your own module before the app starts.
export function registerBot(bot) {
  if (!bot || typeof bot.bid !== "function" || !bot.id) throw new Error("bot needs id and bid(state)");
  BOTS.push(bot);
  return bot;
}
