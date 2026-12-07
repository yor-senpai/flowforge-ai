# FlowForge AI

**Open-source, mobile-first AI workflow automation app for Android.**  
Licensed under the **MIT License** — 100% free with **no subscriptions, no paywalls, and no credit limits**.

## Features

- **Visual Workflow & Node Builder**: Switch between a mobile **Vertical Stack** editor and a pan/zoom **2D Horizontal Node Canvas** with `If / Else` conditional routing and `{{prev.text}}` / `{{trigger.payload}}` variable interpolation.
- **AI Magic Builder**: Describe any workflow in plain English and generate a runnable multi-node flow using your own **BYOK** key (Google Gemini, OpenAI, Groq, OpenRouter, or local Ollama) — plus **Offline Smart Mode** when no API key is set.
- **Webhooks, HTTP & Background Schedules**:
  - Native Android HTTP client (`HttpURLConnection`) bypassing browser CORS limits
  - Periodic background workflow scheduling via Android `WorkManager`
  - Deep link triggers (`flowforge://run/<workflowId>`) + in-app Webhook payload simulator
  - Full step-by-step execution trace logs persisted locally
- **Integrations & Native Android Actions**:
  - Telegram Bot (`sendMessage`)
  - Discord Webhooks
  - Google Sheets (zero-OAuth Apps Script Web App endpoint)
  - Android Intents (Share Sheet, WhatsApp, Telegram, Open URL, Clipboard) & Local Notifications

## Local Development

```bash
pnpm install --allow-build esbuild
pnpm typecheck
pnpm test
pnpm build
pnpm exec cap sync android
```

## Build APK

Signed release APKs are automatically tested, built, and published via [GitHub Actions](.github/workflows/build-apk.yml) on every push to `main`.
