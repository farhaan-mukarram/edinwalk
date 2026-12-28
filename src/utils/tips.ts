import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { Location, TourPreferences } from "../types";
import type { Weather } from "./conditions";

const tipsSchema = z.object({
  stops: z.array(
    z.object({
      id: z.string(),
      weatherAdvice: z.string().nullable(),
      crowdAdvice: z.string(),
    }),
  ),
});

export const getTips = async (
  preferences: TourPreferences,
  stops: Location[],
  weather: Weather,
  crowds: string,
) => {
  const anthropic = createAnthropic({
    apiKey: import.meta.env.VITE_ANTHROPIC_API_KEY,
    headers: { "anthropic-dangerous-direct-browser-access": "true" },
  });
  const { output } = await generateText({
    model: anthropic("claude-haiku-5-5"),
    output: Output.object({ schema: tipsSchema }),
    providerOptions: { anthropic: { effort: "low" } },
    maxOutputTokens: 4000,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(20_000),
    prompt: `Write short, practical tips for each stop on an Edinburgh walking tour. The route is already fixed.

Theme: ${preferences.theme}
Date: ${preferences.date}
Pace: ${preferences.pace}
Weather forecast: ${weather.available ? weather.summary : "not available"}
Crowd estimate, based on season and weekday only: ${crowds}

Stops:
${stops.map((s) => `- ${s.id}: ${s.name}. ${s.description}`).join("\n")}

Return one entry per stop, using its exact id.
- weatherAdvice: how to handle the forecast at this stop, 12 words at most. Use null if the forecast is not available.
- crowdAdvice: how to handle the expected crowds at this stop, 12 words at most.
Do not state opening hours, prices or events, because you have no data on them.`,
  });
  return new Map(output.stops.map((tip) => [tip.id, tip]));
};
