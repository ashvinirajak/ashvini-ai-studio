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
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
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

    return Response.json(
      { error: "Not found" },
      { status: 404, headers }
    );
  }
};
