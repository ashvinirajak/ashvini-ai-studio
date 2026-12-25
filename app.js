"use strict";

const API_BASE = "https://ashvini-ai-backend.ashvinirajak10.workers.dev";
const tabs = [...document.querySelectorAll(".tool-tab")];
const panels = [...document.querySelectorAll(".tool-panel")];
const titles = {
  voice: ["Text to Voice", "VOICE"],
  image: ["AI Image Generator", "IMAGE"],
  video: ["AI Video Generator", "VIDEO"],
  freevideo: ["Free Video Studio", "FREE VIDEO"]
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

// AI Video — submit to the secure Worker, then poll its status endpoint.
const videoPrompt = document.getElementById("video-prompt");
const videoButton = document.getElementById("video-generate");
const videoNote = document.getElementById("video-note");
const videoResult = document.getElementById("video-result");
const generatedVideo = document.getElementById("generated-video");
const videoDownload = document.getElementById("video-download");

videoButton.addEventListener("click", async () => {
  const prompt = videoPrompt.value.trim();
  if (!prompt) {
    videoNote.textContent = "Pehle video ka prompt likhein.";
    videoPrompt.focus();
    return;
  }
  if (prompt.length > 2000) {
    videoNote.textContent = "Prompt 2000 characters se chhota hona chahiye.";
    return;
  }

  const durationText = document.getElementById("video-duration").value;
  const seconds = (durationText.match(/\d+/) || ["5"])[0];
  const ratioText = document.getElementById("video-ratio").value;
  const ratio = ratioText.startsWith("9:16") ? "9:16" : ratioText.startsWith("1:1") ? "1:1" : "16:9";
  videoButton.disabled = true;
  videoButton.textContent = "Submitting video…";
  videoNote.textContent = "Free AI video request bheji ja rahi hai. Queue ke karan kuch minute lag sakte hain.";
  videoResult.hidden = true;

  try {
    const createResponse = await fetch(API_BASE + "/api/video/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, seconds, ratio, aspect_ratio: ratio, model: "agnes-video-2.5-flash" })
    });
    const createText = await createResponse.text();
    if (!createResponse.ok) {
      const primaryError = errorMessage(createText, "Video API error (" + createResponse.status + ")");
      // Free fallback: public Hugging Face LTX-Video ZeroGPU Space.
      // This is a shared community service and may queue or be unavailable.
      if (/429|1015|rate.?limit|queue|503/i.test(primaryError) || createResponse.status === 502) {
        videoNote.textContent = "Agnes busy hai. Ab free Hugging Face LTX Video engine try ho raha hai…";
        try {
          const fallbackUrl = await generateHuggingFaceVideo(prompt, Number(seconds), ratio);
          showGeneratedVideo(fallbackUrl);
          return;
        } catch (fallbackError) {
          throw new Error(primaryError + " | Free backup engine: " + (fallbackError.message || "temporarily unavailable"));
        }
      }
      throw new Error(primaryError);
    }
    let created;
    try { created = JSON.parse(createText); } catch { throw new Error("Video API ne valid JSON response nahi diya."); }
    const videoId = created.video_id || created.task_id || created.id || created.data?.video_id || created.data?.task_id;
    if (!videoId) {
      if (created.video_url || created.url) {
        showGeneratedVideo(created.video_url || created.url);
        return;
      }
      throw new Error(created.error || created.message || "Video task ID nahi mila. Worker response format check karna hoga.");
    }

    videoNote.textContent = "Video render ho raha hai… Kripya tab khula rakhein.";
    let completed = false;
    for (let attempt = 0; attempt < 48; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 15000));
      const statusResponse = await fetch(API_BASE + "/api/video/status?video_id=" + encodeURIComponent(videoId), { cache: "no-store" });
      const statusText = await statusResponse.text();
      if (!statusResponse.ok) throw new Error(errorMessage(statusText, "Video status error (" + statusResponse.status + ")"));
      let statusData;
      try { statusData = JSON.parse(statusText); } catch { throw new Error("Video status response valid JSON nahi hai."); }
      const state = String(statusData.status || statusData.state || "").toLowerCase();
      const url = statusData.video_url || statusData.url || statusData.output?.url || statusData.data?.video_url;
      if (url && (state === "completed" || state === "success" || state === "succeeded" || !state)) {
        showGeneratedVideo(url);
        completed = true;
        break;
      }
      if (["failed", "error", "cancelled"].includes(state)) {
        throw new Error(statusData.error || statusData.message || "Video generation fail ho gayi.");
      }
      const progress = statusData.progress;
      videoNote.textContent = "Video render ho raha hai…" + (progress != null ? " " + progress + "%" : " Queue mein hai / processing.");
    }
    if (!completed) throw new Error("Video abhi complete nahi hua. Kuch der baad dobara status check karein.");
  } catch (error) {
    console.error("VIDEO_ERROR", error);
    const msg = error.message || "Video generate nahi ho payi.";
    videoNote.textContent = msg + ( /429|1015|queue|503/i.test(msg) ? " Free server busy hai; thodi der baad retry karein. Koi paid model enable nahi kiya gaya." : "");
  } finally {
    videoButton.disabled = false;
    videoButton.textContent = "▶ Generate free AI Video";
  }
});

