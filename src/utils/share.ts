import { z } from "zod";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/places";
import type { Options, Theme, Tour, TourPreferences } from "../types";
import { daylight } from "./daylight";
import {
  defaultStart,
  hasPassed,
  today,
  tomorrowStart,
  toMinutes,
} from "./time";

const placeId = z.enum(EDINBURGH_LOCATIONS.map((l) => l.id));

const linkSchema = z.object({
  theme: z.enum(THEMES.map((t) => t.id)),
  date: z.iso.date(),
  hours: z.coerce.number().pipe(z.literal([1, 2, 3, 4, 6])),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("10:00"),
  start: placeId.optional(),
  include: placeId.optional(),
  stops: z
    .string()
    .transform((ids) => ids.split(","))
    .pipe(z.array(placeId).refine((ids) => new Set(ids).size === ids.length))
    .optional(),
});

/** Holds the stops as well as the choices, because a new forecast could change what we would plan. */
export const toQuery = (p: TourPreferences) =>
  `?${new URLSearchParams({
    theme: p.theme,
    date: p.date,
    time: p.startTime,
    hours: String(p.durationHours),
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
export const isWalkLink = (query: string) =>
  new URLSearchParams(query).has("theme");

/** Null if the link isn't a valid walk. A walk whose date has passed moves to today, or tomorrow if it's too late for its sunset. */
export const fromQuery = (
  query: string,
  now = new Date(),
): TourPreferences | null => {
  const link = linkSchema.safeParse(
    Object.fromEntries(new URLSearchParams(query)),
  );
  if (!link.success) return null;
  const { theme, date, time, hours, start, include, stops } = link.data;
  const walk = {
    theme,
    date,
    startTime: time,
    durationHours: hours,
    startPoint: start,
    mustInclude: include,
    stops,
  };
  if (date >= today(now)) return walk;
  const next = defaultStart(now);
  const tooLate =
    theme === "sunset" &&
    toMinutes(next.startTime) > daylight(next.date).sunset - 60;
  return { ...walk, ...(tooLate ? tomorrowStart(now) : next) };
};

/** What the browser keeps for each step of the Back button */
export interface Place {
  view: "pick" | "walk";
  about: boolean;
  options: Options;
  /** Null means our pick */
  chosen: Theme | null;
}

/** The place to reopen after a refresh or Back. Checked like a link, because an older version may have saved it. */
export const fromSaved = (state: unknown, now = new Date()): Place | null => {
  const saved = state as Partial<Place> | null;
  if (!saved?.options) return null;
  // Our pick has no theme yet, so this one stands in: it has stops at any hour
  const walk = fromQuery(
    toQuery({ ...saved.options, theme: saved.chosen ?? "old-and-new-town" }),
    now,
  );
  if (!walk) return null;
  const { theme, ...checked } = walk;
  // Keeps the order they were saved in: useWalk() compares choices as text, and would plan the same walk again
  const options = { ...saved.options, ...checked };
  const view = saved.view === "walk" ? "walk" : "pick";
  // Someone out on a walk keeps their start time. A walk still being planned can't start in the past.
  const late =
    view === "pick" && hasPassed(options.date, options.startTime, now);
  return {
    view,
    about: saved.about === true,
    options: late ? { ...options, ...defaultStart(now) } : options,
    chosen: saved.chosen ? theme : null,
  };
};
