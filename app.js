const phrases = [
  { text: "MIDNIGHT CIRCUIT", title: "字母巡航", line: "穿过云层，锁定下一枚字母目标。" },
  { text: "KEEP THE SIGNAL ALIVE", title: "信号航线", line: "保持节奏，让引擎持续发光。" },
  { text: "RUN FASTER THAN STATIC", title: "静电追逐", line: "杂讯正在逼近，别让连击断掉。" },
  { text: "PIXELS REMEMBER EVERYTHING", title: "记忆回廊", line: "旧终端记得你的名字和最高分。" },
  { text: "SYNTHWAVE NEVER SLEEPS", title: "合成浪潮", line: "午夜之后，真正的节拍才刚刚开始。" },
  { text: "HOLD THE LINE", title: "边界协议", line: "别松手，最后一段代码就在前方。" },
  { text: "NEON HEARTS BEAT IN TIME", title: "霓虹心跳", line: "跟上节拍，让整条街为你闪烁。" },
  { text: "NO PAUSE IN THE AFTERGLOW", title: "余晖之后", line: "旅程还没有结束，下一关正在加载。" },
  { text: "QUEST COMPLETE", title: "终端核心", line: "抵达核心，刷新自己的纪录。" }
];

const $ = (id) => document.getElementById(id);
const state = {
  mode: "rush", running: false, paused: false, phraseIndex: 0, input: "", score: 0, combo: 0,
  correct: 0, mistakes: 0, typedChars: 0, lives: 6, timeLeft: 60, startedAt: 0, timerId: null,
  best: Number(localStorage.getItem("keyquest-best") || 0), voice: true,
  dailySeed: new Date().toISOString().slice(0, 10)
};
let audioContext;
let musicTimer = null;
let musicStep = 0;
let musicGain;

