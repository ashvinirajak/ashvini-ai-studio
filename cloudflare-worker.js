
async function processScheduledYouTubeJobs(env) {
  if (!env.DB || !env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) return;
  const now = Date.now();
  const due = await env.DB.prepare("SELECT * FROM video_jobs WHERE status = 'queued' AND publish_at > ? AND publish_at <= ? ORDER BY publish_at LIMIT 2")
    .bind(now + 2 * 60 * 1000, now + 30 * 60 * 1000).all();
  if (!due.results?.length) return;

  const stored = await env.DB.prepare("SELECT value FROM secrets WHERE name = 'youtube_refresh_token'").first();
  if (!stored?.value) return;
  const packed = Uint8Array.from(atob(stored.value), c => c.charCodeAt(0));
  const iv = packed.slice(0, 12);
  const cipher = packed.slice(12);
  const keyBytes = Uint8Array.from(atob(env.TOKEN_ENCRYPTION_KEY), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  const refreshToken = new TextDecoder().decode(clear);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.YOUTUBE_CLIENT_ID,
      client_secret: env.YOUTUBE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Google token refresh failed: " + (tokenData.error || tokenResponse.status));

  for (const job of due.results) {
    try {
      if (!job.drive_file_id) throw new Error("Google Drive video file ID missing");
      const driveFile = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(job.drive_file_id) + "?alt=media", {
        headers: { Authorization: "Bearer " + tokenData.access_token }
      });
      if (!driveFile.ok || !driveFile.body) throw new Error("Google Drive download failed: HTTP " + driveFile.status);
      const contentLength = driveFile.headers.get("Content-Length");
      const contentType = driveFile.headers.get("Content-Type") || "video/webm";
      const metadata = {
        snippet: {
          title: job.title,
          description: job.description || "",
          categoryId: "27",
          tags: JSON.parse(job.tags_json || "[]")
        },
        status: {
          privacyStatus: "private",
          selfDeclaredMadeForKids: false,
          publishAt: new Date(job.publish_at).toISOString()
        }
      };
      const uploadHeaders = {
        Authorization: "Bearer " + tokenData.access_token,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": contentType
      };
      if (contentLength) uploadHeaders["X-Upload-Content-Length"] = contentLength;
      const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
        method: "POST",
        headers: uploadHeaders,
        body: JSON.stringify(metadata)
      });
      if (!start.ok) throw new Error("YouTube upload session failed: HTTP " + start.status + " " + (await start.text()).slice(0, 300));
      const uploadUrl = start.headers.get("Location");
      if (!uploadUrl) throw new Error("YouTube resumable upload URL missing");
      const uploaded = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: driveFile.body
      });
      const response = await uploaded.json().catch(() => ({}));
      if (!uploaded.ok || !response.id) throw new Error(response.error?.message || "YouTube upload failed: HTTP " + uploaded.status);
      await env.DB.prepare("UPDATE video_jobs SET status = 'scheduled_on_youtube', youtube_video_id = ?, uploaded_at = ?, last_error = NULL WHERE id = ?")
        .bind(response.id, Date.now(), job.id).run();
      await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(job.drive_file_id), {
        method: "DELETE",
        headers: { Authorization: "Bearer " + tokenData.access_token }
      });
    } catch (error) {
      await env.DB.prepare("UPDATE video_jobs SET status = 'error', last_error = ? WHERE id = ?")
        .bind(String(error.message || error).slice(0, 1000), job.id).run();
    }
  }
}

