// Duel log export / import (JSON). Export is the full runDuel log;
// import validates it and re-derives the hash so a tampered or
// truncated log is caught before it is replayed.
import { duelLogHash } from "./engine.js";

export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLog(text) {
  let log;
  try { log = JSON.parse(text); } catch { throw new Error("not valid JSON"); }
  if (!log || log.game !== "BotArena") throw new Error("not a BotArena duel log");
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error("log must hold exactly 30 orders");
  if (!Array.isArray(log.events) || log.events.length !== 60) throw new Error("log must hold 60 events (30 orders x 2 legs)");
  if (typeof log.seed !== "string" || !log.botA || !log.botB) throw new Error("log missing seed/bots");
  const recomputed = duelLogHash(log);
  if (!log.hash || log.hash !== recomputed) {
    throw new Error("hash mismatch: log says " + log.hash + ", recomputed " + recomputed);
  }
  log.hash = recomputed;
  return log;
}
