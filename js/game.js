"use strict";
/* Pulse Arena — 60-Second Reflex Rush
   Original booth game. No external assets: all art is Canvas-drawn,
   all sound is synthesized with WebAudio. Works offline after load. */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);
const els = {
  hud: $("hud"), score: $("hud-score"), combo: $("hud-combo"), time: $("hud-time"),
  timeFill: $("timebar-fill"), menu: $("screen-menu"), count: $("screen-count"),
  countNum: $("screen-count").querySelector("#count-num"), pause: $("screen-pause"),
  over: $("screen-over"), finalScore: $("final-score"), finalStats: $("final-stats"),
  menuBoard: $("menu-board"), overBoard: $("over-board"), attract: $("attract"),
  name: $("player-name"), saveBtn: $("btn-save-score"), muteBtn: $("btn-mute"),
};
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener("resize", resize); resize();

/* ---------------- utils / seeded daily ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const todayKey = new Date().toISOString().slice(0, 10);
/* Calibrated from real play: skilled human ~47k, casual bot ~7k.
   Tiered daily targets so beginners clear Bronze and pros chase Legend. */
const TIERS = [
  { name: "Bronze", icon: "🥉", pts: 6000 },
  { name: "Silver", icon: "🥈", pts: 15000 },
  { name: "Gold", icon: "🥇", pts: 28000 },
  { name: "Legend", icon: "👑", pts: 42000 },
];
const dailyTarget = TIERS[1].pts; // headline target = Silver
const RANKS = [
  { pts: 0, title: "Rookie" }, { pts: 6000, title: "Rising Pulse" },
  { pts: 15000, title: "Sharpshooter" }, { pts: 28000, title: "Arena Ace" },
  { pts: 38000, title: "Pulse Master" }, { pts: 45000, title: "Booth Legend" },
];
function rankFor(sc) { let r = RANKS[0], next = null; for (const x of RANKS) { if (sc >= x.pts) r = x; else { next = x; break; } } return { rank: r, next }; }
function tierFor(sc) { let t = null, next = TIERS[0]; for (const x of TIERS) { if (sc >= x.pts) t = x; else { next = x; break; } if (x === TIERS[TIERS.length-1]) next = null; } return { tier: t, next }; }

/* ---------------- leaderboard (local) ---------------- */
const BOARD_KEY = "pulseArenaBoard.v1";
function loadBoard() { try { return JSON.parse(localStorage.getItem(BOARD_KEY)) || []; } catch { return []; } }
function saveBoard(b) { try { localStorage.setItem(BOARD_KEY, JSON.stringify(b.slice(0, 8))); } catch {} }
function renderBoard(el, highlight) {
  const b = loadBoard();
  let html = `<h3>🏆 BOOTH BEST — BEAT ${b.length ? b[0].score.toLocaleString() : "THE BOARD"}</h3>`;
  html += `<div class="empty" style="margin-bottom:6px">🎯 Daily tiers: ` + TIERS.map(t=>`${t.icon} ${t.name} <b style="color:#ffd34d">${t.pts.toLocaleString()}</b>`).join(" · ") + `</div>`;
  if (!b.length) html += `<div class="empty">No scores yet — be the first legend of this booth.</div>`;
  else {
    html += "<ol>" + b.map((e, i) =>
      `<li class="${highlight === e ? "me" : ""}"><span>${["🥇","🥈","🥉"][i] || (i + 1) + "."} ${escapeHtml(e.name)}</span><b>${e.score.toLocaleString()}</b></li>`).join("") + "</ol>";
  }
  el.innerHTML = html;
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

/* ---------------- audio (procedural WebAudio) ---------------- */
let AC = null, muted = false;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
  if (AC && AC.state === "suspended") AC.resume();
  return AC;
}
function tone(freq, dur, type = "sine", vol = 0.18, slideTo = null, delay = 0) {
  if (muted) return; const ac = audio(); if (!ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  hit(combo) { const base = 520 + Math.min(combo, 24) * 28; tone(base, 0.12, "triangle", 0.22, base * 1.6); tone(base * 2, 0.07, "sine", 0.08); },
  gold() { [880, 1174, 1568, 2093].forEach((f, i) => tone(f, 0.16, "triangle", 0.2, null, i * 0.055)); },
  decoy() { tone(160, 0.28, "sawtooth", 0.2, 70); tone(110, 0.3, "square", 0.1, 55); },
  miss() { tone(300, 0.08, "sine", 0.06, 210); },
  near() { tone(700, 0.09, "sine", 0.1, 980); },
  count(final) { tone(final ? 1046 : 587, final ? 0.35 : 0.14, "triangle", 0.24); },
  milestone() { [659, 880, 1318].forEach((f, i) => tone(f, 0.14, "triangle", 0.18, null, i * 0.06)); },
  event() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, "triangle", 0.2, null, i * 0.08)); },
  over() { [784, 659, 523, 880, 1174].forEach((f, i) => tone(f, 0.3, "triangle", 0.2, null, i * 0.13)); },
};

