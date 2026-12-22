/**
 * ARMAN AI — бесплатный прокси для Google Gemini API (Cloudflare Worker).
 * Ключ GEMINI_API_KEY хранится ТОЛЬКО в Secrets Cloudflare и НЕ попадает в GitHub.
 *
 * Переменные окружения в Cloudflare Worker:
 *   GEMINI_API_KEY  (Secret)  — ключ из https://aistudio.google.com/apikey
 *   GEMINI_MODEL    (Text, необязательно) — по умолчанию gemini-2.5-flash
 *   ALLOWED_ORIGINS (Text, необязательно) — список доменов через запятую
 */

const DEFAULT_ORIGINS = [
  "https://seitzhapardaryn19-create.github.io",
  "http://localhost",
  "http://127.0.0.1",
];

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const list = allowed.length ? allowed : DEFAULT_ORIGINS;
  const ok =
    origin &&
    list.some((base) => origin === base || origin.startsWith(base + ":"));
  return {
    "Access-Control-Allow-Origin": ok ? origin : DEFAULT_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const model = (env.GEMINI_MODEL || "gemini-2.5-flash").trim();

    if (request.method === "GET") {
      return json(
        {
          ok: true,
          service: "ARMAN AI Gemini Proxy",
          model,
          configured: Boolean(env.GEMINI_API_KEY),
        },
        200,
        cors
      );
    }

    if (request.method !== "POST") {
      return json({ error: { message: "Method not allowed" } }, 405, cors);
    }

    if (!env.GEMINI_API_KEY) {
      return json(
        { error: { message: "GEMINI_API_KEY secret is not configured" } },
        500,
        cors
      );
    }

    const raw = await request.text();
    if (raw.length > 32768) {
      return json({ error: { message: "Request body too large" } }, 413, cors);
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return json({ error: { message: "Invalid JSON" } }, 400, cors);
    }

    if (!Array.isArray(payload?.contents) || !payload.contents.length) {
      return json({ error: { message: "Missing contents array" } }, 400, cors);
    }

    const genCfg = payload.generationConfig || {};
    const safeBody = {
      contents: payload.contents.slice(-12),
      generationConfig: {
        maxOutputTokens: Math.min(Math.max(Number(genCfg.maxOutputTokens) || 500, 16), 800),
        temperature: Math.min(Math.max(Number(genCfg.temperature) ?? 0.65, 0), 1.2),
      },
    };
    if (payload.systemInstruction?.parts?.length) {
      safeBody.systemInstruction = payload.systemInstruction;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify(safeBody),
    });

    if (!upstream.ok) {
      console.log(JSON.stringify({ event: "gemini_error", status: upstream.status, model }));
    }

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        ...cors,
        "Content-Type": "application/json; charset=utf-8",
      },
    });
  },
};
