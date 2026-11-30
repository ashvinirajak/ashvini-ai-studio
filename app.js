"use strict";

const tabs = [...document.querySelectorAll(".tool-tab")];
const panels = [...document.querySelectorAll(".tool-panel")];
const titles = {
  voice: ["Text to Voice", "VOICE"],
  image: ["AI Image Generator", "IMAGE"],
  video: ["AI Video Generator", "VIDEO"]
};

function selectTool(name) {
  if (!titles[name]) return;
  tabs.forEach(tab => {
    const selected = tab.dataset.tool === name;
    tab.classList.toggle("selected", selected);
    tab.setAttribute("aria-pressed", String(selected));
  });
  panels.forEach(panel => panel.classList.toggle("active", panel.id === "panel-" + name));
  document.getElementById("workspace-title").textContent = titles[name][0];
  document.getElementById("tool-label").textContent = titles[name][1];
}

tabs.forEach(tab => tab.addEventListener("click", () => selectTool(tab.dataset.tool)));
document.querySelectorAll("[data-jump]").forEach(link => {
  link.addEventListener("click", () => selectTool(link.dataset.jump));
});

const voiceText = document.getElementById("voice-text");
const charCount = document.getElementById("char-count");
const voiceNote = document.getElementById("voice-note");
const voiceSelect = document.getElementById("voice-select");
const voiceRate = document.getElementById("voice-rate");
let availableVoices = [];

function updateCount() {
  charCount.textContent = voiceText.value.length + " / 5000";
}
voiceText.addEventListener("input", updateCount);
updateCount();

function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  availableVoices = window.speechSynthesis.getVoices();
  const preferred = voiceSelect.value;
  const matches = availableVoices.filter(v =>
    v.lang.toLowerCase().startsWith(preferred.toLowerCase().slice(0, 2))
  );
  if (matches.length) {
    voiceSelect.dataset.voiceCount = String(matches.length);
  }
}
if ("speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

document.getElementById("voice-preview").addEventListener("click", () => {
  const value = voiceText.value.trim();
  if (!value) {
    voiceNote.textContent = "Pehle preview ke liye kuch text likhein.";
    voiceText.focus();
    return;
  }
  if (!("speechSynthesis" in window)) {
    voiceNote.textContent = "Is browser mein voice preview supported nahi hai. Updated Chrome ya Edge try karein.";
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = voiceSelect.value;
  utterance.rate = Number(voiceRate.value) || 1;
  const language = voiceSelect.value.slice(0, 2).toLowerCase();
  const voice = availableVoices.find(item => item.lang.toLowerCase() === voiceSelect.value.toLowerCase())
    || availableVoices.find(item => item.lang.toLowerCase().startsWith(language));
  if (voice) utterance.voice = voice;
  utterance.onstart = () => { voiceNote.textContent = "Voice preview chal raha hai. Yeh browser ki awaaz hai, MP3 export nahi."; };
  utterance.onend = () => { voiceNote.textContent = "Preview complete. MP3 download secure voice service connect hone ke baad available hoga."; };
  utterance.onerror = () => { voiceNote.textContent = "Voice preview start nahi ho paya. Browser audio permissions check karein."; };
  window.speechSynthesis.speak(utterance);
});

document.getElementById("voice-stop").addEventListener("click", () => {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  voiceNote.textContent = "Voice preview stop kar diya gaya.";
});

const menuButton = document.querySelector(".menu-toggle");
menuButton.addEventListener("click", () => {
  const nav = document.querySelector(".main-nav");
  const open = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".main-nav a").forEach(link => {
  link.addEventListener("click", () => {
    document.querySelector(".main-nav").classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  });
});

document.getElementById("year").textContent = new Date().getFullYear();

const backendStatus = document.getElementById("backend-status");
fetch("https://ashvini-ai-backend.ashvinirajak10.workers.dev/", { method: "GET", cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error("Backend unavailable");
    return response.json();
  })
  .then(data => {
    backendStatus.textContent = data.status || "Backend reachable";
    backendStatus.title = "Backend health check successful; generator APIs are separate.";
  })
  .catch(() => {
    backendStatus.textContent = "Studio preview mode";
    backendStatus.title = "Backend health check could not be completed.";
  });


// Installable/offline shell (same-origin static assets only).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // The website remains fully usable if offline installation is unavailable.
    });
  });
}