/* ---------------- game state ---------------- */
const RUN_SECONDS = 60;
let state = "menu"; // menu | count | play | pause | over
let targets = [], particles = [], floaters = [], waves = [], stars = [];
let score = 0, combo = 0, bestCombo = 0, hits = 0, shots = 0, golds = 0, decoysHit = 0;
let timeLeft = RUN_SECONDS, spawnTimer = 0, elapsed = 0;
let shake = 0, hitStop = 0, flash = 0, flashColor = "56,182,255";
let banner = null; // {text, sub, t}
let eventsFired = {};
let pointer = { x: innerWidth / 2, y: innerHeight / 2, seen: false };
let cross = { x: innerWidth / 2, y: innerHeight / 2, kb: false };
let idleTime = 0, attract = false, attractTimer = 0, savedEntry = null;
let skill = 0.35, shield = false, chains = 0, tiersCrossed = {};
function adapt(hit, ageK) { // skill 0..1 rolling estimate, gentle
  const target = hit ? clamp(0.45 + ageK * 0.75, 0, 1) : 0.08;
  skill = clamp(skill + (target - skill) * 0.09, 0, 1);
}
let fps = 60, fpsAcc = 0, fpsN = 0, fpsTimer = 0;

for (let i = 0; i < 110; i++) stars.push({ x: Math.random(), y: Math.random(), s: rand(0.6, 2.4), v: rand(0.004, 0.02), tw: rand(0, 6.28) });

function multiplier() { return 1 + Math.min(4, Math.floor(combo / 8)); } // x1..x5
function phase() { // difficulty 0..1 across the run
  return clamp(elapsed / RUN_SECONDS, 0, 1);
}
function inGoldenRush() { return elapsed >= 28 && elapsed < 37; }
function inSuddenDeath() { return timeLeft <= 10 && state === "play"; }

function spawnTarget() {
  const p = phase();
  const rush = inGoldenRush();
  const roll = Math.random();
  let type = "pulse";
  if (rush) type = roll < 0.45 ? "gold" : roll < 0.55 ? "decoy" : "pulse";
  else if (roll < 0.08 + p * 0.05) type = "gold";
  else if (roll < 0.105 + p * 0.05 && !shield && elapsed > 8) type = "shield";
  else if (roll < 0.20 + p * 0.13 + skill * 0.05) type = "decoy";
  const margin = 90;
  const sizeK = 1.22 - skill * 0.42; // struggling players get bigger targets, pros smaller
  const r = (type === "gold" ? rand(30, 38) : type === "shield" ? rand(32, 40) : rand(38, 54) - p * 8) * sizeK;
  const mover = Math.random() < 0.16 + p * 0.30 + skill * 0.18; // moving targets ramp up
  targets.push({
    x: rand(margin, Math.max(margin + 1, W - margin)),
    y: rand(margin + 70, Math.max(margin + 71, H - margin)),
    r, type, born: elapsed,
    life: (type === "gold" ? rand(1.15, 1.5) : rand(2.1, 2.9) - p * 0.85) * (1.28 - skill * 0.45),
    wob: rand(0, 6.28), mover,
    vx: rand(-1, 1) * (mover ? rand(55, 115) * (0.7 + skill * 0.7) : 14 * (0.4 + p)),
    vy: rand(-1, 1) * (mover ? rand(40, 85) * (0.7 + skill * 0.7) : 10 * (0.4 + p)),
  });
}
function burst(x, y, color, n = 26, speed = 340) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, v = rand(speed * 0.25, speed);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.35, 0.8), t: 0, s: rand(2, 5.5), color });
  }
}
function floater(x, y, text, color = "#fff", size = 26) {
  floaters.push({ x, y, text, color, size, t: 0, life: 0.95 });
}
function showBanner(text, sub) { banner = { text, sub, t: 0 }; }

