import type { Theme, Weather } from "../types";

// "YYYY-MM-DD HH:MM:SS" in Edinburgh, wherever the visitor's device is.
const inEdinburgh = (time: Date) =>
  time.toLocaleString("sv-SE", { timeZone: "Europe/London" });

export const today = (now = new Date()) => inEdinburgh(now).slice(0, 10);

/** Today, or tomorrow from 6pm. */
export const defaultDate = (now = new Date()) =>
  Number(inEdinburgh(now).slice(11, 13)) < 18
    ? today(now)
    : today(new Date(now.getTime() + 86_400_000));

const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const pickTheme = (
  weather: Weather,
  date: string,
  durationHours: number,
  now = new Date(),
): { theme: Theme; reason: string } => {
  if (!weather.available)
    return {
      theme: "old-and-new-town",
      reason: "There's no forecast for this date, so this walk stays in the city centre.",
    };
  if (weather.wet)
    return {
      theme: "dark-history",
      reason: "Wet weather is forecast, and this walk has stops where you can get indoors.",
    };

  const daylightLeft =
    weather.sunset && date === today(now)
      ? minutes(weather.sunset) - minutes(inEdinburgh(now).slice(11, 16))
      : Infinity;
  if (daylightLeft < durationHours * 60)
    return {
      theme: "old-and-new-town",
      reason: `Sunset is at ${weather.sunset}, so this walk stays off the hills.`,
    };
  return {
    theme: "nature",
    reason: "No rain is forecast and there's enough daylight for the hills.",
  };
};
