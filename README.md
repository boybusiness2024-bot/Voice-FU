# Voice FU — Jarlab Flash AI Voice Studio

Text-to-Speech (စာမှ အသံ) နှင့် Speech-to-Text (အသံမှ စာ) Web Application — powered by **Jarlab Flash** (**Jarlab Voice 1.0** & **Jarlab Voice 1.1**).

## Features
- **36+ Voice Characters** across Child, Young, Adult, Grandfather, and Grandmother personas (Male & Female)
- **9 Emotions** & **15+ Languages** with automatic cross-language translation
- **Live Speed (`0.5x–2.0x`) & Audio Effects** (Studio, Echo, Hall Reverb, Radio, Deep Bass, Robot, Chipmunk) with WAV export
- **1%–100% Progress Indicator**, Session History with delete, and Mobile-friendly UI
- **Cloudflare Workers (Free Plan)** ready (`wrangler.jsonc` + `src/worker.js`)

## Local Run (Node.js)
1. Copy `.env.example` to `.env` and fill in `JARLAB_V1_API_KEY` and `JARLAB_V1_1_API_KEY`.
2. Run:
   ```bash
   node server.js
   ```
3. Open `http://localhost:3000`.

## Free Hosting on Cloudflare Workers (via GitHub)
1. Push this repository to GitHub (`.env` is automatically ignored by `.gitignore`).
2. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Import a repository**.
3. Select your GitHub repository (Cloudflare automatically detects `wrangler.jsonc`).
4. In **Settings → Variables and Secrets**, add two **Secrets**:
   - `JARLAB_V1_API_KEY`
   - `JARLAB_V1_1_API_KEY`
5. Click **Deploy** — your site will be live on `https://voice-fu.<your-subdomain>.workers.dev` for free!
