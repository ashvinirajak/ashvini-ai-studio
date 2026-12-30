"use strict";

// Cloud-backed YouTube queue. The API token is held in memory only.
(() => {
  const $ = id => document.getElementById(id);
  const connectButton = $("yt-connect");
  const uploadButton = $("yt-upload");
  const refreshButton = $("yt-refresh-jobs");
  const status = $("yt-status");

  const say = message => { status.textContent = message; };
  function config() {
    const worker = $("yt-worker-url").value.trim().replace(/\/+$/, "");
    const token = $("yt-api-token").value.trim();
    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(worker) || !token) {
      throw new Error("Cloudflare Worker URL और Automation API Token भरें।");
    }
    return { worker, token };
  }
  async function api(path, options = {}) {
    const c = config();
    const response = await fetch(c.worker + path, {
      ...options,
      headers: { Authorization: "Bearer " + c.token, ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Cloud backend error: HTTP " + response.status);
    return data;
  }
  async function connect() {
    let popup = window.open("about:blank", "_blank");
    try {
      say("Google YouTube permission page तैयार हो रहा है…");
      const data = await api("/api/youtube/oauth-url", { method: "POST" });
      if (!data.authorization_url) throw new Error("Google authorization URL नहीं मिला।");
      if (popup) popup.location.href = data.authorization_url;
      else window.location.href = data.authorization_url;
      say("Google permission पूरी करें। सफल होने पर popup अपने आप बंद होगा।");
      let attempts = 0;
      const poll = window.setInterval(async () => {
        attempts += 1;
        try {
          const result = await api("/api/youtube/status");
          if (result.connected) {
            say("YouTube channel Cloud backend से जुड़ गया है।");
            window.clearInterval(poll);
          }
        } catch (_) {}
        if (attempts >= 24) window.clearInterval(poll);
      }, 5000);
    } catch (error) {
      if (popup) popup.close();
      say(error.message || "YouTube connection शुरू नहीं हो पाया।");
    }
  }
  async function refreshJobs() {
    try {
      const data = await api("/api/automation/jobs");
      const host = $("yt-jobs");
      host.replaceChildren();
      if (!data.jobs || !data.jobs.length) { host.textContent = "अभी Cloud Queue खाली है।"; return; }
      data.jobs.forEach(job => {
        const line = document.createElement("p");
        line.textContent = job.title + " — " + job.status + " — " + new Date(job.publish_at).toLocaleString() +
          (job.youtube_video_id ? " — https://youtu.be/" + job.youtube_video_id : "") +
          (job.last_error ? " — " + job.last_error : "");
        host.appendChild(line);
      });
    } catch (error) { say(error.message || "Queue status नहीं मिल पाया।"); }
  }
  async function upload() {
    uploadButton.disabled = true;
    try {
      const c = config();
      const file = $("yt-video-file").files && $("yt-video-file").files[0];
      const title = $("yt-title").value.trim();
      if (!file || !file.type.startsWith("video/")) throw new Error("पहले Free Video Studio से export की गई video file चुनें।");
      if (!title) throw new Error("YouTube Title लिखें।");
      const publishAt = $("yt-publish-at").value ? new Date($("yt-publish-at").value) : new Date(Date.now() + 15 * 60 * 1000);
      if (!Number.isFinite(publishAt.getTime()) || publishAt.getTime() < Date.now() + 7 * 60 * 1000) throw new Error("Schedule कम-से-कम 7 मिनट भविष्य में रखें। खाली छोड़ने पर 15 मिनट बाद publish schedule होगा।");
      say("Cloud Queue में job बनाई जा रही है…");
      const job = await api("/api/automation/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description: $("yt-description").value, tags: $("yt-tags").value.split(",").map(x => x.trim()).filter(Boolean), publish_at: publishAt.toISOString() })
      });
      say("वीडियो आपके Google Drive पर भेजा जा रहा है…");
      const response = await fetch(c.worker + job.upload_path, {
        method: "PUT",
        headers: { Authorization: "Bearer " + c.token, "Content-Type": file.type || "video/mp4" },
        body: file
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Cloud video upload failed: HTTP " + response.status);
      say("वीडियो Cloud Queue में सुरक्षित है। YouTube publish schedule: " + publishAt.toLocaleString() + ". Browser बंद कर सकते हैं।");
      await refreshJobs();
    } catch (error) { say(error.message || "Cloud upload असफल रहा।"); }
    finally { uploadButton.disabled = false; }
  }
  connectButton.addEventListener("click", connect);
  uploadButton.addEventListener("click", upload);
  refreshButton.addEventListener("click", refreshJobs);
  say("Cloudflare Worker URL और API Token भरकर YouTube Connect करें।");
})();
