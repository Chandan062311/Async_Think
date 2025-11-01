# The AI Team-Lead Race

A Next.js App Router demo that visualizes three approaches to coordinating large language model workers for the same business-planning brief. Trigger each mode (Sequential, Parallel, AsyncThink) and watch the timeline of organizer/worker thoughts while their OpenRouter-powered completions stream back into the UI.

## Features

- **Three simulation modes:** sequential, naive parallel, and AsyncThink-inspired orchestration.
- **Live timeline visualizer:** animated event cards for organizer and worker updates.
- **OpenRouter integration:** API routes call OpenRouter to produce authentic business plan content per agent.
- **App Router + TypeScript:** clean separation of UI and API logic with reusable library helpers.

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Set your OpenRouter key**

   ```bash
   cp .env.example .env.local
   # edit .env.local and populate OPENROUTER_API_KEY
      # optionally set OPENROUTER_APP_URL and OPENROUTER_APP_TITLE for OpenRouter headers
   ```

3. **Run the dev server**

   ```bash
   npm run dev
   ```

4. **Open the simulator**

   Visit [http://localhost:3000](http://localhost:3000) and click each mode's **Go** button. Sequential and Parallel runs will feel slower and less coherent, while AsyncThink showcases Organizer delegation, joins, and synthesized output.

## Project Structure

- `app/page.tsx` – Client UI with timeline rendering and per-mode controls.
- `app/api/*/route.ts` – API routes translating each thinking style into OpenRouter calls.
- `lib/openrouter.ts` – Shared helper for authenticated OpenRouter chat completions.
- `lib/prompt.ts` – Prompt templates for each agent role.
- `lib/types.ts` – Shared TypeScript contracts passed between server and client.

## Testing & Limitations

- The app depends on live OpenRouter responses. Ensure your key has quota and the models you reference are enabled.
- Latency data is derived from server timestamps; for clear demos you may seed runs ahead of time.
- The UI currently uses basic inline styling; feel free to layer Tailwind or design system tokens if desired.

## Next Steps

- Add caching so repeated runs reuse previous completions for consistent comparisons.
- Introduce streaming/SSE to surface timeline events in real time rather than scripted animation.
- Export shareable run summaries for social-ready storytelling.
