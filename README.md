# ARMAN AI — Подарок мечте (Google Gemini API)

Приложение использует **Google Gemini API** (локальная модель Qwen/WebGPU полностью удалена).

## Прокси Cloudflare Worker уже развёрнут
- URL прокси: `https://arman-gemini-proxy.seitzhapardaryn19-arman.workers.dev`
- GitHub Pages (QR): https://seitzhapardaryn19-create.github.io/HACKATHON-GDG-ARMAN/

## Остался 1 шаг, чтобы жюри сразу общались с Gemini
Добавь свой ключ Google AI Studio (https://aistudio.google.com/apikey) в секреты Cloudflare Worker:

1. Открой [Cloudflare Dashboard → arman-gemini-proxy](https://dash.cloudflare.com/fc925e7106fab527f6d8869b17d75e9d/workers/services/view/arman-gemini-proxy/production/settings) → **Variables and Secrets** → **Add**:
   - Type: **Secret**
   - Name: `GEMINI_API_KEY`
   - Value: твой ключ `AIza...`
2. Нажми **Deploy / Save**.
3. Проверь `https://arman-gemini-proxy.seitzhapardaryn19-arman.workers.dev` — поле `"configured"` станет `true`.

После этого любой, кто откроет сайт по QR-коду, сможет сразу общаться с **Gemini AI** без ввода ключа.
*(Ключ хранится только в Secrets Cloudflare и никогда не попадает в публичный GitHub.)*