function resetRun() {
  targets = []; particles = []; floaters = []; waves = [];
  score = 0; combo = 0; bestCombo = 0; hits = 0; shots = 0; golds = 0; decoysHit = 0;
  timeLeft = RUN_SECONDS; elapsed = 0; spawnTimer = 0; shake = 0; hitStop = 0; flash = 0;
  eventsFired = {}; savedEntry = null; skill = 0.35; shield = false; chains = 0; tiersCrossed = {};
  els.saveBtn.disabled = false; els.saveBtn.textContent = "Save score";
  updateHud();
}
function showScreen(name) {
  els.menu.classList.toggle("hidden", name !== "menu");
  els.count.classList.toggle("hidden", name !== "count");
  els.pause.classList.toggle("hidden", name !== "pause");
  els.over.classList.toggle("hidden", name !== "over");
  els.hud.classList.toggle("hidden", !(name === "play" || name === "pause" || name === "count"));
}
function startCountdown() {
  audio(); resetRun(); attract = false; els.attract.classList.add("hidden"); idleTime = 0;
  state = "count"; showScreen("count");
  const seq = ["3", "2", "1", "GO!"];
  let i = 0;
  const step = () => {
    if (state !== "count") return;
    els.countNum.textContent = seq[i];
    els.countNum.style.animation = "none"; void els.countNum.offsetWidth; els.countNum.style.animation = "";
    sfx.count(i === seq.length - 1);
    i++;
    if (i < seq.length) setTimeout(step, i === seq.length ? 380 : 450);
    else setTimeout(() => { if (state === "count") { state = "play"; showScreen("play"); for (let k = 0; k < 5; k++) spawnTarget(); } }, 380);
  };
  step();
}
function endRun() {
  state = "over"; showScreen("over"); sfx.over();
  burst(W / 2, H / 3, "#ffd34d", 90, 520); burst(W / 2, H / 3, "#38b6ff", 70, 440);
  const acc = shots ? Math.round((hits / shots) * 100) : 0;
  const board = loadBoard();
  const rank = board.filter((e) => e.score > score).length + 1;
  const { rank: title, next: nextRank } = rankFor(score);
  const { tier, next: nextTier } = tierFor(score);
  els.finalStats.innerHTML =
    `<span style="font-size:1.35em">🏅 <b>${title.title}</b></span>` +
    (nextRank ? `<br><b>${(nextRank.pts - score).toLocaleString()} pts</b> to ${nextRank.title} — one more run?` : `<br>👑 Top rank. The booth is yours.`) +
    `<br>Best combo <b>x${1 + Math.min(4, Math.floor(bestCombo / 8))} · ${bestCombo} streak</b> · Accuracy <b>${acc}%</b> · Gold <b>${golds}</b> · ⚡ Chains <b>${chains}</b>` +
    `<br>${tier ? `${tier.icon} <b>Daily ${tier.name} cleared!</b>` : "🎯 No daily tier yet"}${nextTier ? ` · ${(nextTier.pts - score).toLocaleString()} pts to ${nextTier.icon} ${nextTier.name}` : " · all tiers cleared!"}` +
    `${board.length && rank === 1 ? "<br>👑 <b>NEW BOOTH BEST!</b>" : board.length ? `<br>That run ranks <b>#${rank}</b> on this booth board` : ""}`;
  // count-up animation
  const t0 = performance.now();
  const tick = (now) => {
    const k = clamp((now - t0) / 900, 0, 1);
    els.finalScore.textContent = Math.round(score * (1 - Math.pow(1 - k, 3))).toLocaleString();
    if (k < 1 && state === "over") requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  renderBoard(els.overBoard, null);
  setTimeout(() => { if (state === "over" && matchMedia("(pointer:fine)").matches) els.name.focus(); }, 350);
}
function pauseGame() { if (state === "play") { state = "pause"; showScreen("pause"); } }
function resumeGame() { if (state === "pause") { state = "play"; showScreen("play"); } }
function toMenu() {
  state = "menu"; targets = []; showScreen("menu");
  renderBoard(els.menuBoard, null); idleTime = 0;
}

/* ---------------- shooting ---------------- */
function shoot(x, y) {
  if (state !== "play") return;
  shots++;
  waves.push({ x, y, t: 0 });
  // topmost target under point wins
  let best = null, bestD = 1e9;
  for (const t of targets) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= t.r * 1.08 && d < bestD) { best = t; bestD = d; }
  }
  if (!best) {
    // near-miss feedback
    let near = null, nd = 1e9;
    for (const t of targets) { const d = Math.hypot(t.x - x, t.y - y); if (d < nd) { nd = d; near = t; } }
    if (near && nd <= near.r * 1.75) { floater(x, y - 18, "SO CLOSE!", "#9fd4ff", 20); sfx.near(); }
    else sfx.miss();
    adapt(false, 0);
    if (shield && combo >= 5) { shield = false; floater(x, y - 44, "🛡 STREAK SAVED!", "#7fe7ff", 24); sfx.milestone(); }
    else combo = 0;
    updateHud(); return;
  }
  targets = targets.filter((t) => t !== best);
  const age = elapsed - best.born;
  const speedBonus = Math.round(clamp(1 - age / best.life, 0, 1) * 60);
  const centerBonus = bestD < best.r * 0.35 ? 40 : 0;
  if (best.type === "decoy") {
    decoysHit++; adapt(false, 0);
    if (shield && combo >= 5) { shield = false; floater(best.x, best.y - 58, "🛡 STREAK SAVED!", "#7fe7ff", 24); }
    else combo = 0;
    score = Math.max(0, score - 150);
    burst(best.x, best.y, "#ff5d6c", 30, 380);
    floater(best.x, best.y - 30, "−150 DECOY!", "#ff5d6c", 30);
    shake = Math.max(shake, 9); flash = 0.35; flashColor = "255,60,80"; sfx.decoy();
  } else if (best.type === "shield") {
    hits++; shield = true; adapt(true, clamp(1 - age / best.life, 0, 1));
    burst(best.x, best.y, "#7fe7ff", 36, 380);
    floater(best.x, best.y - 34, "🛡 SHIELD ON!", "#7fe7ff", 30);
    floater(best.x, best.y + 8, "next mistake won't break your streak", "#dff6ff", 15);
    sfx.milestone();
  } else {
    hits++; combo++; bestCombo = Math.max(bestCombo, combo);
    adapt(true, clamp(1 - age / best.life, 0, 1));
    const mult = multiplier();
    const base = best.type === "gold" ? 300 : 100;
    const pts = (base + speedBonus + centerBonus) * mult * (inSuddenDeath() ? 2 : 1);
    score += pts;
    if (best.type === "gold") {
      golds++; burst(best.x, best.y, "#ffd34d", 46, 460); burst(best.x, best.y, "#fff3c4", 24, 300);
      floater(best.x, best.y - 34, `+${pts} GOLD!`, "#ffd34d", 34);
      hitStop = Math.max(hitStop, 0.045); shake = Math.max(shake, 4);
      flash = Math.max(flash, 0.22); flashColor = "255,200,60"; sfx.gold();
    } else {
      burst(best.x, best.y, "#38b6ff", 26, 340); burst(best.x, best.y, "#ffffff", 10, 220);
      floater(best.x, best.y - 30, `+${pts}`, centerBonus ? "#7fe7ff" : "#ffffff", centerBonus ? 30 : 25);
      if (centerBonus) floater(best.x, best.y + 26, "BULLSEYE", "#7fe7ff", 16);
      sfx.hit(combo);
    }
    // ⚡ chain lightning: gold (or every 12-streak) zaps the nearest pulse for bonus
    if (best.type === "gold" || combo % 12 === 0) {
      let prey = null, pd = 1e9;
      for (const t of targets) { if (t.type === "decoy") continue; const d = Math.hypot(t.x-best.x,t.y-best.y); if (d < pd) { pd = d; prey = t; } }
      if (prey && pd < 460) {
        targets = targets.filter(t => t !== prey); chains++;
        const bonus = 150 * multiplier() * (inSuddenDeath() ? 2 : 1); score += bonus;
        for (let i = 0; i <= 14; i++) particles.push({ x: best.x + (prey.x-best.x)*i/14 + rand(-9,9), y: best.y + (prey.y-best.y)*i/14 + rand(-9,9), vx: rand(-40,40), vy: rand(-40,40), life: 0.32, t: 0, s: rand(2.5,4.5), color: "#ffe97a" });
        burst(prey.x, prey.y, "#ffe97a", 30, 380);
        floater(prey.x, prey.y - 30, `⚡ CHAIN +${bonus}`, "#ffe97a", 28);
        tone(1400, 0.14, "sawtooth", 0.1, 300);
      }
    }
    if (combo > 0 && combo % 8 === 0) {
      showBanner(`COMBO x${mult}`, `${combo} streak — keep it alive!`);
      hitStop = Math.max(hitStop, 0.05); sfx.milestone();
      burst(W / 2, H * 0.32, "#ffd34d", 40, 420);
    }
  }
  for (const t of TIERS) if (score >= t.pts && !tiersCrossed[t.name]) { tiersCrossed[t.name] = 1; showBanner(`${t.icon} ${t.name.toUpperCase()} TIER!`, "Daily target cleared — keep pushing!"); sfx.event(); }
  updateHud();
}
function updateHud() {
  els.score.textContent = score.toLocaleString();
  const m = multiplier();
  const nt = tierFor(score).next;
  els.combo.textContent = (combo >= 3 ? `🔥 ${combo} streak · x${m}` : "") + (shield ? " · 🛡" : "") + (inSuddenDeath() ? " · 2× PTS" : "") + (nt ? ` · ${nt.icon} ${(nt.pts-score).toLocaleString()} to ${nt.name}` : " · 👑 ALL TIERS");
}

