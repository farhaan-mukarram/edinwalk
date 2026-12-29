import { z } from "zod";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import type { TourPreferences } from "../types";
import { defaultStart, today } from "./pickTheme";

const placeId = z.enum(EDINBURGH_LOCATIONS.map((l) => l.id));

const linkSchema = z.object({
  theme: z.enum(THEMES.map((t) => t.id)),
  date: z.iso.date(),
  hours: z.coerce.number().pipe(z.literal([1, 2, 3, 4, 6])),
  pace: z.enum(["relaxed", "moderate", "brisk"]),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("10:00"),
  start: placeId.optional(),
  stops: z.string().transform((ids) => ids.split(",")).pipe(
    z.array(placeId).refine((ids) => new Set(ids).size === ids.length),
  ).optional(),
});

/** Holds the stops as well as the choices, because a new forecast could change what we would plan. */
export const toQuery = (p: TourPreferences) =>
  `?${new URLSearchParams({
    theme: p.theme,
    date: p.date,
    time: p.startTime,
    hours: String(p.durationHours),
    pace: p.pace,
    ...(p.startPoint && { start: p.startPoint }),
    ...(p.stops?.length && { stops: p.stops.join(",") }),
  })}`;

/** Null if the link isn't a valid walk. A walk whose date has passed moves to the next good start. */
export const fromQuery = (query: string, now = new Date()): TourPreferences | null => {
  const link = linkSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!link.success) return null;
  const { theme, date, time, hours, pace, start, stops } = link.data;
  return {
    theme,
    pace,
    durationHours: hours,
    startPoint: start,
    stops,
    ...(date < today(now) ? defaultStart(now) : { date, startTime: time }),
  };
};
