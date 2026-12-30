import type OpeningHours from "opening_hours";
import { z } from "zod";
import { EDINBURGH_LOCATIONS } from "../data/mockData";
import type { Location } from "../types";
import { daylight } from "./daylight";

/** Opening hours by place id. A place that has hours but isn't in here couldn't be looked up. */
export type OpeningTimes = Record<string, OpeningHours>;

const DAY = 24 * 60 * 60 * 1000;
const SAVED = "opening-hours";
const savedSchema = z.object({
  at: z.number(),
  tags: z.record(z.string(), z.string()),
});
const overpassSchema = z.object({
  remark: z.undefined().optional(), // it gave up partway, so some places are missing
  elements: z.array(
    z.object({
      type: z.string(),
      id: z.number(),
      tags: z.object({ opening_hours: z.string().optional() }).optional(),
    }),
  ),
});

/** OpenStreetMap's opening hours, by its own ids. */
const lookUp = async (now: number) => {
  const ids = EDINBURGH_LOCATIONS.flatMap((l) => (l.osm ? [l.osm] : [])).map(
    (osm) => `${osm.replace("/", "(")});`,
  );
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: new URLSearchParams({
      data: `[out:json][timeout:4];(${ids.join("")});out tags;`,
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Overpass returned ${res.status}`);
  const { elements } = overpassSchema.parse(await res.json());
  const tags = Object.fromEntries(
    elements.flatMap((e) =>
      e.tags?.opening_hours
        ? [[`${e.type}/${e.id}`, e.tags.opening_hours] as const]
        : [],
    ),
  );
  if (!Object.keys(tags).length)
    throw new Error("Overpass returned no opening hours");
  try {
    localStorage.setItem(SAVED, JSON.stringify({ at: now, tags }));
  } catch {
    // Storage is blocked or full, so look them up again next time
  }
  return tags;
};

export const readTimes = async (
  tags: Record<string, string>,
): Promise<OpeningTimes> => {
  const { default: Hours } = await import("opening_hours");
  const times: OpeningTimes = {};
  for (const { id, osm, lat, lng } of EDINBURGH_LOCATIONS) {
    if (!osm || !tags[osm]) continue;
    try {
      // The address decides which public holidays count
      times[id] = new Hours(tags[osm], {
        lat: String(lat),
        lon: String(lng),
        address: { country_code: "gb", state: "Scotland" },
      });
    } catch (error) {
      console.error(`Couldn't read the opening hours for ${id}:`, error);
    }
  }
  return times;
};

/**
 * Looked up once a day, as it's a free service. A saved copy up to a month old is used straight away,
 * and refreshed for next time. Empty if there's nothing to go on, never an error: a walk can do without.
 */
export const getOpeningTimes = async (
  now = Date.now(),
): Promise<OpeningTimes> => {
  const failed = (error: unknown) =>
    console.error("Opening hours lookup failed:", error);
  let saved: z.infer<typeof savedSchema> | undefined;
  try {
    saved = savedSchema.parse(JSON.parse(localStorage.getItem(SAVED)!));
  } catch {
    // Nothing saved yet, or the browser blocks storage
  }
  try {
    if (!saved || now - saved.at > 30 * DAY)
      return await readTimes(await lookUp(now));
    if (now - saved.at > DAY) lookUp(now).catch(failed);
    return await readTimes(saved.tags);
  } catch (error) {
    failed(error);
    return {};
  }
};

/** True if a place has opening hours, but we don't know them */
export const hoursUnknown = (place: Location, times: OpeningTimes) =>
  !!place.osm && !times[place.id];

// Festive hours vary each year, so on any of these dates a place doesn't list, assume the worst rather than send someone to a locked door.
const SHUT = ["12-25", "12-26", "01-01"];
const EARLY_CLOSE = ["12-24", "12-31"];
// Days such as "Dec 25-26" or "Jan 01". Not the ends of a season, such as "Nov 01-Dec 24", or one year's dates.
const LISTED = /(?<!-|\d{4} )\b(Dec|Jan) (\d\d(?:[-,]\d\d)*)(?![-\d])/g;
const listsDay = (tag: string, day: string) =>
  [...tag.matchAll(LISTED)].some(([, month, days]) =>
    days.split(",").some((part) => {
      const [from, to = from] = part.split("-");
      const inMonth =
        day.startsWith(month === "Dec" ? "12" : "01") &&
        from <= day.slice(3) &&
        day.slice(3) <= to;
      return inMonth && Number(to) - Number(from) <= 7; // any longer is a season
    }),
  );
// Least time to get out of Holyrood Park before dark
export const DESCENT_MIN = 45;

const openingHours = (place: Location, date: string, times: OpeningTimes) => {
  if (!place.osm) return { from: 0, to: 24 * 60 };
  const hours = times[place.id];
  const day = date.slice(5);
  const assumed =
    !place.festiveAsUsual && !listsDay(hours?.prettifyValue() ?? "", day);
  if (!hours || (assumed && SHUT.includes(day))) return null;
  // The library reads and returns times on the device's own clock, whatever its time zone
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  const midnight = new Date(year, month - 1, dayOfMonth);
  const next = new Date(year, month - 1, dayOfMonth + 1);
  const minutes = (time: Date) =>
    time >= next ? 24 * 60 : time.getHours() * 60 + time.getMinutes();
  // shortcut: a place that shuts for lunch counts as open for its longest stretch, plan both when a place we list does
  const [longest] = hours
    .getOpenIntervals(midnight, next)
    .filter(([, , unsure]) => !unsure)
    .map(([from, to]) => ({ from: minutes(from), to: minutes(to) }))
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  if (!longest) return null;
  return {
    from: longest.from,
    to:
      assumed && EARLY_CLOSE.includes(day)
        ? Math.min(longest.to, 15 * 60)
        : longest.to,
  };
};

/**
 * When a place can be visited on a date, in minutes since midnight. Null when closed, or when we can't tell.
 * Holyrood Park needs daylight, including `walkBackMin` to get out.
 */
export const openOn = (
  place: Location,
  date: string,
  times: OpeningTimes,
  walkBackMin = 0,
) => {
  const hours = openingHours(place, date, times);
  if (!hours || !(place.holyroodPark || place.daylightOnly)) return hours;
  const { sunrise, sunset } = daylight(date);
  const dark = place.holyroodPark
    ? sunset - Math.max(DESCENT_MIN, walkBackMin)
    : sunset;
  return { from: Math.max(hours.from, sunrise), to: Math.min(hours.to, dark) };
};