function activePhrase() { return phrases[state.phraseIndex % phrases.length]; }
function pad(value, length = 6) { return String(Math.max(0, Math.round(value))).padStart(length, "0"); }
function speak(text) {
  if (!state.voice || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US"; utterance.rate = 1.05; utterance.pitch = .9;
  window.speechSynthesis.speak(utterance);
}
function tone(freq, duration = .08, type = "square") {
  if (!state.voice) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioContext ||= new AudioContext();
  const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain();
  oscillator.type = type; oscillator.frequency.value = freq;
  gain.gain.setValueAtTime(.045, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
  oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
}
function startMusic() {
  if (!state.voice || musicTimer) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioContext ||= new AudioContext();
  if (audioContext.state === "suspended") audioContext.resume();
  musicGain ||= audioContext.createGain();
  musicGain.connect(audioContext.destination); musicGain.gain.setTargetAtTime(.018, audioContext.currentTime, .08);
  const melody = [220, 277.18, 329.63, 415.3, 329.63, 277.18, 246.94, 329.63];
  const bass = [110, 110, 123.47, 123.47, 98, 98, 123.47, 123.47];
  const tick = () => {
    const now = audioContext.currentTime; const index = musicStep % melody.length;
    const lead = audioContext.createOscillator(); const leadGain = audioContext.createGain(); lead.type = "triangle"; lead.frequency.value = melody[index];
    leadGain.gain.setValueAtTime(.001, now); leadGain.gain.linearRampToValueAtTime(.026, now + .025); leadGain.gain.exponentialRampToValueAtTime(.001, now + .28); lead.connect(leadGain); leadGain.connect(musicGain); lead.start(now); lead.stop(now + .3);
    if (index % 2 === 0) { const low = audioContext.createOscillator(); const lowGain = audioContext.createGain(); low.type = "sine"; low.frequency.value = bass[index]; lowGain.gain.setValueAtTime(.001, now); lowGain.gain.linearRampToValueAtTime(.018, now + .02); lowGain.gain.exponentialRampToValueAtTime(.001, now + .42); low.connect(lowGain); lowGain.connect(musicGain); low.start(now); low.stop(now + .45); }
    musicStep += 1;
  };
  tick(); musicTimer = setInterval(tick, 420);
}
function stopMusic() {
  clearInterval(musicTimer); musicTimer = null;
  if (musicGain && audioContext) musicGain.gain.setTargetAtTime(.001, audioContext.currentTime, .08);
}
function announce(message, toneColor = "") {
  $("gameMessage").textContent = message;
  if (toneColor) $("gameMessage").style.color = toneColor;
}

function renderTarget() {
  const phrase = activePhrase().text; const typed = state.input;
  let line = ""; let stream = ""; let visibleIndex = 0;
  [...phrase].forEach((char, index) => {
    const typedChar = typed[index]; const status = typedChar === undefined ? (index === typed.length ? "current" : "rest") : (typedChar === char ? "typed" : "wrong");
    line += char === " " ? `<span class="space-token" aria-hidden="true">&nbsp;</span>` : `<span class="${status}">${char}</span>`;
    if (char === " ") { stream += `<span class="space-gap" style="--x:${Math.round(Math.sin(visibleIndex * .87) * 78)};--y:${visibleIndex * 17};"></span>`; return; }
    const x = Math.round(Math.sin(visibleIndex * .89) * 76); const y = Math.round(visibleIndex * 17); const r = Math.round(Math.sin(visibleIndex * 1.3) * 7);
    stream += `<span class="letter-token ${status}" style="--x:${x};--y:${y};--r:${r}deg">${char}</span>`; visibleIndex += 1;
  });
  $("targetLine").innerHTML = line; $("letterStream").innerHTML = stream;
  $("progressText").textContent = state.running ? `${state.input.length} / ${phrase.length} 字符` : "输入敌机头顶的字母锁定目标";
  $("stageNumber").textContent = String(state.phraseIndex % phrases.length + 1).padStart(2, "0");
}
function renderStats() {
  $("score").textContent = pad(state.score); $("combo").textContent = `x${String(state.combo).padStart(2, "0")}`; $("comboReadout").textContent = `x${String(state.combo).padStart(2, "0")}`;
  const elapsed = state.startedAt ? Math.max(1, (Date.now() - state.startedAt) / 60000) : 1; const total = state.correct + state.mistakes;
  $("wpm").textContent = pad(state.typedChars / 5 / elapsed, 3); $("accuracy").textContent = `${total ? Math.round(state.correct / total * 100) : 100}%`;
  $("streakFill").style.width = `${Math.min(100, (state.combo % 5) * 20)}%`; $("hearts").textContent = "♥".repeat(state.lives) + "♡".repeat(6 - state.lives); $("lifeLabel").textContent = `${state.lives} / 6`;
}
function renderTimer() {
  const seconds = state.mode === "endless" ? "∞" : Math.max(0, state.timeLeft).toFixed(1); $("timer").textContent = seconds;
  $("timerBar").style.width = state.mode === "rush" ? `${Math.max(0, state.timeLeft) / 60 * 100}%` : `${Math.min(100, state.input.length / activePhrase().text.length * 100)}%`;
  $("progressFill").style.width = state.mode === "rush" ? `${Math.max(0, state.timeLeft) / 60 * 100}%` : `${Math.min(100, state.input.length / activePhrase().text.length * 100)}%`;
}
function renderAll() { renderTarget(); renderStats(); renderTimer(); }

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode-tab").forEach((tab) => { const selected = tab.dataset.mode === mode; tab.classList.toggle("active", selected); tab.setAttribute("aria-selected", selected); });
  const labels = { rush: ["MISSION TIME", "字母巡航"], endless: ["ENDLESS ROUTE", "无尽巡航"], daily: ["TODAY'S ROUTE", "今日航线"] };
  $("runLabel").textContent = labels[mode][0]; $("missionTitle").textContent = labels[mode][1];
  state.phraseIndex = mode === "daily" ? [...state.dailySeed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % phrases.length : 0;
  resetRun();
}
function startTimer() {
  clearInterval(state.timerId); state.timerId = setInterval(() => { if (state.mode === "rush") { state.timeLeft -= .1; if (state.timeLeft <= 0) finishRun(); renderTimer(); } }, 100);
}
function startRun() {
  state.running = true; state.paused = false; state.startedAt = Date.now(); state.timeLeft = state.mode === "rush" ? 60 : 0; state.input = ""; state.score = 0; state.combo = 0; state.correct = 0; state.mistakes = 0; state.typedChars = 0; state.lives = 6;
  $("arena").classList.add("running"); $("startButtonText").textContent = "暂停巡航"; $("startButton").querySelector(".button-icon").textContent = "Ⅱ"; $("pauseButton").textContent = "Ⅱ"; $("pauseButton").setAttribute("aria-label", "暂停任务"); $("inputPrompt").textContent = "蓝牙键盘已接管输入 / ESC 暂停"; $("inputPrompt").classList.add("active"); announce("航线锁定，开始追击", "var(--white)"); renderAll(); speak(activePhrase().text); $("app").focus(); startMusic(); startTimer();
}
function stopRun() {
  clearInterval(state.timerId); state.timerId = null; state.running = false; state.paused = true; $("arena").classList.remove("running"); stopMusic(); $("startButtonText").textContent = "继续巡航"; $("startButton").querySelector(".button-icon").textContent = "▶"; $("pauseButton").textContent = "▶"; $("pauseButton").setAttribute("aria-label", "继续任务"); $("inputPrompt").textContent = "航线暂停 / 点击继续"; $("inputPrompt").classList.remove("active"); announce("引擎待机");
}
function resumeRun() { state.running = true; state.paused = false; state.startedAt = Date.now(); $("arena").classList.add("running"); $("startButtonText").textContent = "暂停巡航"; $("startButton").querySelector(".button-icon").textContent = "Ⅱ"; $("pauseButton").textContent = "Ⅱ"; $("pauseButton").setAttribute("aria-label", "暂停任务"); $("inputPrompt").textContent = "蓝牙键盘已接管输入 / ESC 暂停"; $("inputPrompt").classList.add("active"); announce("继续追击", "var(--white)"); startMusic(); startTimer(); $("app").focus(); }
function finishRun() {
  clearInterval(state.timerId); state.timerId = null; state.running = false; state.paused = false; $("arena").classList.remove("running"); stopMusic(); state.best = Math.max(state.best, state.score); localStorage.setItem("keyquest-best", state.best);
  $("startButtonText").textContent = "再飞一圈"; $("startButton").querySelector(".button-icon").textContent = "↻"; $("pauseButton").textContent = "↻"; announce(`本次得分 ${pad(state.score)}，航线完成`, "var(--yellow)"); tone(220, .15); setTimeout(() => tone(440, .18), 90); renderAll();
}
function resetRun() {
  clearInterval(state.timerId); state.timerId = null; state.running = false; state.paused = false; stopMusic(); $("arena").classList.remove("running"); state.input = ""; state.score = 0; state.combo = 0; state.correct = 0; state.mistakes = 0; state.typedChars = 0; state.lives = 6; state.timeLeft = state.mode === "rush" ? 60 : 0;
  $("startButtonText").textContent = "开始巡航"; $("startButton").querySelector(".button-icon").textContent = "▶"; $("pauseButton").textContent = "Ⅱ"; $("pauseButton").setAttribute("aria-label", "暂停任务"); $("inputPrompt").textContent = "点击场景后，使用蓝牙键盘输入字母"; $("inputPrompt").classList.remove("active"); announce(activePhrase().line); renderAll();
}
function completePhrase() {
  const phrase = activePhrase().text; const bonus = 100 + state.combo * 25; state.score += phrase.length * 10 + bonus; state.combo += 1; state.phraseIndex += 1; state.input = "";
  announce(state.combo % 5 === 0 ? "超频奖励 / 继续保持" : "目标锁定 / 下一组字母接近", state.combo % 5 === 0 ? "var(--yellow)" : "var(--white)"); tone(state.combo >= 5 ? 880 : 660, .12); speak(activePhrase().text); renderAll();
}
function handleKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Escape" && state.running) { stopRun(); renderAll(); return; }
  if (!state.running || event.key.length !== 1) return;
  event.preventDefault(); const expected = activePhrase().text[state.input.length]; const key = event.key.toUpperCase();
  if (key === expected) { state.input += key; state.correct += 1; state.typedChars += 1; tone(340 + (state.input.length % 4) * 40, .035); if (state.input.length === activePhrase().text.length) completePhrase(); }
  else { state.mistakes += 1; state.combo = 0; state.lives = Math.max(0, state.lives - 1); state.score = Math.max(0, state.score - 15); announce("偏离航线 / 重新锁定", "var(--yellow)"); tone(120, .1, "sawtooth"); if (state.lives === 0) finishRun(); }
  renderAll();
}

document.addEventListener("keydown", handleKey);
$("startButton").addEventListener("click", () => state.running ? stopRun() : state.paused ? resumeRun() : startRun());
$("pauseButton").addEventListener("click", () => state.running ? stopRun() : state.paused ? resumeRun() : startRun());
$("arena").addEventListener("click", () => $("app").focus());
document.querySelectorAll(".mode-tab").forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.mode)));
function openInstall() { $("installModal").hidden = false; $("closeInstall").focus(); }
function closeInstall() { $("installModal").hidden = true; $("installButton").focus(); }
$("installButton").addEventListener("click", openInstall); $("installHint").addEventListener("click", openInstall); $("closeInstall").addEventListener("click", closeInstall); $("installModal").addEventListener("click", (event) => { if (event.target === $("installModal")) closeInstall(); });
$("soundButton").addEventListener("click", () => { state.voice = !state.voice; $("soundIcon").textContent = state.voice ? "♫" : "×"; $("soundButton").setAttribute("aria-label", state.voice ? "关闭配音与音效" : "开启配音与音效"); if (state.voice && state.running) startMusic(); else stopMusic(); if (!state.voice && window.speechSynthesis) window.speechSynthesis.cancel(); announce(state.voice ? "配音与背景音乐已开启" : "声音已关闭", "var(--yellow)"); });
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
setMode("rush");
