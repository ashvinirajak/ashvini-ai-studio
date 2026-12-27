"use strict";

// Browser-assisted YouTube publishing. OAuth client IDs are public identifiers;
// never place client secrets or refresh tokens in this static frontend.
(() => {
  const $ = id => document.getElementById(id);
  const clientInput = $("yt-client-id");
  const authButton = $("yt-connect");
  const uploadButton = $("yt-upload");
  const status = $("yt-status");
  const fileInput = $("yt-video-file");
  const scheduleInput = $("yt-publish-at");
  let tokenClient = null;
  let accessToken = "";
  let tokenExpiresAt = 0;

  const say = message => { status.textContent = message; };
  const ready = () => Boolean(window.google && window.google.accounts && window.google.accounts.oauth2);

  function loadGoogleIdentity() {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-google-identity]');
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = "true";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Google sign-in library load नहीं हुई।"));
      document.head.appendChild(script);
    });
  }

  async function connect() {
    const clientId = clientInput.value.trim();
    if (!clientId || !clientId.endsWith(".apps.googleusercontent.com")) {
      say("पहले Google Cloud से OAuth Web Client ID डालें।");
      clientInput.focus();
      return;
    }
    try {
      await loadGoogleIdentity();
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "https://www.googleapis.com/auth/youtube.upload",
        callback: response => {
          if (response.error) { say("Google अनुमति नहीं मिली: " + response.error); return; }
          accessToken = response.access_token;
          tokenExpiresAt = Date.now() + (Number(response.expires_in || 3600) - 60) * 1000;
          say("YouTube जुड़ गया। अब वीडियो चुनकर Upload या Schedule करें।");
          uploadButton.disabled = false;
        }
      });
      tokenClient.requestAccessToken({ prompt: "consent" });
    } catch (error) {
      say(error.message || "Google sign-in शुरू नहीं हो पाया।");
    }
  }

  async function upload() {
    if (!accessToken || Date.now() >= tokenExpiresAt) {
      say("Google अनुमति समाप्त हो गई। दोबारा Connect YouTube दबाएँ।");
      uploadButton.disabled = true;
      return;
    }
    const file = fileInput.files && fileInput.files[0];
    if (!file) { say("पहले तैयार वीडियो फ़ाइल चुनें।"); fileInput.focus(); return; }
    if (!file.type.startsWith("video/")) { say("कृपया valid video file चुनें।"); return; }
    const title = $("yt-title").value.trim();
    if (!title) { say("YouTube वीडियो का Title लिखें।"); $("yt-title").focus(); return; }

    const publishAt = scheduleInput.value ? new Date(scheduleInput.value) : null;
    if (publishAt && (!Number.isFinite(publishAt.getTime()) || publishAt <= new Date())) {
      say("Schedule के लिए भविष्य की तारीख और समय चुनें।");
      return;
    }

    const scheduled = Boolean(publishAt);
    const privacy = scheduled ? "private" : $("yt-privacy").value;
    const metadata = {
      snippet: {
        title: title.slice(0, 100),
        description: $("yt-description").value.slice(0, 5000),
        categoryId: "27",
        tags: $("yt-tags").value.split(",").map(x => x.trim()).filter(Boolean).slice(0, 20)
      },
      status: {
        privacyStatus: privacy,
        selfDeclaredMadeForKids: false,
        ...(scheduled ? { publishAt: publishAt.toISOString() } : {})
      }
    };

    uploadButton.disabled = true;
    authButton.disabled = true;
    say("YouTube upload session शुरू हो रहा है…");
    try {
      const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + accessToken,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Length": String(file.size),
          "X-Upload-Content-Type": file.type || "video/webm"
        },
        body: JSON.stringify(metadata)
      });
      if (!start.ok) throw new Error("YouTube ने upload शुरू नहीं किया (HTTP " + start.status + "): " + (await start.text()).slice(0, 500));
      const uploadUrl = start.headers.get("Location");
      if (!uploadUrl) throw new Error("YouTube upload URL नहीं मिला।");
      say("वीडियो YouTube पर भेजा जा रहा है… " + (file.size / 1024 / 1024).toFixed(1) + " MB");
      const result = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "video/webm" },
        body: file
      });
      const body = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(body.error && body.error.message ? body.error.message : "Upload असफल (HTTP " + result.status + ")");
      const videoId = body.id;
      const link = videoId ? "https://youtu.be/" + videoId : "";
      say((scheduled ? "Schedule request भेजी गई।" : "वीडियो upload हो गया।") +
        (link ? " वीडियो लिंक: " + link : "") +
        (scheduled ? " YouTube Studio में visibility और scheduled time जाँच लें।" : ""));
      if (link) {
        const a = document.createElement("a");
        a.href = link; a.target = "_blank"; a.rel = "noopener"; a.textContent = "YouTube वीडियो खोलें";
        a.className = "text-btn";
        status.appendChild(document.createElement("br"));
        status.appendChild(a);
      }
    } catch (error) {
      say("Upload error: " + (error.message || "अज्ञात समस्या"));
    } finally {
      uploadButton.disabled = false;
      authButton.disabled = false;
    }
  }

  authButton.addEventListener("click", connect);
  uploadButton.addEventListener("click", upload);
  uploadButton.disabled = true;
  say("पहले OAuth Client ID डालकर YouTube Connect करें।");
})();
