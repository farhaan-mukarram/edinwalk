import { z } from "zod";
import type { Tour } from "../types";

export const tipsSchema = z.object({
  stops: z.array(
    z.object({
      id: z.string(),
      weatherAdvice: z.string().nullable(),
      crowdAdvice: z.string(),
    }),
  ),
});

/** Asks our own server, server/api/tips.get.ts, which holds the OpenAI key. */
export const getTips = async ({ theme, date, weather, itinerary }: Tour) => {
  const params = new URLSearchParams({
    theme,
    date,
    stops: itinerary.map((i) => i.location.id).join(","),
    ...(weather.available && { weather: weather.summary }),
  });
  const res = await fetch(`/api/tips?${params}`, {
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Tips returned ${res.status}`);
  const { stops } = tipsSchema.parse(await res.json());
  return new Map(stops.map((tip) => [tip.id, tip]));
};
