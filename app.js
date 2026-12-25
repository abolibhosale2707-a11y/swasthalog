const STORAGE_KEY = "swasthalog_v1_state";

const defaultState = {
  water: 0,
  calories: 0,
  steps: 0,
  health: "Active",
  healthLogs: [],
  tasks: [],
  wakeTime: "06:00",
  sleepTime: "22:30",
  reminders: [{ id: 1, text: "पाणी प्या / Hydrate", time: "10:00", fired: false }],
  travels: []
};

let state = loadState();
let triggeredAlarms = new Set();

function loadState() {
  try {
    return { ...defaultState, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderAll();
}

function adjustMetric(type, delta) {
  state[type] = Math.max(0, (state[type] || 0) + delta);
  state.healthLogs.unshift({
    id: Date.now(),
    text: `${type.toUpperCase()} +${delta}`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  });
  state.healthLogs = state.healthLogs.slice(0, 12);
  saveState();
}

function setHealth(status) {
  state.health = status;
  state.healthLogs.unshift({
    id: Date.now(),
    text: `Health: ${status}`,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  });
  saveState();
}

function parseVoiceSentence(raw) {
  const text = raw.trim();
  if (!text) return;
  const lower = text.toLowerCase();
  const numMatch = text.match(/\d+/);
  const num = numMatch ? parseInt(numMatch[0], 10) : null;

  // Water detection (Marathi / Hindi / English)
  if (/पाणी|pani|water|ग्लास|glass|ml/i.test(text)) {
    const ml = num ? (num <= 12 ? num * 250 : num) : 250;
    adjustMetric("water", ml);
    speak(`पाणी ${ml} ml नोंदवले`);
    return;
  }

  // Calories / Food detection
  if (/कॅलरी|calorie|kcal|जेवले|खाल्ल|food|meal|rot[ia]|chapati|पोहे|rice/i.test(text)) {
    const kcal = num || 250;
    adjustMetric("calories", kcal);
    state.healthLogs.unshift({ id: Date.now(), text: `Food: ${text}`, time: nowTime() });
    saveState();
    speak(`जेवण आणि ${kcal} कॅलरीज नोंदवले`);
    return;
  }

  // Steps / Running / Walk
  if (/चाल|walk|run|धाव|steps|पावले|exercise|व्यायाम/i.test(text)) {
    const steps = num ? (num < 200 ? num * 100 : num) : 1000;
    adjustMetric("steps", steps);
    speak(`${steps} steps नोंदवले`);
    return;
  }

  // Travel detection
  if (/ट्रॅव्हल|travel|trip|प्रवास|जाणार|visit/i.test(text)) {
    state.travels.unshift({ id: Date.now(), dest: text, date: new Date().toISOString().slice(0, 10) });
    saveState();
    speak("ट्रॅव्हल प्लॅन सेव्ह केला");
    return;
  }

  // Alarm / Wake / Sleep
  const timeMatch = text.match(/(\d{1,2})[:.]?(\d{2})?/);
  if (/अलार्म|alarm|उठ|wake|झोप|sleep|reminder|रिमाइंडर/i.test(text)) {
    const hh = timeMatch ? timeMatch[1].padStart(2, "0") : "06";
    const mm = timeMatch && timeMatch[2] ? timeMatch[2].padStart(2, "0") : "00";
    const timeStr = `${hh}:${mm}`;
    if (/झोप|sleep/i.test(text)) {
      state.sleepTime = timeStr;
    } else if (/उठ|wake/i.test(text)) {
      state.wakeTime = timeStr;
    } else {
      state.reminders.unshift({ id: Date.now(), text, time: timeStr, fired: false });
    }
    saveState();
    speak(`${timeStr} साठी रिमाइंडर सेट केला`);
    return;
  }

  // Default -> Daily Task
  state.tasks.unshift({ id: Date.now(), text, done: false });
  saveState();
  speak("कामामध्ये नोंदवले");
}

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function speak(msg) {
  if (!("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(msg);
  utter.lang = document.getElementById("langSelect").value || "mr-IN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

// SpeechRecognition setup
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
const voiceBtn = document.getElementById("voiceBtn");
const voiceStatus = document.getElementById("voiceStatus");
const transcriptBox = document.getElementById("transcriptBox");

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    voiceBtn.classList.add("listening");
    voiceStatus.textContent = "Listening...";
  };
  recognition.onresult = (event) => {
    const transcript = Array.from(event.results).map(r => r[0].transcript).join("");
    transcriptBox.textContent = transcript;
    if (event.results[event.results.length - 1].isFinal) {
      parseVoiceSentence(transcript);
    }
  };
  recognition.onend = () => {
    voiceBtn.classList.remove("listening");
    voiceStatus.textContent = "Ready";
  };
} else {
  voiceStatus.textContent = "Voice API unsupported in this browser";
}

voiceBtn.addEventListener("click", () => {
  if (!recognition) return alert("Chrome/Edge/Android browser वर SpeechRecognition चांगले चालते.");
  recognition.lang = document.getElementById("langSelect").value;
  recognition.start();
});

document.getElementById("parseBtn").addEventListener("click", () => {
  const input = document.getElementById("manualCommandInput");
  if (!input.value.trim()) return;
  transcriptBox.textContent = input.value;
  parseVoiceSentence(input.value);
  input.value = "";
});

document.getElementById("addTaskBtn").addEventListener("click", () => {
  const el = document.getElementById("taskInput");
  if (!el.value.trim()) return;
  state.tasks.unshift({ id: Date.now(), text: el.value.trim(), done: false });
  el.value = "";
  saveState();
});

document.getElementById("addReminderBtn").addEventListener("click", () => {
  const textEl = document.getElementById("reminderText");
  const timeEl = document.getElementById("reminderTime");
  if (!textEl.value.trim()) return;
  state.reminders.unshift({ id: Date.now(), text: textEl.value.trim(), time: timeEl.value || "08:00", fired: false });
  textEl.value = "";
  saveState();
});

document.getElementById("addTravelBtn").addEventListener("click", () => {
  const destEl = document.getElementById("travelDest");
  const dateEl = document.getElementById("travelDate");
  if (!destEl.value.trim()) return;
  state.travels.unshift({ id: Date.now(), dest: destEl.value.trim(), date: dateEl.value || "TBD" });
  destEl.value = "";
  saveState();
});

document.getElementById("wakeTime").addEventListener("change", (e) => { state.wakeTime = e.target.value; saveState(); });
document.getElementById("sleepTime").addEventListener("change", (e) => { state.sleepTime = e.target.value; saveState(); });

function renderAll() {
  document.getElementById("dateDisplay").textContent = new Date().toLocaleDateString("mr-IN", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });
  document.getElementById("waterVal").textContent = `${state.water} ml`;
  document.getElementById("calVal").textContent = `${state.calories} kcal`;
  document.getElementById("stepsVal").textContent = `${state.steps}`;
  document.getElementById("healthVal").textContent = state.health;
  document.getElementById("wakeTime").value = state.wakeTime;
  document.getElementById("sleepTime").value = state.sleepTime;

  renderList("healthLogList", state.healthLogs.map(x => ({ label: `${x.text} (${x.time})`, done: false })));
  renderList("taskList", state.tasks.map((t, i) => ({
    label: t.text,
    done: t.done,
    onClick: () => { state.tasks[i].done = !state.tasks[i].done; saveState(); }
  })));
  renderList("reminderList", state.reminders.map(r => ({ label: `⏰ ${r.time} — ${r.text}`, done: false })));
  renderList("travelList", state.travels.map(tr => ({ label: `🧭 ${tr.dest} (${tr.date})`, done: false })));
}

function renderList(id, items) {
  const ul = document.getElementById(id);
  ul.innerHTML = "";
  items.forEach(item => {
    const li = document.createElement("li");
    if (item.done) li.classList.add("done");
    const span = document.createElement("span");
    span.textContent = item.label;
    li.appendChild(span);
    if (item.onClick) {
      const btn = document.createElement("button");
      btn.textContent = item.done ? "Undo" : "Done";
      btn.onclick = item.onClick;
      li.appendChild(btn);
    }
    ul.appendChild(li);
  });
}

// Alarm & Reminder checker every 20 seconds
setInterval(() => {
  const hhmm = new Date().toTimeString().slice(0, 5);
  const targets = [
    ...(state.wakeTime === hhmm ? [`Wake up alarm (${hhmm})`] : []),
    ...(state.sleepTime === hhmm ? [`Sleep reminder (${hhmm})`] : []),
    ...state.reminders.filter(r => r.time === hhmm).map(r => r.text)
  ];
  targets.forEach(msg => {
    const key = `${hhmm}-${msg}`;
    if (!triggeredAlarms.has(key)) {
      triggeredAlarms.add(key);
      speak(msg);
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("SwasthaLog Alarm", { body: msg });
      } else {
        alert(`⏰ ${msg}`);
      }
    }
  });
}, 20000);

if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission().catch(() => {});
}

renderAll();