async function generateHuggingFaceVideo(prompt, seconds, ratio) {
  const base = "https://lightricks-ltx-video-distilled.hf.space";
  const width = ratio === "9:16" ? 512 : 704;
  const height = ratio === "9:16" ? 704 : ratio === "1:1" ? 640 : 512;
  const duration = Math.max(0.3, Math.min(Number(seconds) || 4, 8.5));
  const submit = await fetch(base + "/gradio_api/call/text_to_video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: [
        prompt,
        "worst quality, blurry, distorted, watermark",
        "",
        "",
        height,
        width,
        "text-to-video",
        duration,
        9,
        42,
        true,
        1,
        true
      ]
    })
  });
  if (!submit.ok) throw new Error("Hugging Face submit HTTP " + submit.status + ". Space may be busy or paused.");
  const job = await submit.json();
  if (!job.event_id) throw new Error("Hugging Face did not return a job ID.");
  videoNote.textContent = "Free backup engine video render kar raha hai. Queue ke hisaab se kuch minute lag sakte hain…";
  const result = await fetch(base + "/gradio_api/call/text_to_video/" + encodeURIComponent(job.event_id), {
    method: "GET",
    headers: { "Accept": "text/event-stream" },
    cache: "no-store",
    signal: AbortSignal.timeout(300000)
  });
  if (!result.ok) throw new Error("Hugging Face result HTTP " + result.status + ".");
  const raw = await result.text();
  const blocks = raw.split(/\r?\n\r?\n/).filter(Boolean).reverse();
  for (const block of blocks) {
    const event = block.match(/^event:\\s*(\\S+)/m);
    const data = block.match(/^data:\\s*(.+)$/m);
    if (!event || !data) continue;
    if (event[1] === "error") throw new Error("LTX model: " + data[1].slice(0, 300));
    if (event[1] === "complete") {
      const payload = JSON.parse(data[1]);
      const video = Array.isArray(payload) ? payload[0] : payload;
      const url = video?.video?.url || video?.url || video?.video_url;
      if (typeof url === "string" && url.startsWith("https://")) return url;
      throw new Error("LTX Space completed but returned no video URL.");
    }
  }
  throw new Error("LTX Space timed out or returned no completed video.");
}

function showGeneratedVideo(url) {
  if (!url.startsWith("https://")) throw new Error("Video API ne secure HTTPS link nahi diya.");
  generatedVideo.src = url;
  videoDownload.href = url;
  videoResult.hidden = false;
  videoNote.textContent = "Video ready! Preview karein ya download karein.";
}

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
