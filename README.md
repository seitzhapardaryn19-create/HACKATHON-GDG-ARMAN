# ARMAN AI — Подарок мечте (Google AI)

**Всё уже работает сразу по QR-коду без ввода ключей!**

- **Сайт (QR):** https://seitzhapardaryn19-create.github.io/HACKATHON-GDG-ARMAN/
- **AI-прокси (Cloudflare Worker):** https://arman-gemini-proxy.seitzhapardaryn19-arman.workers.dev/
- **Модель по умолчанию (без ключа):** `@cf/google/gemma-4-26b-a4b-it` (Google DeepMind, на базе Gemini 3) через бесплатный **Cloudflare Workers AI**.
- **Qwen / WebGPU:** полностью удалён.

## Как при желании переключиться на Google Gemini API (`gemini-2.5-flash`)
1. Возьми ключ в Google AI Studio: https://aistudio.google.com/apikey
2. Открой [Cloudflare Dashboard → arman-gemini-proxy](https://dash.cloudflare.com/fc925e7106fab527f6d8869b17d75e9d/workers/services/view/arman-gemini-proxy/production/settings) → **Variables and Secrets** → **Add**:
   - Type: **Secret**
   - Name: `GEMINI_API_KEY`
   - Value: твой ключ `AIza...`
3. Нажми **Save / Deploy** — Worker автоматически начнёт использовать `gemini-2.5-flash` вместо Workers AI.
