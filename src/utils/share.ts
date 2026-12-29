import { z } from "zod";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import type { TourPreferences } from "../types";

const linkSchema = z.object({
  theme: z.enum(THEMES.map((t) => t.id)),
  date: z.iso.date(),
  hours: z.coerce.number().pipe(z.literal([1, 2, 3, 4, 6])),
  pace: z.enum(["relaxed", "moderate", "brisk"]),
  start: z.enum(EDINBURGH_LOCATIONS.map((l) => l.id)).optional(),
});

/** The link holds the choices, not the stops: the same choices always build the same walk. */
export const toQuery = (p: TourPreferences) =>
  `?${new URLSearchParams({
    theme: p.theme,
    date: p.date,
    hours: String(p.durationHours),
    pace: p.pace,
    ...(p.startPoint && { start: p.startPoint }),
  })}`;

/** Null if the link isn't a valid walk. Dates that have passed move to `fallbackDate`. */
export const fromQuery = (query: string, fallbackDate: string): TourPreferences | null => {
  const link = linkSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!link.success) return null;
  const { theme, date, hours, pace, start } = link.data;
  return {
    theme,
    pace,
    durationHours: hours,
    startPoint: start,
    date: date < fallbackDate ? fallbackDate : date,
  };
};