/* ---------------- update ---------------- */
function update(dt) {
  // background stars always drift
  for (const s of stars) { s.y += s.v * dt; s.tw += dt * 2; if (s.y > 1.02) { s.y = -0.02; s.x = Math.random(); } }
  // particles / floaters / waves always animate (menu juice too)
  for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy = p.vy * 0.92 + 260 * dt; }
  particles = particles.filter((p) => p.t < p.life);
  for (const f of floaters) { f.t += dt; f.y -= 62 * dt; }
  floaters = floaters.filter((f) => f.t < f.life);
  for (const w of waves) w.t += dt;
  waves = waves.filter((w) => w.t < 0.35);
  if (banner) { banner.t += dt; if (banner.t > 1.5) banner = null; }
  shake = Math.max(0, shake - dt * 42);
  flash = Math.max(0, flash - dt * 1.6);

  if (state === "menu") {
    idleTime += dt;
    if (idleTime > 14 && !attract) { attract = true; els.attract.classList.remove("hidden"); }
    if (attract) { // demo pulses popping themselves behind the menu
      attractTimer -= dt;
      if (attractTimer <= 0) {
        attractTimer = rand(0.5, 1.1);
        if (targets.length < 5) spawnTarget();
        if (targets.length && Math.random() < 0.75) {
          const t = targets[Math.floor(Math.random() * targets.length)];
          targets = targets.filter((x) => x !== t);
          burst(t.x, t.y, t.type === "gold" ? "#ffd34d" : t.type === "decoy" ? "#ff5d6c" : "#38b6ff", 24, 320);
          waves.push({ x: t.x, y: t.y, t: 0 });
        }
      }
      for (const t of targets) { t.x += t.vx * dt; t.y += t.vy * dt; }
      targets = targets.filter((t) => elapsed - t.born < t.life + 6);
    }
    return;
  }
  if (state !== "play") return;

  if (hitStop > 0) { hitStop -= dt; return; } // freeze-frame juice
  elapsed += dt; timeLeft = Math.max(0, RUN_SECONDS - elapsed);

  // scripted events
  if (elapsed >= 14 && !eventsFired.wave2) { eventsFired.wave2 = 1; showBanner("🌊 WAVE 2", "They move now. Stay sharp!"); }
  if (elapsed >= 44 && !eventsFired.wave3) { eventsFired.wave3 = 1; showBanner("🔥 FINAL STRETCH", "Decoys everywhere — trust your eyes!"); }
  if (elapsed >= 28 && !eventsFired.rush) { eventsFired.rush = 1; showBanner("✨ GOLDEN RUSH ✨", "Gold pulses everywhere — 9 seconds!"); sfx.event(); flash = 0.3; flashColor = "255,200,60"; }
  if (elapsed >= 37 && !eventsFired.rushEnd) { eventsFired.rushEnd = 1; showBanner("RUSH OVER", "Back to business."); }
  if (timeLeft <= 10 && !eventsFired.sudden) { eventsFired.sudden = 1; showBanner("⚡ SUDDEN DEATH ⚡", "Double points — everything is faster!"); sfx.event(); shake = Math.max(shake, 6); }
  if (timeLeft <= 5.05 && Math.ceil(timeLeft) !== eventsFired.lastTick) { eventsFired.lastTick = Math.ceil(timeLeft); if (timeLeft > 0) tone(880, 0.09, "triangle", 0.14); }

  // spawning: faster + denser as the run heats up
  spawnTimer -= dt;
  const p = phase();
  const interval = (inGoldenRush() ? 0.26 : 0.58 - p * 0.26 - skill * 0.10) * (inSuddenDeath() ? 0.72 : 1);
  const cap = 6 + Math.floor(p * 4) + (inGoldenRush() ? 4 : 0);
  if (spawnTimer <= 0 && targets.length < cap) { spawnTarget(); spawnTimer = interval * rand(0.7, 1.25); }

  for (const t of targets) {
    t.x += t.vx * dt; t.y += t.vy * dt;
    if (t.x < t.r || t.x > W - t.r) t.vx *= -1;
    if (t.y < t.r + 80 || t.y > H - t.r) t.vy *= -1;
    t.x = clamp(t.x, t.r, W - t.r); t.y = clamp(t.y, t.r + 80, H - t.r);
  }
  // expired pulses break the streak (decoys expiring is fine)
  const before = targets.length;
  targets = targets.filter((t) => {
    if (elapsed - t.born >= t.life) {
      if (t.type !== "decoy" && t.type !== "shield") { burst(t.x, t.y, "rgba(140,180,220,0.8)", 8, 130); adapt(false, 0); if (shield && combo >= 5) { shield = false; floater(t.x, t.y, "🛡 STREAK SAVED!", "#7fe7ff", 19); } else { if (combo >= 5) floater(t.x, t.y, "STREAK LOST", "#9fd4ff", 17); combo = 0; } }
      return false;
    }
    return true;
  });
  if (targets.length !== before) updateHud();

  els.time.textContent = timeLeft.toFixed(1);
  els.time.classList.toggle("low", timeLeft <= 10);
  els.timeFill.style.width = (timeLeft / RUN_SECONDS * 100) + "%";
  els.timeFill.classList.toggle("low", timeLeft <= 10);
  if (timeLeft <= 0) endRun();
}

