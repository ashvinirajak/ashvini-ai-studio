(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const script = $("free-video-script");
  const note = $("free-video-note");
  const canvas = $("free-video-canvas");
  const ctx = canvas.getContext("2d");
  const preview = $("free-video-preview");
  const renderButton = $("free-video-render");
  const audioInput = $("free-video-audio");
  const durationInput = $("free-video-scene-duration");
  const ratioInput = $("free-video-ratio");
  const titleInput = $("free-video-title");
  const download = $("free-video-download");
  const thumbnailLink = $("free-video-thumbnail");
  const scheduleInput = $("free-video-schedule");
  const scheduleButton = $("free-video-reminder");
  const imageButton = $("free-video-generate-images");
  const API_BASE = "https://ashvini-ai-backend.ashvinirajak10.workers.dev";
  const sceneImages = new Map();
  let scenes = [];
  let renderUrl = null;
  let audioUrl = null;
  let recorder = null;
  let audioContext = null;
  let activeAudio = null;
  let stopped = false;

  const sample = "भारत के रहस्यमयी विज्ञान के 5 तथ्य\n\nभारत में प्राचीन समय से खगोल विज्ञान का अध्ययन होता रहा है।\n\nआर्यभट्ट ने गणित और खगोल विज्ञान में महत्वपूर्ण योगदान दिया।\n\nआज भारत अंतरिक्ष अनुसंधान में दुनिया के अग्रणी देशों में शामिल है।";
  if (!script.value.trim()) script.value = sample;

  function splitScenes(value) {
    return value.split(/\n\s*\n/g).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 30);
  }

  function fitText(text, maxWidth, font) {
    ctx.font = font;
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (ctx.measureText(candidate).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawScene(text, index, total, title) {
    const w = canvas.width, h = canvas.height;
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#10152d");
    gradient.addColorStop(.52, "#39245d");
    gradient.addColorStop(1, "#111d36");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    const sceneImage = sceneImages.get(index);
    if (sceneImage && sceneImage.complete) {
      const scale = Math.max(w / sceneImage.width, h / sceneImage.height);
      const iw = sceneImage.width * scale, ih = sceneImage.height * scale;
      ctx.drawImage(sceneImage, (w - iw) / 2, (h - ih) / 2, iw, ih);
      ctx.fillStyle = "rgba(8, 10, 25, .58)";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = .13;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.arc((i * 173 + 90) % w, (i * 97 + 50) % h, 35 + (i % 4) * 17, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? "#f0a8e9" : "#9ddcff";
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#d9c5ff";
    ctx.font = "700 " + Math.round(w * .021) + "px sans-serif";
    ctx.fillText("ASHVINI INFINITY", w * .075, h * .105);
    ctx.fillStyle = "#ffffff";
    const heading = index === 0 ? (title || "आज का विशेष वीडियो") : "तथ्य " + (index + 1);
    const headLines = fitText(heading, w * .82, "800 " + Math.round(w * .055) + "px sans-serif");
    let y = h * .31;
    ctx.font = "800 " + Math.round(w * .055) + "px sans-serif";
    for (const line of headLines.slice(0, 2)) {
      ctx.fillText(line, w * .09, y);
      y += h * .075;
    }
    ctx.fillStyle = "#e8e9ff";
    const bodyLines = fitText(text, w * .82, "500 " + Math.round(w * .033) + "px sans-serif");
    ctx.font = "500 " + Math.round(w * .033) + "px sans-serif";
    y += h * .06;
    const lineHeight = h * .052;
    const maxLines = Math.max(3, Math.floor(h * .34 / lineHeight));
    for (const line of bodyLines.slice(0, maxLines)) {
      ctx.fillText(line, w * .09, y);
      y += lineHeight;
    }
    ctx.fillStyle = "#c8b6ff";
    ctx.fillRect(w * .09, h * .88, w * .82 * ((index + 1) / total), Math.max(5, h * .008));
    ctx.fillStyle = "#c4c8dc";
    ctx.font = "500 " + Math.round(w * .018) + "px sans-serif";
    ctx.fillText((index + 1) + " / " + total, w * .09, h * .94);
    ctx.fillText("Subscribe • Like • Share", w * .58, h * .94);
  }

  function setCanvasSize() {
    const ratio = ratioInput.value;
    if (ratio === "9:16") { canvas.width = 720; canvas.height = 1280; }
    else if (ratio === "1:1") { canvas.width = 900; canvas.height = 900; }
    else { canvas.width = 1280; canvas.height = 720; }
  }

  function showScenes() {
    scenes = splitScenes(script.value);
    $("free-video-scene-count").textContent = scenes.length + " scenes";
    if (!scenes.length) {
      note.textContent = "पहले स्क्रिप्ट लिखें। हर पैराग्राफ एक अलग दृश्य बनेगा।";
      return;
    }
    setCanvasSize();
    drawScene(scenes[0], 0, scenes.length, titleInput.value.trim());
    note.textContent = scenes.length + " दृश्य तैयार हैं। Preview देखें और फिर वीडियो Render करें।";
  }

  script.addEventListener("input", () => {
    for (const image of sceneImages.values()) if (image.dataset.objectUrl) URL.revokeObjectURL(image.dataset.objectUrl);
    sceneImages.clear();
    showScenes();
  });
  titleInput.addEventListener("input", showScenes);
  ratioInput.addEventListener("change", showScenes);
  $("free-video-preview").addEventListener("click", () => {
    showScenes();
    if (scenes.length > 1) {
      let i = 0;
      const next = () => {
        if (i >= scenes.length) return;
        drawScene(scenes[i], i, scenes.length, titleInput.value.trim());
        i++;
        preview.textContent = "Preview: " + i + "/" + scenes.length;
        if (i < scenes.length) setTimeout(next, 1100);
        else preview.textContent = "Preview पूरा";
      };
      next();
    }
  });


  imageButton.addEventListener("click", async () => {
    showScenes();
    if (!scenes.length) return;
    const count = Math.min(scenes.length, 6);
    imageButton.disabled = true;
    imageButton.textContent = "AI Images बन रही हैं…";
    try {
      for (let i = 0; i < count; i++) {
        note.textContent = "AI दृश्य तैयार हो रहा है: " + (i + 1) + " / " + count;
        const prompt = "Create a cinematic, photorealistic documentary still for a Hindi Indian knowledge video. Scene concept: " +
          scenes[i].slice(0, 650) +
          ". Realistic Indian environment, rich natural lighting, professional documentary photography, detailed composition, no text, no letters, no logos, no watermark.";
        const response = await fetch(API_BASE + "/api/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt })
        });
        if (!response.ok) {
          const detail = await response.text();
          let message = "Image API HTTP " + response.status;
          try { message = JSON.parse(detail).error || message; } catch {}
          throw new Error(message);
        }
        const blob = await response.blob();
        if (!blob.type.startsWith("image/") || !blob.size) throw new Error("AI ने valid image नहीं लौटाई।");
        const objectUrl = URL.createObjectURL(blob);
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
        const previous = sceneImages.get(i);
        if (previous && previous.dataset.objectUrl) URL.revokeObjectURL(previous.dataset.objectUrl);
        image.dataset.objectUrl = objectUrl;
        sceneImages.set(i, image);
      }
      drawScene(scenes[0], 0, scenes.length, titleInput.value.trim());
      note.textContent = count + " AI दृश्य तैयार! अब Preview या Render करें। अधिक scenes के लिए दोबारा AI Images चलाएँ।";
    } catch (error) {
      note.textContent = "AI image नहीं बन पाई: " + (error.message || "Backend/usage limit जाँचें।");
    } finally {
      imageButton.disabled = false;
      imageButton.textContent = "✦ AI दृश्य Images बनाएं (अधिकतम 6)";
    }
  });

  audioInput.addEventListener("change", () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = audioInput.files && audioInput.files[0] ? URL.createObjectURL(audioInput.files[0]) : null;
    $("free-video-audio-name").textContent = audioInput.files && audioInput.files[0] ? audioInput.files[0].name : "कोई ऑडियो नहीं चुना";
  });

  function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  renderButton.addEventListener("click", async () => {
    showScenes();
    if (!scenes.length) return;
    if (!canvas.captureStream || !window.MediaRecorder) {
      note.textContent = "इस Browser में वीडियो Render समर्थित नहीं है। Chrome का नया संस्करण इस्तेमाल करें।";
      return;
    }
    renderButton.disabled = true;
    renderButton.textContent = "Rendering…";
    download.hidden = true;
    thumbnailLink.hidden = true;
    stopped = false;
    try {
      const stream = canvas.captureStream(30);
      let audioElement = null;
      let audioDestination = null;
      if (audioUrl) {
        audioElement = new Audio(audioUrl);
        audioElement.loop = true;
        audioElement.preload = "auto";
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const source = audioContext.createMediaElementSource(audioElement);
        audioDestination = audioContext.createMediaStreamDestination();
        source.connect(audioDestination);
        audioDestination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      }
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      const chunks = [];
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
      recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data); };
      const done = new Promise((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
        recorder.onerror = event => reject(event.error || new Error("Render failed"));
      });
      recorder.start(1000);
      if (audioElement) {
        await audioContext.resume();
        await audioElement.play().catch(() => {});
      }
      const seconds = Math.max(2, Math.min(15, Number(durationInput.value) || 5));
      for (let i = 0; i < scenes.length; i++) {
        if (stopped) break;
        drawScene(scenes[i], i, scenes.length, titleInput.value.trim());
        note.textContent = "वीडियो Render हो रहा है: दृश्य " + (i + 1) + " / " + scenes.length;
        await wait(seconds * 1000);
      }
      recorder.stop();
      const blob = await done;
      if (audioElement) { audioElement.pause(); audioElement.src = ""; }
      if (audioContext) { await audioContext.close().catch(() => {}); audioContext = null; }
      stream.getTracks().forEach(track => track.stop());
      if (!blob.size) throw new Error("वीडियो फाइल खाली बनी। दोबारा कोशिश करें।");
      if (renderUrl) URL.revokeObjectURL(renderUrl);
      renderUrl = URL.createObjectURL(blob);
      const filename = (titleInput.value.trim() || "ashvini-video").replace(/[^\w\u0900-\u097F-]+/g, "-").slice(0, 50) + ".webm";
      download.href = renderUrl;
      download.download = filename;
      download.hidden = false;
      drawScene(scenes[0], 0, scenes.length, titleInput.value.trim());
      canvas.toBlob(blobImage => {
        if (!blobImage) return;
        const thumbUrl = URL.createObjectURL(blobImage);
        thumbnailLink.href = thumbUrl;
        thumbnailLink.download = "ashvini-thumbnail.png";
        thumbnailLink.hidden = false;
      }, "image/png");
      note.textContent = "वीडियो तैयार है! WebM फाइल डाउनलोड करें। YouTube पर अपलोड से पहले Preview जाँचें।";
    } catch (error) {
      note.textContent = "Render नहीं हो पाया: " + (error.message || "Browser error");
    } finally {
      renderButton.disabled = false;
      renderButton.textContent = "▶ Free Video Render करें";
    }
  });

  scheduleButton.addEventListener("click", () => {
    const value = scheduleInput.value;
    if (!value) { note.textContent = "पहले Schedule की तारीख और समय चुनें।"; scheduleInput.focus(); return; }
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date <= new Date()) { note.textContent = "भविष्य की तारीख और समय चुनें।"; return; }
    const stamp = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const end = new Date(date.getTime() + 30 * 60000);
    const title = (titleInput.value.trim() || "YouTube वीडियो प्रकाशित करें").replace(/[,;\\]/g, " ");
    const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Ashvini AI Studio//Free Video Studio//HI","BEGIN:VEVENT","UID:" + Date.now() + "@ashvini-ai-studio","DTSTAMP:" + stamp(new Date()),"DTSTART:" + stamp(date),"DTEND:" + stamp(end),"SUMMARY:" + title,"DESCRIPTION:Ashvini AI Studio से तैयार वीडियो YouTube पर अपलोड और प्रकाशित करें।","END:VEVENT","END:VCALENDAR"].join("\r\n");
    saveBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), "youtube-publish-reminder.ics");
    note.textContent = "Calendar reminder डाउनलोड हुआ। यह Free Edition अपने आप YouTube publish नहीं करता; यह समय पर याद दिलाएगा।";
  });

  $("free-video-save").addEventListener("click", () => {
    const data = { title: titleInput.value, script: script.value, ratio: ratioInput.value, duration: durationInput.value, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem("ashvini-free-video-project", JSON.stringify(data));
      note.textContent = "Project इस Browser में सेव हो गया।";
    } catch { note.textContent = "Browser storage उपलब्ध नहीं है।"; }
  });
  $("free-video-load").addEventListener("click", () => {
    try {
      const data = JSON.parse(localStorage.getItem("ashvini-free-video-project") || "null");
      if (!data) { note.textContent = "कोई सेव किया हुआ Project नहीं मिला।"; return; }
      titleInput.value = data.title || "";
      script.value = data.script || "";
      ratioInput.value = data.ratio || "16:9";
      durationInput.value = data.duration || "5";
      showScenes();
      note.textContent = "Saved project लोड हो गया।";
    } catch { note.textContent = "Saved project पढ़ा नहीं जा सका।"; }
  });

  showScenes();
})();