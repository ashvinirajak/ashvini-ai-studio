"use strict";

const API_BASE = "https://ashvini-ai-backend.ashvinirajak10.workers.dev";
const tabs = [...document.querySelectorAll(".tool-tab")];
const panels = [...document.querySelectorAll(".tool-panel")];
const titles = {
  voice: ["Text to Voice", "VOICE"],
  image: ["AI Image Generator", "IMAGE"],
  video: ["AI Video Generator", "VIDEO"],
  freevideo: ["Free Video Studio", "FREE VIDEO"],
  youtube: ["YouTube Publish", "YOUTUBE"]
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

// Text to Voice — secure MP3 generation through the Cloudflare Worker.
const voiceText = document.getElementById("voice-text");
const charCount = document.getElementById("char-count");
const voiceNote = document.getElementById("voice-note");
const voiceSelect = document.getElementById("voice-select");
const voiceRate = document.getElementById("voice-rate");
const voiceAudio = document.getElementById("voice-audio");
const voiceDownload = document.getElementById("voice-download");
const voiceButton = document.getElementById("voice-preview");
let voiceObjectUrl = null;

function updateCount() {
  charCount.textContent = voiceText.value.length + " / 5000";
}
voiceText.addEventListener("input", updateCount);
updateCount();

function errorMessage(text, fallback) {
  try {
    const data = JSON.parse(text);
    const main = data.error || data.message || fallback;
    const status = data.upstream_status ? " (Agnes HTTP " + data.upstream_status + ")" : "";
    const detail = typeof data.details === "string" && data.details.trim()
      ? " — " + data.details.trim().slice(0, 700)
      : "";
    return main + status + detail;
  } catch {
    return text && text.length < 300 ? text : fallback;
  }
}

voiceButton.addEventListener("click", async () => {
  const text = voiceText.value.trim();
  if (!text) {
    voiceNote.textContent = "Pehle text likhein.";
    voiceText.focus();
    return;
  }
  if (text.length > 5000) {
    voiceNote.textContent = "Text 5000 characters se chhota hona chahiye.";
    return;
  }

  voiceButton.disabled = true;
  voiceButton.textContent = "Generating MP3…";
  voiceNote.textContent = "Aapki Hindi voice taiyaar ho rahi hai. Kripya wait karein.";
  voiceDownload.hidden = true;
  voiceAudio.hidden = true;

  try {
    const response = await fetch(API_BASE + "/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        voice_id: voiceSelect.value,
        speed: Number(voiceRate.value) || 1
      })
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(errorMessage(detail, "Voice API error (" + response.status + ")"));
    }
    const contentType = response.headers.get("Content-Type") || "";
    if (!contentType.includes("audio/")) {
      const detail = await response.text();
      throw new Error(errorMessage(detail, "API ne MP3 audio return nahi kiya."));
    }

    const blob = await response.blob();
    if (!blob.size) throw new Error("MP3 file empty hai. Dobara try karein.");
    if (voiceObjectUrl) URL.revokeObjectURL(voiceObjectUrl);
    voiceObjectUrl = URL.createObjectURL(blob);
    voiceAudio.src = voiceObjectUrl;
    voiceAudio.hidden = false;
    voiceDownload.href = voiceObjectUrl;
    voiceDownload.hidden = false;
    voiceNote.textContent = "MP3 taiyaar hai! Aap yahin sun sakte hain ya download kar sakte hain.";
    voiceAudio.play().catch(() => {});
  } catch (error) {
    console.error("TTS_ERROR", error);
    voiceNote.textContent = error.message || "Voice generate nahi ho payi. Backend CORS/API settings check karein.";
  } finally {
    voiceButton.disabled = false;
    voiceButton.textContent = "♫ Generate MP3";
  }
});

document.getElementById("voice-stop").addEventListener("click", () => {
  voiceAudio.pause();
  voiceAudio.currentTime = 0;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  voiceNote.textContent = "Audio preview stop kar diya gaya.";
});

// AI Image — prompt is sent to the Cloudflare Workers AI FLUX endpoint.
const imagePrompt = document.getElementById("image-prompt");
const imageButton = document.getElementById("image-generate");
const imageNote = document.getElementById("image-note");
const imageResult = document.getElementById("image-result");
const generatedImage = document.getElementById("generated-image");
const imageDownload = document.getElementById("image-download");
let imageObjectUrl = null;

imageButton.addEventListener("click", async () => {
  const prompt = imagePrompt.value.trim();
  if (!prompt) {
    imageNote.textContent = "Pehle image ka prompt likhein.";
    imagePrompt.focus();
    return;
  }
  if (prompt.length > 2048) {
    imageNote.textContent = "Prompt 2048 characters se chhota hona chahiye.";
    return;
  }

  const style = document.getElementById("image-style").value;
  const ratio = document.getElementById("image-ratio").value;
  const fullPrompt = prompt + ". Visual style: " + style + ". Aspect ratio preference: " + ratio + ".";
  imageButton.disabled = true;
  imageButton.textContent = "Creating image…";
  imageNote.textContent = "AI image generate ho rahi hai. Ismein kuch samay lag sakta hai.";
  imageResult.hidden = true;

  try {
    const response = await fetch(API_BASE + "/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: fullPrompt })
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(errorMessage(detail, "Image API error (" + response.status + ")"));
    }
    const contentType = response.headers.get("Content-Type") || "";
    if (!contentType.startsWith("image/")) {
      const detail = await response.text();
      throw new Error(errorMessage(detail, "API ne image file return nahi ki."));
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error("Generated image empty hai. Dobara try karein.");
    if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
    imageObjectUrl = URL.createObjectURL(blob);
    generatedImage.src = imageObjectUrl;
    imageDownload.href = imageObjectUrl;
    imageDownload.download = "ashvini-ai-image." + (contentType.includes("png") ? "png" : "jpg");
    imageResult.hidden = false;
    imageNote.textContent = "Image ready! Preview karein ya download karein.";
  } catch (error) {
    console.error("IMAGE_ERROR", error);
    imageNote.textContent = error.message || "Image generate nahi ho payi. Workers AI binding aur CORS check karein.";
  } finally {
    imageButton.disabled = false;
    imageButton.textContent = "✦ Generate AI Image";
  }
});

// External paid video generation is intentionally disabled in the Free Edition.

// Mobile navigation.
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

// Check the explicit health endpoint; this does not imply generators are funded/ready.
const backendStatus = document.getElementById("backend-status");
fetch(API_BASE + "/health", { method: "GET", cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error("Backend unavailable");
    return response.json();
  })
  .then(data => {
    backendStatus.textContent = data.status || "Backend reachable";
    backendStatus.title = "Worker health route responded. Generator APIs are checked when used.";
  })
  .catch(() => {
    backendStatus.textContent = "Studio preview mode";
    backendStatus.title = "Backend health check could not be completed.";
  });

// Installable/offline shell (same-origin static assets only).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