/* ---------------- draw ---------------- */
function drawTarget(t, now) {
  const age = state === "menu" ? 0.4 : elapsed - t.born;
  const lifeK = state === "menu" ? 0.75 : clamp(1 - age / t.life, 0, 1);
  const pop = clamp(age / 0.16, 0, 1);
  const ease = 1 - Math.pow(1 - pop, 3);
  const wob = 1 + Math.sin(now / 160 + t.wob) * 0.045;
  const r = t.r * ease * wob;
  if (r <= 1) return;
  const colors = {
    pulse: { ring: "#38b6ff", core: "#ffffff", glow: "rgba(56,182,255,0.85)" },
    gold: { ring: "#ffb400", core: "#fff3c4", glow: "rgba(255,180,0,0.95)" },
    decoy: { ring: "#ff5d6c", core: "rgba(255,93,108,0.16)", glow: "rgba(255,93,108,0.8)" },
    shield: { ring: "#7fe7ff", core: "#dff6ff", glow: "rgba(127,231,255,0.95)" },
  }[t.type];
  ctx.save();
  ctx.shadowColor = colors.glow; ctx.shadowBlur = 26;
  ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, 6.283);
  ctx.fillStyle = t.type === "decoy" ? colors.core : "rgba(6,32,58,0.72)"; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = colors.ring; ctx.stroke();
  ctx.shadowBlur = 0;
  // shrinking life ring
  ctx.beginPath(); ctx.arc(t.x, t.y, r + 7, -Math.PI / 2, -Math.PI / 2 + lifeK * 6.283);
  ctx.lineWidth = 3.5; ctx.strokeStyle = lifeK < 0.3 ? "#ff5d6c" : "rgba(255,255,255,0.75)"; ctx.stroke();
  if (t.type === "decoy") {
    ctx.strokeStyle = "#ff5d6c"; ctx.lineWidth = 6; ctx.lineCap = "round";
    const k = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(t.x - k, t.y - k); ctx.lineTo(t.x + k, t.y + k);
    ctx.moveTo(t.x + k, t.y - k); ctx.lineTo(t.x - k, t.y + k);
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(t.x, t.y, r * (t.type === "gold" ? 0.42 : 0.36), 0, 6.283);
    ctx.fillStyle = colors.core; ctx.fill();
    if (t.type === "gold" || t.type === "shield") {
      ctx.fillStyle = t.type === "gold" ? "#8a5a00" : "#075a75"; ctx.font = `900 ${Math.round(r * 0.58)}px system-ui`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t.type === "gold" ? "★" : "🛡", t.x, t.y + 1);
    }
  }
  ctx.restore();
}
function draw(now) {
  ctx.save();
  if (shake > 0.2) ctx.translate(rand(-shake, shake), rand(-shake, shake));
  const g = ctx.createRadialGradient(W / 2, H * 0.38, 60, W / 2, H / 2, Math.max(W, H) * 0.85);
  const rush = state === "play" && inGoldenRush(), sudden = inSuddenDeath();
  g.addColorStop(0, rush ? "#2a1e04" : sudden ? "#1c0a18" : "#0a2c52");
  g.addColorStop(0.55, "#061a33"); g.addColorStop(1, "#020a16");
  ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
  // arena grid
  ctx.strokeStyle = "rgba(80,170,255,0.07)"; ctx.lineWidth = 1;
  const step = 64, off = (now / 90) % step;
  ctx.beginPath();
  for (let x = -step + off; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  for (const s of stars) {
    ctx.globalAlpha = 0.35 + Math.abs(Math.sin(s.tw)) * 0.6;
    ctx.fillStyle = "#bfe6ff";
    ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.s, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const t of targets) drawTarget(t, now);
  for (const w of waves) {
    ctx.beginPath(); ctx.arc(w.x, w.y, 12 + w.t * 190, 0, 6.283);
    ctx.strokeStyle = `rgba(127,231,255,${0.75 * (1 - w.t / 0.35)})`; ctx.lineWidth = 3; ctx.stroke();
  }
  for (const p of particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const f of floaters) {
    const k = f.t / f.life;
    ctx.globalAlpha = clamp(1 - k * k, 0, 1);
    ctx.font = `900 ${Math.round(f.size * (1 + (1 - k) * 0.15))}px system-ui`;
    ctx.fillStyle = f.color;
    ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 8;
    ctx.fillText(f.text, f.x, f.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  if (banner) {
    const k = banner.t / 1.5;
    const scale = banner.t < 0.18 ? 0.6 + (banner.t / 0.18) * 0.45 : 1.05 - clamp((banner.t - 0.18) / 1.3, 0, 1) * 0.05;
    ctx.save(); ctx.translate(W / 2, H * 0.3); ctx.scale(scale, scale);
    ctx.globalAlpha = k > 0.75 ? clamp(1 - (k - 0.75) / 0.25, 0, 1) : 1;
    ctx.font = `900 ${Math.round(clamp(W / 13, 34, 72))}px system-ui`;
    ctx.fillStyle = "#ffd34d"; ctx.shadowColor = "rgba(255,180,0,0.9)"; ctx.shadowBlur = 34;
    ctx.fillText(banner.text, 0, 0);
    ctx.shadowBlur = 0; ctx.font = `700 ${Math.round(clamp(W / 34, 15, 24))}px system-ui`;
    ctx.fillStyle = "#eaf6ff"; ctx.fillText(banner.sub || "", 0, clamp(W / 13, 34, 72) * 0.85);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (flash > 0.01) { ctx.fillStyle = `rgba(${flashColor},${flash * 0.5})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
  // crosshair
  if (state === "play" && (pointer.seen || cross.kb)) {
    const cx = cross.kb ? cross.x : pointer.x, cy = cross.kb ? cross.y : pointer.y;
    ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 2.5;
    ctx.shadowColor = "rgba(56,182,255,0.95)"; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 6.283); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 7, cy); ctx.moveTo(cx + 7, cy); ctx.lineTo(cx + 24, cy);
    ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 7); ctx.moveTo(cx, cy + 7); ctx.lineTo(cx, cy + 24);
    ctx.stroke(); ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

/* ---------------- main loop ---------------- */
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  fpsAcc += dt; fpsN++; fpsTimer += dt;
  if (fpsTimer >= 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; fpsTimer = 0; }
  update(dt); draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------------- input ---------------- */
canvas.addEventListener("pointermove", (e) => { pointer = { x: e.clientX, y: e.clientY, seen: true }; cross.kb = false; idleTime = 0; });
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault(); audio(); idleTime = 0;
  pointer = { x: e.clientX, y: e.clientY, seen: true }; cross.kb = false;
  if (state === "play") shoot(e.clientX, e.clientY);
  else if (state === "menu" && attract) startCountdown();
});
const keys = {};
window.addEventListener("keydown", (e) => {
  if (e.target === els.name) { if (e.key === "Enter") saveScore(); return; }
  keys[e.key] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  if (e.key === "m" || e.key === "M") toggleMute();
  if (e.key === "p" || e.key === "P" || e.key === "Escape") { state === "play" ? pauseGame() : resumeGame(); }
  if ((e.key === " " || e.key === "Enter") && state === "menu") startCountdown();
  else if ((e.key === " " || e.key === "Enter") && state === "over") startCountdown();
  else if (e.key === " " && state === "play") { cross.kb = true; shoot(cross.x, cross.y); }
  const stepKb = 46;
  if (e.key.startsWith("Arrow")) {
    cross.kb = true;
    if (e.key === "ArrowLeft") cross.x -= stepKb;
    if (e.key === "ArrowRight") cross.x += stepKb;
    if (e.key === "ArrowUp") cross.y -= stepKb;
    if (e.key === "ArrowDown") cross.y += stepKb;
    cross.x = clamp(cross.x, 10, W - 10); cross.y = clamp(cross.y, 10, H - 10);
  }
});
window.addEventListener("keyup", (e) => { keys[e.key] = false; });
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });

function toggleMute() {
  muted = !muted;
  els.muteBtn.textContent = muted ? "🔇" : "🔊";
}
function saveScore() {
  if (savedEntry || state !== "over") return;
  const name = (els.name.value || "").trim().slice(0, 12) || "PLAYER";
  savedEntry = { name, score, date: todayKey };
  const board = loadBoard(); board.push(savedEntry);
  board.sort((a, b) => b.score - a.score); saveBoard(board);
  els.saveBtn.disabled = true; els.saveBtn.textContent = "✓ Saved";
  renderBoard(els.overBoard, savedEntry);
  sfx.milestone();
}
$("btn-start").addEventListener("click", startCountdown);
$("btn-again").addEventListener("click", startCountdown);
$("btn-menu").addEventListener("click", toMenu);
$("btn-pause").addEventListener("click", pauseGame);
$("btn-resume").addEventListener("click", resumeGame);
$("btn-restart-pause").addEventListener("click", startCountdown);
$("btn-quit-pause").addEventListener("click", toMenu);
els.muteBtn.addEventListener("click", toggleMute);
els.saveBtn.addEventListener("click", saveScore);

renderBoard(els.menuBoard, null);
showScreen("menu");

/* test hooks (harmless in production, used by local QA screenshots) */
window.__pulse = {
  get state() { return state; }, get score() { return score; }, get fps() { return fps; },
  get targets() { return targets.map((t) => ({ x: t.x, y: t.y, r: t.r, type: t.type })); }, get skill() { return skill; }, get shield() { return shield; }, tiers: TIERS,
  start: startCountdown, shoot, setElapsed(s) { elapsed = s; timeLeft = Math.max(0, RUN_SECONDS - s); },
  spawn: spawnTarget, end: endRun, attractNow() { idleTime = 99; },
};
