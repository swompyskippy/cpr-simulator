const state = {
  started: false,
  phase: "assess",
  completed: new Set(),
  compressions: 0,
  compressionTimes: [],
  startedAt: 0,
  timerId: null,
  metronomeId: null,
  sound: true,
  aed: false,
};

const $ = (selector) => document.querySelector(selector);
const actions = {
  safe: { phase: "safe", title: "Check response", prompt: "Tap the shoulders and call the casualty’s name" },
  responsive: { phase: "breathing", title: "Check breathing", prompt: "Look for normal breathing for no more than 10 seconds" },
  breathing: { phase: "call", title: "Call for help", prompt: "Call emergency services and put the phone on speaker" },
  call: { phase: "cpr", title: "Begin CPR", prompt: "Place both hands on the chest and compress hard and fast" },
  aed: { phase: "aed", title: "Use the AED", prompt: "Expose the chest and follow the AED’s instructions" },
};

function setPhase(action) {
  const next = actions[action];
  state.completed.add(action);
  state.phase = next.phase;
  $(`[data-action="${action}"]`)?.classList.add("complete");

  const phaseTitle = $("#phaseTitle");
  const instruction = $("#phaseInstruction");
  const prompt = $("#promptText");

  phaseTitle.textContent = next.title;
  prompt.textContent = next.prompt;

  if (action === "safe") {
    instruction.textContent = "Check if the casualty responds by tapping their shoulders and speaking.";
  } else if (action === "responsive") {
    instruction.textContent = "No response. Look for normal breathing. Agonal gasps are not normal breathing.";
  } else if (action === "breathing") {
    instruction.textContent = "No normal breathing. Call emergency services immediately and put the call on speaker.";
  } else if (action === "call") {
    instruction.textContent = "Push firmly in the centre of the chest. Aim for 100–120 compressions per minute.";
  } else if (action === "aed") {
    instruction.textContent = "Follow the AED prompts. Keep hands off the casualty while it analyzes or shocks.";
  }

  if (action === "aed") {
    state.aed = true;
    instruction.textContent = "Keep compressions going while help is on the way. Stop only for AED analysis or a shock.";
  }
}

function startScenario() {
  state.started = true;
  state.startedAt = Date.now();
  $("#onboarding").classList.remove("open");
  state.timerId = setInterval(updateTimer, 250);
  updateTimer();
  $("#promptText").textContent = "Check the scene and the casualty";
}

function updateTimer() {
  const seconds = Math.floor((Date.now() - state.startedAt) / 1000);
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  $("#elapsedTime").textContent = `${minutes}:${remainder}`;
}

function compressionBeep() {
  if (!state.sound) return;
  try {
    const context = compressionBeep.context || new (window.AudioContext || window.webkitAudioContext)();
    compressionBeep.context = context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 160;
    gain.gain.setValueAtTime(0.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.035);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.04);
  } catch (_) {
    // Audio is optional.
  }
}

function calculateRate() {
  const now = Date.now();
  state.compressionTimes = state.compressionTimes.filter((time) => now - time < 5000);
  if (state.compressionTimes.length < 2) return null;
  const intervals = [];
  for (let i = 1; i < state.compressionTimes.length; i++) {
    intervals.push(state.compressionTimes[i] - state.compressionTimes[i - 1]);
  }
  const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return Math.round(60000 / average);
}

function addCompression() {
  if (!state.started || $("#completion").classList.contains("open")) return;
  if (!state.completed.has("call")) {
    $("#promptText").textContent = "Call emergency services before starting compressions";
    return;
  }

  state.compressions++;
  state.compressionTimes.push(Date.now());
  $("#compressionCount").textContent = state.compressions;

  const chest = $("#chestButton");
  chest.classList.add("compressing");
  window.setTimeout(() => chest.classList.remove("compressing"), 110);

  const rhythmBar = $("#rhythmBar");
  rhythmBar.classList.remove("tick");
  void rhythmBar.offsetWidth;
  rhythmBar.classList.add("tick");
  compressionBeep();

  const rate = calculateRate();
  if (rate) {
    $("#rateDisplay").textContent = `${rate} bpm`;
    $("#depthDisplay").textContent = rate >= 100 && rate <= 120 ? "good" : "check";
  }

  if (state.compressions % 30 === 0) {
    const quality = calculateQuality();
    $("#qualityScore").textContent = `${quality}%`;
  }

  if (state.compressions >= 240) {
    completeScenario();
  }
}

function calculateQuality() {
  const rate = calculateRate();
  let score = 60;
  if (rate && rate >= 100 && rate <= 120) score += 30;
  if (state.completed.has("aed")) score += 10;
  return Math.min(score, 100);
}

function completeScenario() {
  if ($("#completion").classList.contains("open")) return;
  clearInterval(state.timerId);
  const score = calculateQuality();
  const recovered = score >= 90;
  $("#outcomeVisual").dataset.outcome = recovered ? "recovery" : "loss";
  $("#recoveryScene").hidden = !recovered;
  $("#lossScene").hidden = recovered;
  $("#completeTitle").textContent = recovered
    ? "They’re recovering in hospital"
    : "Despite your efforts, they could not be revived";
  $("#finalScore").textContent = `${score}%`;
  $("#completeSummary").textContent = recovered
    ? `In this simulation, your response score of ${score}% met the scenario’s recovery threshold. The patient has regained signs of life and is recovering in hospital.`
    : `In this simulation, your response score was ${score}%. The emergency team was unable to revive the patient. Keep learning: real outcomes depend on many factors, and CPR is always worth attempting.`;
  $("#completion").classList.add("open");
}

function resetScenario() {
  clearInterval(state.timerId);
  state.started = false;
  state.phase = "assess";
  state.completed = new Set();
  state.compressions = 0;
  state.compressionTimes = [];
  state.aed = false;
  $("#completion").classList.remove("open");
  $("#onboarding").classList.add("open");
  $("#elapsedTime").textContent = "00:00";
  $("#compressionCount").textContent = "0";
  $("#qualityScore").textContent = "--";
  $("#depthDisplay").textContent = "--";
  $("#rateDisplay").textContent = "-- bpm";
  $("#phaseTitle").textContent = "Assess";
  $("#phaseInstruction").textContent = "Make sure the area is safe, then check for responsiveness.";
  $("#promptText").textContent = "Check the scene and the casualty";
  document.querySelectorAll(".action").forEach((button) => button.classList.remove("complete", "primary"));
  document.querySelector('[data-action="safe"]')?.classList.add("primary");
}

document.querySelectorAll(".action").forEach((button) => {
  button.addEventListener("click", () => setPhase(button.dataset.action));
});

$("#chestButton").addEventListener("click", addCompression);
$("#startButton").addEventListener("click", startScenario);
$("#againButton").addEventListener("click", resetScenario);
$("#resetButton").addEventListener("click", resetScenario);

$("#soundToggle").addEventListener("click", () => {
  state.sound = !state.sound;
  $("#soundIcon").textContent = state.sound ? "♪" : "×";
  $("#soundToggle").setAttribute("aria-label", state.sound ? "Mute sound" : "Enable sound");
});

document.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    addCompression();
  }
});
