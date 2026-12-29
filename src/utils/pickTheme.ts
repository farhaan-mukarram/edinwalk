import type { Theme, Tour, Weather } from "../types";
import { daylight } from "./daylight";
import { DESCENT_MIN } from "./openingHours";
import { edinburghClock, inEdinburgh, toMinutes, toTime } from "./time";

export const today = (now = new Date()) => inEdinburgh(now).slice(0, 10);

const nextHalfHour = (now: Date) =>
  toTime(Math.min(23.5 * 60, Math.ceil(toMinutes(edinburghClock(now)) / 30) * 30));

export const hasPassed = (date: string, startTime: string, now = new Date()) =>
  date === today(now) && startTime < edinburghClock(now);

/** The chosen start time, or the next half hour if that has already passed. */
export const notPast = (date: string, startTime: string, now = new Date()) =>
  hasPassed(date, startTime, now) ? nextHalfHour(now) : startTime;

export const tomorrowStart = (now = new Date()) => ({
  date: today(new Date(now.getTime() + 86_400_000)),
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

/** Why we picked this walk. Reads the planned stops, so it never promises something they don't have. */
export const explainPick = ({ theme, date, weather, itinerary }: Tour) => {
  if (!weather.available)
    return "There's no forecast for this date, so this walk stays in the city centre.";
  if (weather.wet)
    return itinerary.some((i) => i.location.indoor)
      ? "Wet weather is forecast, so this walk favours places indoors."
      : "Wet weather is forecast and no indoor stops fit this time, so dress for rain.";
  if (theme === "nature")
    return itinerary.some((i) => i.location.hill)
      ? "No rain is forecast and there's enough daylight for the hills."
      : "No rain is forecast, so it's a good time for views over the city.";
  const { sunrise, sunset } = daylight(date);
  if (theme === "sunset")
    return `No rain is forecast and the sun sets at ${toTime(sunset)}, so this walk gets you to a viewpoint in time.`;
  return `Daylight is from ${toTime(sunrise)} to ${toTime(sunset)}, so this walk stays off the hills.`;
};
