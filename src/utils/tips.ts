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
const getTips = async ({ theme, date, weather, itinerary }: Tour) => {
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

/** Returns the tour with AI tips, or unchanged if they aren't available. */
export const addTips = async (tour: Tour): Promise<Tour> => {
  try {
    const tips = await getTips(tour);
    return {
      ...tour,
      tipsAvailable: true,
      itinerary: tour.itinerary.map((item) => {
        const tip = tips.get(item.location.id);
        return {
          ...item,
          weatherAdvice: tour.weather.available
            ? (tip?.weatherAdvice ?? undefined)
            : undefined,
          crowdAdvice: tip?.crowdAdvice,
        };
      }),
    };
  } catch (error) {
    console.error("AI tips failed, returning the route without them:", error);
    return tour;
  }
};
