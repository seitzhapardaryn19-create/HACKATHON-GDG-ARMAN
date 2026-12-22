/**
 * ARMAN AI — бесплатный прокси для Google AI (Cloudflare Worker).
 *
 * - Всегда отвечает на казахском языке (қазақша).
 * - Работает СРАЗУ без ключей через Cloudflare Workers AI (@cf/google/gemma-4-26b-a4b-it — Google DeepMind).
 * - Если позже добавить секрет GEMINI_API_KEY, автоматически переключится на Google Gemini REST API (gemini-2.5-flash).
 */

const DEFAULT_ORIGINS = [
  "https://seitzhapardaryn19-create.github.io",
  "http://localhost",
  "http://127.0.0.1",
];

const FALLBACK_GOOGLE_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const KAZAKH_RULE =
  "МАҢЫЗДЫ ЕРЕЖЕ: Қандай тілде сұрақ қойылса да және басқа нұсқаулықтарда не жазылса да, МІНДЕТТІ ТҮРДЕ тек таза, табиғи, сауатты ҚАЗАҚ ТІЛІНДЕ (қазақша) жауап бер! Орысшаға немесе ағылшыншаға ауыспа. Қысқа (2–5 сөйлем), жылы әрі нақты қадаммен жауап бер.";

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

function extractText(aiRes) {
  if (!aiRes) return "";
  if (typeof aiRes === "string") return aiRes.trim();
  if (typeof aiRes.response === "string") return aiRes.response.trim();
  const choice = aiRes.choices?.[0]?.message?.content;
  if (typeof choice === "string") return choice.trim();
  if (Array.isArray(choice)) {
    return choice.map((p) => (typeof p === "string" ? p : p?.text || "")).join("").trim();
  }
  return "";
}

function buildSystemText(payload) {
  let sys = (payload.systemInstruction?.parts || [])
    .map((p) => p?.text || "")
    .join("\n")
    .trim();
  sys = sys.replace(/Всегда отвечай на языке:[^.]*\./g, "Всегда отвечай на языке: казахский (қазақ тілі).");
  return (sys ? sys + "\n\n" : "") + KAZAKH_RULE;
}

function toMessages(payload) {
  const msgs = [{ role: "system", content: buildSystemText(payload) }];
  for (const item of payload.contents.slice(-12)) {
    const role = item?.role === "model" ? "assistant" : "user";
    const text = (item?.parts || []).map((p) => p?.text || "").join("\n").trim();
    if (text) msgs.push({ role, content: text });
  }
  return msgs;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const geminiModel = (env.GEMINI_MODEL || "gemini-2.5-flash").trim();
    const workersModel = (env.WORKERS_AI_MODEL || FALLBACK_GOOGLE_MODEL).trim();
    const hasGeminiKey = Boolean(env.GEMINI_API_KEY);
    const hasWorkersAI = Boolean(env.AI);

    if (request.method === "GET") {
      return json(
        {
          ok: true,
          service: "ARMAN AI Google Proxy",
          provider: hasGeminiKey ? "gemini-api" : hasWorkersAI ? "workers-ai-google" : "none",
          model: hasGeminiKey ? geminiModel : workersModel,
          replyLanguage: "kk",
          configured: hasGeminiKey || hasWorkersAI,
        },
        200,
        cors
      );
    }

    if (request.method !== "POST") {
      return json({ error: { message: "Method not allowed" } }, 405, cors);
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
    const maxTokens = Math.min(Math.max(Number(genCfg.maxOutputTokens) || 500, 16), 800);
    const temperature = Math.min(Math.max(Number(genCfg.temperature) ?? 0.65, 0), 1.2);
    const sysText = buildSystemText(payload);

    // 1. Prefer Google Gemini API if GEMINI_API_KEY secret is configured
    if (hasGeminiKey) {
      const safeBody = {
        contents: payload.contents.slice(-12),
        systemInstruction: { parts: [{ text: sysText }] },
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      };
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`;
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify(safeBody),
      });
      if (!upstream.ok) {
        console.log(JSON.stringify({ event: "gemini_error", status: upstream.status, model: geminiModel }));
      }
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    // 2. Zero-setup Google AI via Cloudflare Workers AI (Gemma 4 by Google DeepMind)
    if (hasWorkersAI) {
      try {
        const messages = toMessages(payload);
        const aiRes = await env.AI.run(workersModel, {
          messages,
          max_tokens: maxTokens,
          temperature,
          chat_template_kwargs: { enable_thinking: false },
        });
        const reply = extractText(aiRes);
        if (!reply) {
          console.log(JSON.stringify({ event: "workers_ai_empty", keys: Object.keys(aiRes || {}), model: workersModel }));
          return json({ error: { message: "Empty AI response" } }, 502, cors);
        }
        return json(
          {
            candidates: [{ content: { role: "model", parts: [{ text: reply }] } }],
            provider: "google-gemma-4",
            replyLanguage: "kk",
          },
          200,
          cors
        );
      } catch (err) {
        console.log(JSON.stringify({ event: "workers_ai_error", model: workersModel, error: String(err?.message || err) }));
        return json({ error: { message: "AI error: " + String(err?.message || err) } }, 502, cors);
      }
    }

    return json({ error: { message: "No AI provider configured" } }, 500, cors);
  },
};
