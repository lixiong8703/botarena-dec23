// BotArena UI: Arena (live duel), Replay, Leaderboard, Version
// comparison and Developer screens, all driven by the real engine.
import { runDuel, START_CAPACITY } from "./engine.js";
import { BOTS, botById } from "./bots.js";
import { roundRobinLeaderboard, compareVersions } from "./leaderboard.js";
import { exportDuelLog, importDuelLog } from "./log.js";

const app = document.getElementById("app");
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("shot") || "arena",
  botA: "taktik", botB: "marge", seed: params.get("seed") || "42",
  step: Number(params.get("step") || 8), playing: false, timer: null,
  replaySeed: params.get("seed") || "42", replayA: "taktik", replayB: "marge",
  replayStep: Number(params.get("step") || 38), imported: null,
  cmpX: "marge", cmpY: "marge-v2",
};
if (!["arena", "replay", "leaderboard", "compare", "developer"].includes(state.screen)) state.screen = "arena";

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => BOTS.map(b => `<option value="${b.id}"${b.id === sel ? " selected" : ""}>${esc(b.name)}</option>`).join("");

function hashBar(log) {
  return `<div class="hashbar"><span class="lbl">Seed</span><span class="seed">${esc(log.seed)}</span>
    <span class="lbl">Duel-log hash</span><span class="hash">${log.hash}</span>
    <span class="lbl">${esc(botById(log.botA).name)} vs ${esc(botById(log.botB).name)}</span></div>`;
}

function duelView(log, step) {
  const e = log.events[Math.max(0, Math.min(59, step))];
  const seat1 = botById(e.seat1), seat2 = botById(e.seat2);
  const card = (bot, bid, valid) => `
    <div class="botcard${e.winner === bot.id ? " win" : ""}">
      <h2>${esc(bot.name)} ${e.winner === bot.id ? "🏆" : ""}</h2><div class="blurb">${esc(bot.blurb)}</div>
      <div class="score">${e.totalAfter[bot.id]} <small>pts total</small></div>
      <div class="bid">sealed bid <b>${bid === null ? "PASS" : bid}</b>${bid !== null && !valid ? " <span style='color:#ff8a8a'>(invalid)</span>" : ""}</div>
      <div class="capbar"><div class="capfill" style="width:${(e.capacityAfter[bot.id] / START_CAPACITY) * 100}%"></div></div>
      <div class="caplab">capacity left ${e.capacityAfter[bot.id]} / ${START_CAPACITY} · leg score ${e.legScoreAfter[bot.id]}</div>
    </div>`;
  return `${hashBar(log)}
  <div class="versus">${card(seat1, e.bidSeat1, e.validSeat1)}
    <div class="ordercard"><div class="sub">LEG ${e.leg} ${e.leg === 2 ? "(seats swapped)" : ""} · ORDER ${e.index + 1} / 30</div>
      <div class="big">${e.size} units</div>
      <div class="sub">ceiling ${e.ceiling} pts · cost ${e.cost} pts</div>
      <div class="sub">${e.winner ? esc(botById(e.winner).name) + " wins, +" + e.profit + " pts" : "nobody wins it"}</div></div>
    ${card(seat2, e.bidSeat2, e.validSeat2)}</div>
  <div class="why">Why: ${esc(e.why)}${e.winner ? " · profit = bid − cost = +" + e.profit : ""}</div>
  <div class="progress"><div style="width:${((step + 1) / 60) * 100}%"></div></div>
  <div class="note">Step ${step + 1} / 60 (30 orders × 2 legs) · Seat 1 wins equal bids · capacity resets to 24 for leg 2</div>`;
}

