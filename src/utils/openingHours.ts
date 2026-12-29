import type { Location } from "../types";
import { daylight } from "./daylight";
import { toMinutes } from "./time";

const within = (day: string, from: string, to: string) =>
  from <= to ? day >= from && day <= to : day >= from || day <= to;

// Festive hours vary each year, so assume the worst rather than send someone to a locked door.
const SHUT = ["12-25", "12-26", "01-01"];
// Least time to get out of Holyrood Park before dark
export const DESCENT_MIN = 45;
const EARLY_CLOSE = ["12-24", "12-31"];

const openingHours = (place: Location, date: string, visitMin: number) => {
  if (!place.hours) return { from: 0, to: 24 * 60 };
  const day = date.slice(5);
  const assumed = !place.festiveHoursKnown;
  if ((assumed && SHUT.includes(day)) || place.closed?.some(([from, to]) => within(day, from, to))) return null;
  const weekday = new Date(date).getUTCDay();
  const hours = place.hours.find(
    (h) => (!h.days || h.days.includes(weekday)) && (!h.from || !h.to || within(day, h.from, h.to)),
  );
  if (!hours) return null;
  const close = Math.min(
    toMinutes(hours.close),
    hours.lastEntry ? toMinutes(hours.lastEntry) + visitMin : Infinity,
  );
  return {
    from: toMinutes(hours.open),
    to: assumed && EARLY_CLOSE.includes(day) ? Math.min(close, 15 * 60) : close,
  };
};

/**
 * When a place can be visited on a date, in minutes since midnight. Null when closed.
 * Leaving by `to` also means arriving by the last entry, for a visit of `visitMin`.
 * Holyrood Park needs daylight, including `walkBackMin` to get out.
 */
export const openOn = (place: Location, date: string, walkBackMin = 0, visitMin = place.visitMin) => {
  const hours = openingHours(place, date, visitMin);
  if (!hours || !(place.holyroodPark || place.daylightOnly)) return hours;
  const { sunrise, sunset } = daylight(date);
  const dark = place.holyroodPark ? sunset - Math.max(DESCENT_MIN, walkBackMin) : sunset;
  return { from: Math.max(hours.from, sunrise), to: Math.min(hours.to, dark) };
};