const ALLOWED_ORIGINS = [
  "https://ashvinirajak.github.io",
  "https://ashviniaistudio7272-ashvini-ai-studio.static.hf.space",
  "https://ashviniaistudio7272-ashvini-ai-studio.hf.space"
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }

    const headers = {
      "Access-Control-Allow-Origin": origin || ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin",
      "Cache-Control": "no-store"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    const url = new URL(request.url);

    if (url.pathname === "/health" || url.pathname === "/") {
      return Response.json(
        { status: "Ashvini AI Backend is running" },
        { headers }
      );
    }

    // AI IMAGE GENERATOR — requires the Workers AI binding named AI.
    if (url.pathname === "/api/image" && request.method === "POST") {
      try {
        if (!env.AI) {
          return Response.json(
            { error: "Workers AI binding AI is missing" },
            { status: 500, headers }
          );
        }

        const body = await request.json();
        const prompt = body.prompt;

        if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2048) {
          return Response.json(
            { error: "Prompt must be between 1 and 2048 characters" },
            { status: 400, headers }
          );
        }

        const result = await env.AI.run(
          "@cf/black-forest-labs/flux-1-schnell",
          { prompt: prompt.trim() }
        );

        if (!result || !result.image) {
          throw new Error("AI image response was empty");
        }

        const binaryString = atob(result.image);
        const imageBytes = Uint8Array.from(
          binaryString,
          character => character.charCodeAt(0)
        );

        return new Response(imageBytes, {
          headers: {
            ...headers,
            "Content-Type": "image/jpeg",
            "Content-Disposition": 'inline; filename="ashvini-ai-image.jpg"'
          }
        });
      } catch (error) {
        console.error("IMAGE_ERROR", error.message);
        return Response.json(
          { error: "Image generation failed" },
          { status: 500, headers }
        );
      }
    }

    // SONEX VOICE LIST.
    if (url.pathname === "/api/voices" && request.method === "GET") {
      try {
        if (!env.SONEX_API_KEY) {
          return Response.json(
            { error: "SONEX_API_KEY secret is missing" },
            { status: 500, headers }
          );
        }

        const response = await fetch("https://api.sonexlabs.com/v1/voices", {
          headers: { Authorization: `Bearer ${env.SONEX_API_KEY}` }
        });

        return new Response(response.body, {
          status: response.status,
          headers: {
            ...headers,
            "Content-Type": response.headers.get("Content-Type") || "application/json"
          }
        });
      } catch (error) {
        console.error("VOICE_LIST_ERROR", error.message);
        return Response.json(
          { error: "Voice list request failed" },
          { status: 500, headers }
        );
      }
    }

    // TEXT TO VOICE — returns an MP3 stream.
    if (url.pathname === "/api/tts" && request.method === "POST") {
      try {
        if (!env.SONEX_API_KEY) {
          return Response.json(
            { error: "SONEX_API_KEY secret is missing" },
            { status: 500, headers }
          );
        }

        const body = await request.json();
        if (
          typeof body.text !== "string" ||
          !body.text.trim() ||
          body.text.length > 5000
        ) {
          return Response.json(
            { error: "Text must be between 1 and 5000 characters" },
            { status: 400, headers }
          );
        }

        const response = await fetch("https://api.sonexlabs.com/v1/speech", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.SONEX_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            text: body.text,
            voice_id: body.voice_id || undefined,
            speed: body.speed ?? 1,
            output_format: "mp3"
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          return new Response(errorText, {
            status: response.status,
            headers: { ...headers, "Content-Type": "application/json" }
          });
        }

        return new Response(response.body, {
          headers: {
            ...headers,
            "Content-Type": "audio/mpeg",
            "Content-Disposition": 'attachment; filename="ashvini-voice.mp3"'
          }
        });
      } catch (error) {
        console.error("TTS_ERROR", error.message);
        return Response.json(
          { error: "Speech request failed" },
          { status: 500, headers }
        );
      }
    }

    // VIDEO CREATE — Agnes account must have an active plan/balance.
    if (url.pathname === "/api/video/create" && request.method === "POST") {
      try {
        if (!env.AGNES_API_KEY) {
          return Response.json(
            { error: "AGNES_API_KEY secret is missing" },
            { status: 500, headers }
          );
        }

        const body = await request.json();
        const prompt = body.prompt;
        if (
          typeof prompt !== "string" ||
          !prompt.trim() ||
          prompt.length > 2000
        ) {
          return Response.json(
            { error: "Prompt must be between 1 and 2000 characters" },
            { status: 400, headers }
          );
        }

        const allowedRatios = ["16:9", "9:16", "1:1"];
        const aspectRatio = allowedRatios.includes(body.aspect_ratio)
          ? body.aspect_ratio
          : "16:9";

        const response = await fetch("https://apihub.agnes-ai.com/v1/videos", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.AGNES_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "agnes-video-2.5-flash",
            prompt: prompt.trim(),
            mode: "text",
            seconds: "4",
            size: "720P",
            aspect_ratio: aspectRatio,
            n: 1
          })
        });

        const contentType = response.headers.get("Content-Type") || "";
        const responseText = await response.text();
        console.log("AGNES_VIDEO_CREATE", JSON.stringify({
          status: response.status,
          ok: response.ok,
          contentType,
          responsePreview: responseText.slice(0, 1200)
        }));

        if (!response.ok) {
          return Response.json(
            {
              error: "Agnes video API rejected the request",
              upstream_status: response.status,
              details: responseText.slice(0, 1200)
            },
            { status: 502, headers }
          );
        }

        try {
          JSON.parse(responseText);
        } catch {
          return Response.json(
            {
              error: "Agnes API returned invalid JSON",
              upstream_status: response.status,
              details: responseText.slice(0, 500)
            },
            { status: 502, headers }
          );
        }

        return new Response(responseText, {
          status: response.status,
          headers: { ...headers, "Content-Type": "application/json" }
        });
      } catch (error) {
        console.error("VIDEO_CREATE_ERROR", error.message);
        return Response.json(
          { error: "Video creation request failed" },
          { status: 500, headers }
        );
      }
    }

    // VIDEO STATUS.
    if (url.pathname === "/api/video/status" && request.method === "GET") {
      try {
        if (!env.AGNES_API_KEY) {
          return Response.json(
            { error: "AGNES_API_KEY secret is missing" },
            { status: 500, headers }
          );
        }

        const videoId = url.searchParams.get("video_id");
        if (
          !videoId ||
          videoId.length > 200 ||
          !/^[a-zA-Z0-9_-]+$/.test(videoId)
        ) {
          return Response.json(
            { error: "A valid video_id is required" },
            { status: 400, headers }
          );
        }

        const response = await fetch(
          "https://apihub.agnes-ai.com/agnesapi?video_id=" +
          encodeURIComponent(videoId) +
          "&model_name=agnes-video-2.5-flash",
          {
            headers: { Authorization: `Bearer ${env.AGNES_API_KEY}` }
          }
        );

        const contentType = response.headers.get("Content-Type") || "";
        const responseText = await response.text();
        console.log("AGNES_VIDEO_STATUS", JSON.stringify({
          status: response.status,
          ok: response.ok,
          contentType,
          responsePreview: responseText.slice(0, 1200)
        }));

        if (!response.ok) {
          return Response.json(
            {
              error: "Agnes status API rejected the request",
              upstream_status: response.status,
              details: responseText.slice(0, 1200)
            },
            { status: 502, headers }
          );
        }

        try {
          JSON.parse(responseText);
        } catch {
          return Response.json(
            {
              error: "Agnes status API returned invalid JSON",
              upstream_status: response.status
            },
            { status: 502, headers }
          );
        }

        return new Response(responseText, {
          status: response.status,
          headers: { ...headers, "Content-Type": "application/json" }
        });
      } catch (error) {
        console.error("VIDEO_STATUS_ERROR", error.message);
        return Response.json(
          { error: "Video status check failed" },
          { status: 500, headers }
        );
      }
    }


    // OAuth callback is a Google redirect, so validate its one-time state instead of requiring the browser API bearer.
    if (url.pathname === "/api/youtube/oauth-callback" && request.method === "GET") {
      try {
        if (!env.DB || !env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REDIRECT_URI || !env.TOKEN_ENCRYPTION_KEY) return new Response("YouTube OAuth backend is not configured.", { status: 503 });
        const state = url.searchParams.get("state") || "";
        const code = url.searchParams.get("code") || "";
        const saved = await env.DB.prepare("SELECT state FROM oauth_states WHERE state = ? AND created_at > ?").bind(state, Date.now() - 10 * 60 * 1000).first();
        if (!saved || !code) return new Response("Invalid or expired OAuth state. Connect again from Ashvini AI Studio.", { status: 400 });
        await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(state).run();
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ code, client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, redirect_uri: env.YOUTUBE_REDIRECT_URI, grant_type: "authorization_code" })
        });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.refresh_token) return new Response("Google connection failed. Check OAuth consent and redirect URI.", { status: 502 });
        const rawKey = Uint8Array.from(atob(env.TOKEN_ENCRYPTION_KEY), c => c.charCodeAt(0));
        if (rawKey.length !== 32) return new Response("TOKEN_ENCRYPTION_KEY must be base64 for exactly 32 random bytes.", { status: 503 });
        const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(tokenData.refresh_token));
        const packed = new Uint8Array(12 + encrypted.byteLength); packed.set(iv); packed.set(new Uint8Array(encrypted), 12);
        await env.DB.prepare("INSERT INTO secrets (name, value, updated_at) VALUES ('youtube_refresh_token', ?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").bind(btoa(String.fromCharCode(...packed)), Date.now()).run();
        return new Response("<!doctype html><meta charset=\"utf-8\"><title>YouTube connected</title><p>YouTube channel connected to Ashvini AI Studio. This window can be closed.</p><script>window.close()</script>", { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      } catch (error) {
        console.error("YOUTUBE_OAUTH_CALLBACK_ERROR", error.message);
        return new Response("YouTube connection failed. Check Worker logs.", { status: 500 });
      }
    }

    // Private cloud automation API. Never expose AUTOMATION_API_TOKEN in public source code.
    if (url.pathname.startsWith("/api/automation/") || url.pathname === "/api/youtube/oauth-url" || url.pathname === "/api/youtube/status") {
      const auth = request.headers.get("Authorization") || "";
      if (!env.AUTOMATION_API_TOKEN || auth !== "Bearer " + env.AUTOMATION_API_TOKEN) return Response.json({ error: "Unauthorized" }, { status: 401, headers });
      if (!env.DB) return Response.json({ error: "D1 binding DB is required" }, { status: 503, headers });
      try {
        if (url.pathname === "/api/youtube/oauth-url" && request.method === "POST") {
          if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_REDIRECT_URI) return Response.json({ error: "YouTube OAuth configuration is incomplete" }, { status: 503, headers });
          const state = crypto.randomUUID();
          await env.DB.prepare("INSERT INTO oauth_states (state, created_at) VALUES (?, ?)").bind(state, Date.now()).run();
          const oauth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
          oauth.search = new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, redirect_uri: env.YOUTUBE_REDIRECT_URI, response_type: "code", scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/drive.file", access_type: "offline", prompt: "consent", state }).toString();
          return Response.json({ authorization_url: oauth.toString() }, { headers });
        }
        if (url.pathname === "/api/youtube/status" && request.method === "GET") {
          const saved = await env.DB.prepare("SELECT name FROM secrets WHERE name = 'youtube_refresh_token'").first();
          return Response.json({ connected: Boolean(saved) }, { headers });
        }
        if (url.pathname === "/api/automation/jobs" && request.method === "POST") {
          const body = await request.json();
          const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
          const publishAt = body.publish_at ? Date.parse(body.publish_at) : NaN;
          if (!title || !Number.isFinite(publishAt) || publishAt <= Date.now() + 60 * 1000) return Response.json({ error: "A title and publish_at at least one minute in the future are required" }, { status: 400, headers });
          const id = crypto.randomUUID();
          const description = typeof body.description === "string" ? body.description.slice(0, 5000) : "";
          const tags = Array.isArray(body.tags) ? body.tags.filter(x => typeof x === "string").slice(0, 20) : [];
          await env.DB.prepare("INSERT INTO video_jobs (id, title, description, tags_json, publish_at, status, created_at) VALUES (?, ?, ?, ?, ?, 'awaiting_upload', ?)").bind(id, title, description, JSON.stringify(tags), publishAt, Date.now()).run();
          return Response.json({ id, status: "awaiting_upload", upload_path: "/api/automation/jobs/" + id + "/video" }, { status: 201, headers });
        }
        const match = url.pathname.match(/^\/api\/automation\/jobs\/([a-f0-9-]{36})\/video$/);
        if (match && request.method === "PUT") {
          const id = match[1];
          const job = await env.DB.prepare("SELECT id, status FROM video_jobs WHERE id = ?").bind(id).first();
          const length = Number(request.headers.get("Content-Length") || 0);
          if (!job || job.status !== "awaiting_upload") return Response.json({ error: "Job not found or upload already received" }, { status: 404, headers });
          if (!request.body || !length || length > 90 * 1024 * 1024) return Response.json({ error: "Video body required; maximum 90 MB on the free setup" }, { status: 413, headers });
          const stored = await env.DB.prepare("SELECT value FROM secrets WHERE name = 'youtube_refresh_token'").first();
          if (!stored?.value) return Response.json({ error: "Connect the YouTube channel first" }, { status: 409, headers });
          const packed = Uint8Array.from(atob(stored.value), c => c.charCodeAt(0));
          const keyBytes = Uint8Array.from(atob(env.TOKEN_ENCRYPTION_KEY), c => c.charCodeAt(0));
          const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
          const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packed.slice(0, 12) }, key, packed.slice(12));
          const refreshToken = new TextDecoder().decode(clear);
          const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, refresh_token: refreshToken, grant_type: "refresh_token" })
          });
          const tokenData = await tokenResponse.json();
          if (!tokenResponse.ok || !tokenData.access_token) return Response.json({ error: "Google token refresh failed" }, { status: 502, headers });
          const contentType = request.headers.get("Content-Type") || "video/webm";
          const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + tokenData.access_token,
              "Content-Type": "application/json; charset=UTF-8",
              "X-Upload-Content-Type": contentType,
              "X-Upload-Content-Length": String(length)
            },
            body: JSON.stringify({ name: "Ashvini-AI-Studio-" + id + ".webm", mimeType: contentType })
          });
          if (!start.ok) return Response.json({ error: "Google Drive upload session failed: HTTP " + start.status }, { status: 502, headers });
          const uploadUrl = start.headers.get("Location");
          if (!uploadUrl) return Response.json({ error: "Google Drive resumable upload URL missing" }, { status: 502, headers });
          const driveUpload = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: request.body });
          const driveData = await driveUpload.json().catch(() => ({}));
          if (!driveUpload.ok || !driveData.id) return Response.json({ error: "Google Drive video upload failed: HTTP " + driveUpload.status }, { status: 502, headers });
          await env.DB.prepare("UPDATE video_jobs SET drive_file_id = ?, status = 'queued' WHERE id = ?").bind(driveData.id, id).run();
          return Response.json({ id, status: "queued", storage: "google_drive" }, { headers });
        }
        if (url.pathname === "/api/automation/jobs" && request.method === "GET") {
          const rows = await env.DB.prepare("SELECT id, title, publish_at, status, youtube_video_id, last_error FROM video_jobs ORDER BY created_at DESC LIMIT 50").all();
          return Response.json({ jobs: rows.results || [] }, { headers });
        }
      } catch (error) {
        console.error("AUTOMATION_API_ERROR", error.message);
        return Response.json({ error: "Automation request failed" }, { status: 500, headers });
      }
    }

    return Response.json(
      { error: "Not found" },
      { status: 404, headers }
    );
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(processScheduledYouTubeJobs(env));
  }
};
