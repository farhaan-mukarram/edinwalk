import type { Theme, Tour, Weather } from "../types";
import { daylight } from "./daylight";
import { DESCENT_MIN } from "./openingHours";
import { edinburghClock, inEdinburgh, toMinutes, toTime } from "./time";

export const today = (now = new Date()) => inEdinburgh(now).slice(0, 10);

const nextHalfHour = (now: Date) =>
  toTime(Math.min(23.5 * 60, Math.ceil(toMinutes(edinburghClock(now)) / 30) * 30));

export const hasPassed = (date: string, startTime: string, now = new Date()) =>
  date < today(now) || (date === today(now) && startTime < edinburghClock(now));

/** The chosen start time, or the next half hour if that has already passed. */
export const notPast = (date: string, startTime: string, now = new Date()) =>
  hasPassed(date, startTime, now) ? nextHalfHour(now) : startTime;

export const tomorrowStart = (now = new Date()) => ({
  // By date, not by 24 hours: a day is 23 hours long when the clocks go forward
  date: new Date(Date.parse(today(now)) + 86_400_000).toISOString().slice(0, 10),
  startTime: "10:00",
});

/** The next half hour from 10am, or 10am tomorrow once it's 4pm. */
export const defaultStart = (now = new Date()) =>
  edinburghClock(now) < "16:00"
    ? { date: today(now), startTime: notPast(today(now), "10:00", now) }
    : tomorrowStart(now);

export const pickTheme = (
  weather: Weather,
  date: string,
  startTime: string,
  durationHours: number,
): Theme => {
  if (!weather.available) return "old-and-new-town";
  if (weather.wet) return "dark-history";
  const { sunrise, sunset } = daylight(date);
  const start = toMinutes(startTime);
  const end = start + durationHours * 60;
  if (start >= sunrise && end <= sunset - DESCENT_MIN) return "nature";
  return start <= sunset - 60 && end >= sunset + 10 ? "sunset" : "old-and-new-town";
};

// "Not likely" rather than "no rain", because a day only counts as wet from a 50% chance
/** Why we picked this walk. Reads the planned stops, so it never promises something they don't have. */
export const explainPick = ({ theme, date, weather, itinerary, origin }: Tour) => {
  const places = [...(origin ? [origin] : []), ...itinerary.map((i) => i.location)];
  if (!weather.available)
    // A visitor can ask for a place, or start from one, that isn't part of this theme
    return places.every((l) => l.themes.includes(theme))
      ? "There's no forecast for this date, so this walk stays in the city centre."
      : "There's no forecast for this date, so check the weather before you set off.";
  if (weather.wet)
    return itinerary.some((i) => i.location.indoor)
      ? "Wet weather is forecast, so this walk favours places indoors."
      : "Wet weather is forecast and these stops are all outdoors, so dress for rain.";
  if (theme === "nature")
    return itinerary.some((i) => i.location.holyroodPark)
      ? "Rain isn't likely and there's enough daylight for Holyrood Park."
      : "Rain isn't likely, so it's a good time to be outdoors.";
  const { sunrise, sunset } = daylight(date);
  if (theme === "sunset")
    return `Rain isn't likely and the sun sets at ${toTime(sunset)}, so this walk gets you to a viewpoint in time.`;
  if (places.some((l) => l.holyroodPark))
    return `The sun sets at ${toTime(sunset)}, and this walk is out of Holyrood Park before then.`;
  return `Daylight is from ${toTime(sunrise)} to ${toTime(sunset)}, so this walk stays out of Holyrood Park.`;
};