function renderArena() {
  const log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  app.innerHTML = `<h1>Arena — live duel</h1>
  <div class="controls">
    <label>Bot A<select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B<select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed<input id="seed" value="${esc(state.seed)}" size="8"></label>
    <button class="act" id="new">New duel</button>
    <button class="ghost" id="back">◀ Step back</button>
    <button class="act" id="play">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="ghost" id="fwd">Step forward ▶</button>
    <input type="range" id="scrub" min="0" max="59" value="${state.step}">
  </div>${duelView(log, state.step)}`;
  const rerender = () => renderArena();
  document.getElementById("botA").onchange = (ev) => { state.botA = ev.target.value; if (state.botB === state.botA) state.botB = BOTS.find(b => b.id !== state.botA).id; state.step = 0; rerender(); };
  document.getElementById("botB").onchange = (ev) => { state.botB = ev.target.value; if (state.botA === state.botB) state.botA = BOTS.find(b => b.id !== state.botB).id; state.step = 0; rerender(); };
  document.getElementById("new").onclick = () => { state.seed = document.getElementById("seed").value || "42"; state.step = 0; rerender(); };
  document.getElementById("back").onclick = () => { state.step = Math.max(0, state.step - 1); rerender(); };
  document.getElementById("fwd").onclick = () => { state.step = Math.min(59, state.step + 1); rerender(); };
  document.getElementById("scrub").oninput = (ev) => { state.step = Number(ev.target.value); rerender(); };
  document.getElementById("play").onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      if (state.step >= 59) { state.playing = false; clearInterval(state.timer); }
      else state.step++;
      if (state.screen === "arena") renderArena();
    }, 900);
    rerender();
  };
}

function renderReplay() {
  const log = state.imported || runDuel(botById(state.replayA), botById(state.replayB), state.replaySeed);
  app.innerHTML = `<h1>Replay — step through a finished duel</h1>
  <div class="controls">
    <label>Bot A<select id="rA">${botOptions(state.replayA)}</select></label>
    <label>Bot B<select id="rB">${botOptions(state.replayB)}</select></label>
    <label>Seed<input id="rSeed" value="${esc(state.replaySeed)}" size="8"></label>
    <button class="act" id="rOpen">Open replay from seed</button>
    <button class="ghost" id="rBack">◀ Back</button>
    <button class="ghost" id="rFwd">Forward ▶</button>
    <input type="range" id="rScrub" min="0" max="59" value="${state.replayStep}">
  </div>
  ${state.imported ? '<div class="why">Imported log — hash verified on import.</div>' : ""}
  ${duelView(log, state.replayStep)}
  <p class="note">Determinism check: re-open this seed any time — the hash above is identical, because the same seed and bots always produce the same duel log.</p>`;
  document.getElementById("rOpen").onclick = () => {
    state.replayA = document.getElementById("rA").value;
    state.replayB = document.getElementById("rB").value;
    if (state.replayA === state.replayB) state.replayB = BOTS.find(b => b.id !== state.replayA).id;
    state.replaySeed = document.getElementById("rSeed").value || "42";
    state.imported = null; state.replayStep = 0; renderReplay();
  };
  document.getElementById("rBack").onclick = () => { state.replayStep = Math.max(0, state.replayStep - 1); renderReplay(); };
  document.getElementById("rFwd").onclick = () => { state.replayStep = Math.min(59, state.replayStep + 1); renderReplay(); };
  document.getElementById("rScrub").oninput = (ev) => { state.replayStep = Number(ev.target.value); renderReplay(); };
}

function renderLeaderboard() {
  const { table } = roundRobinLeaderboard(state.seed);
  app.innerHTML = `<h1>Leaderboard — round-robin, every pair both seat orders (seed ${esc(state.seed)})</h1>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts (3/1)</th><th>Avg score</th><th>Style</th></tr>
  ${table.map((r, i) => `<tr class="${i === 0 ? "top" : ""}"><td>${i + 1}</td><td><b>${esc(r.bot.name)}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td><td class="note">${esc(r.bot.blurb)}</td></tr>`).join("")}
  </table><p class="note">${BOTS.length} built-in bots · ${table[0].played} duels each · each duel is 30 orders played twice with seats swapped.</p>`;
}

