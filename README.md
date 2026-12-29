# Overview:
An AI-powered walking tour planner for the city of Edinburgh to reduce decision paralysis for tourists.

# Screenshots:
## Landing page:
<img width="722" height="853" alt="Screenshot from 2026-05-24 20-32-50" src="https://github.com/user-attachments/assets/9199a59c-5d5d-44d3-8394-f8882dbbe027" />

## Generated tour:
<img width="722" height="853" alt="Screenshot from 2026-05-24 20-35-52" src="https://github.com/user-attachments/assets/7fc14c7f-3797-436e-a5a2-8db5d9d675a9" />

# Features:
- Opens with one recommended walk, picked by fixed rules from the forecast and remaining daylight. No questions to answer first.
- Shows every option beside it, already filled in: theme, time you have, date, starting point and pace. The walk updates as you change them.
- Has three themes: Nature & Views, Dark History, and Old Town & New Town.
- Shows the Open-Meteo forecast for the chosen date and a crowd estimate based on season and weekday.
- Adds AI-written tips for each stop when run locally with an OpenAI API key.
- Still returns the planned route when the AI or the forecast is unavailable.

# Built with:
- React
- TypeScript
- TailwindCSS
- shadcn/ui
- React Leaflet
- OpenAI API
- Vercel AI SDK
- Zod
- Vite

# Run locally:
```sh
npm install
cp .env.example .env   # add your VITE_OPENAI_API_KEY (optional: without it, tours have no tips)
npm run dev
```
Other commands: `npm test`, `npm run lint`, `npm run build`.

To deploy, run `npm run build` and host `dist/` on any static host. AI tips are left out of production builds, because a key in browser code would be public.
