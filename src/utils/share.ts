import { z } from "zod";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import type { Tour, TourPreferences } from "../types";
import { defaultStart, today, tomorrowStart } from "./pickTheme";
import { buildTour } from "./tourGenerator";

const placeId = z.enum(EDINBURGH_LOCATIONS.map((l) => l.id));

const linkSchema = z.object({
  theme: z.enum(THEMES.map((t) => t.id)),
  date: z.iso.date(),
  hours: z.coerce.number().pipe(z.literal([1, 2, 3, 4, 6])),
  pace: z.enum(["relaxed", "moderate", "brisk"]),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("10:00"),
  start: placeId.optional(),
  include: placeId.optional(),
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
    ...(p.mustInclude && { include: p.mustInclude }),
    ...(p.stops?.length && { stops: p.stops.join(",") }),
  })}`;

/** A link to exactly the walk on screen. */
export const shareQuery = (p: TourPreferences, tour: Tour) =>
  toQuery({ ...p, stops: tour.itinerary.map((i) => i.location.id) });

/** The visitor's own address. Keeps shared stops we had to change, so a refresh still says so. */
export const addressQuery = (p: TourPreferences, tour: Tour) =>
  tour.replanned ? toQuery(p) : shareQuery(p, tour);

/** True if this was meant to be a walk, so an unreadable one can be reported. Other sites add queries of their own. */
export const isWalkLink = (query: string) => new URLSearchParams(query).has("theme");

/** Null if the link isn't a valid walk. A walk whose date has passed moves to today, or tomorrow if nothing on it fits today. */
export const fromQuery = (query: string, now = new Date()): TourPreferences | null => {
  const link = linkSchema.safeParse(Object.fromEntries(new URLSearchParams(query)));
  if (!link.success) return null;
  const { theme, date, time, hours, pace, start, include, stops } = link.data;
  const walk = { theme, date, startTime: time, pace, durationHours: hours, startPoint: start, mustInclude: include, stops };
  if (date >= today(now)) return walk;
  const moved = { ...walk, ...defaultStart(now) };
  return buildTour(moved, { available: false, summary: "" }).itinerary.length
    ? moved
    : { ...walk, ...tomorrowStart(now) };
};