function renderCompare() {
  const c = compareVersions(state.cmpX, state.cmpY, state.seed);
  app.innerHTML = `<h1>Version comparison — same opponents, same seeds</h1>
  <div class="controls">
    <label>Version X<select id="cmpX">${botOptions(state.cmpX)}</select></label>
    <label>Version Y<select id="cmpY">${botOptions(state.cmpY)}</select></label>
    <label>Base seed<input id="cmpSeed" value="${esc(state.seed)}" size="8"></label>
    <button class="act" id="cmpRun">Compare</button>
  </div>
  <div class="hashbar"><span class="lbl">${esc(c.X.name)} total</span><span class="seed">${c.totalX}</span>
  <span class="lbl">${esc(c.Y.name)} total</span><span class="seed">${c.totalY}</span>
  <span class="lbl">Difference (Y − X)</span><span class="hash">${c.diff >= 0 ? "+" : ""}${c.diff}</span>
  <span class="lbl">duel wins X ${c.winsX} · Y ${c.winsY} of ${c.matches.length}</span></div>
  <table class="compact"><tr><th>Opponent</th><th>Seed</th><th>${esc(c.X.name)} score</th><th>${esc(c.Y.name)} score</th><th>Opponent vs X</th><th>Opponent vs Y</th></tr>
  ${c.matches.map(m => `<tr><td>${esc(m.opponent.name)}</td><td>${esc(m.seed)}</td><td>${m.scoreX}</td><td>${m.scoreY}</td><td>${m.oppVsX}</td><td>${m.oppVsY}</td></tr>`).join("")}</table>
  <h1 style="margin-top:12px;font-size:24px">Orders where the result changed (${c.changedOrders.length})</h1>
  <div class="changed"><table class="compact"><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size / ceiling</th><th>${esc(c.X.name)}</th><th>${esc(c.Y.name)}</th></tr>
  ${c.changedOrders.map(o => `<tr><td>${esc(o.opponent)}</td><td>${esc(o.seed)}</td><td>${o.leg}</td><td>${o.index + 1}</td><td>${o.size} / ${o.ceiling}</td><td>${esc(o.resultX)}</td><td>${esc(o.resultY)}</td></tr>`).join("")}
  </table></div>`;
  document.getElementById("cmpRun").onclick = () => {
    state.cmpX = document.getElementById("cmpX").value;
    state.cmpY = document.getElementById("cmpY").value;
    if (state.cmpX === state.cmpY) state.cmpY = BOTS.find(b => b.id !== state.cmpX).id;
    state.seed = document.getElementById("cmpSeed").value || "42";
    renderCompare();
  };
}

function renderDeveloper() {
  const log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  app.innerHTML = `<h1>Developer — bot interface &amp; duel-log JSON</h1>
  <div class="grid2"><div>
  <p class="note">A bot is a JavaScript object with a <b>bid(state)</b> function. It receives the visible state and returns an integer bid, or <b>null</b> to pass. It must be deterministic.</p>
  <pre>// src/bots.js — add yours with registerBot()
registerBot({
  id: "my-bot", name: "MyBot",
  blurb: "What it does, in one line.",
  bid(state) {
    // state: { rngSeed, leg, seat, orderIndex, ordersLeft,
    //   size, ceiling, cost, myCapacity, myScore,
    //   me, opponent, history }
    if (state.myCapacity &lt; state.size) return null;
    if (state.ceiling &lt;= state.cost) return null;
    return state.cost + 2; // integer, &gt; cost, &lt;= ceiling
  }
});</pre>
  <p class="note">Built-ins: ${BOTS.map(b => "<b>" + esc(b.name) + "</b> — " + esc(b.blurb)).join("<br>")}</p>
  </div><div>
  <p class="note">Export the full duel log (${esc(botById(log.botA).name)} vs ${esc(botById(log.botB).name)}, seed ${esc(log.seed)}, hash ${log.hash}), or paste a log to import and replay it. Import re-derives the hash and rejects tampered logs.</p>
  <textarea id="logText" placeholder="Duel log JSON"></textarea>
  <div class="controls" style="margin-top:10px">
    <button class="act" id="exportBtn">Export duel log JSON</button>
    <button class="ghost" id="importBtn">Import &amp; replay</button>
    <span id="logMsg" class="note"></span>
  </div></div></div>`;
  document.getElementById("exportBtn").onclick = () => {
    document.getElementById("logText").value = exportDuelLog(log);
    document.getElementById("logMsg").textContent = "Exported " + log.events.length + " events, hash " + log.hash;
  };
  document.getElementById("importBtn").onclick = () => {
    try {
      state.imported = importDuelLog(document.getElementById("logText").value);
      state.replayStep = 0; show("replay");
    } catch (err) {
      document.getElementById("logMsg").textContent = "Import failed: " + err.message;
    }
  };
}

function show(screen) {
  state.screen = screen;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.screen === screen));
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard, compare: renderCompare, developer: renderDeveloper })[screen]();
}
document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => show(b.dataset.screen));
show(state.screen);
