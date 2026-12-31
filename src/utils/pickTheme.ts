import type { Theme, Tour, Weather } from "../types";
import { daylight } from "./daylight";
import { DESCENT_MIN } from "./openingHours";
import { toMinutes, toTime } from "./time";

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
  return start <= sunset - 60 && end >= sunset + 10
    ? "sunset"
    : "old-and-new-town";
};

// "Not likely" rather than "no rain", because a day only counts as wet from a 50% chance, or 30% for storms
/** Why we picked this walk. Reads the planned stops, so it never promises something they don't have. */
export const explainPick = ({
  theme,
  date,
  weather,
  itinerary,
  origin,
}: Tour) => {
  const places = [
    ...(origin ? [origin] : []),
    ...itinerary.map((i) => i.location),
  ];
  if (!weather.available)
    // A visitor can ask for a place, or start from one, that isn't part of this theme
    return places.every((l) => l.themes.includes(theme))
      ? "We couldn't get a forecast for this date, so this walk stays in the city centre."
      : "We couldn't get a forecast for this date, so check the weather before you set off.";
  if (weather.wet)
    return itinerary.some((i) => i.location.indoor)
      ? "Wet weather is forecast, so this walk favours places indoors."
      : "Wet weather is forecast and these stops are all outdoors, so dress for rain.";
  const jacket = "Some rain or snow is possible, so bring a jacket.";
  if (theme === "nature") {
    if (itinerary.some((i) => i.location.holyroodPark))
      return weather.mayRain
        ? `${jacket} There's enough daylight for Holyrood Park.`
        : "Rain isn't likely and there's enough daylight for Holyrood Park.";
    return weather.mayRain
      ? jacket
      : "Rain isn't likely, so it's a good time to be outdoors.";
  }
  const { sunrise, sunset } = daylight(date);
  if (theme === "sunset")
    return `${weather.mayRain ? `${jacket} The` : "Rain isn't likely and the"} sun sets at ${toTime(sunset)}, so this walk gets you to a viewpoint in time.`;
  if (places.some((l) => l.holyroodPark))
    return `The sun sets at ${toTime(sunset)}, and this walk is out of Holyrood Park before then.`;
  return `Daylight is from ${toTime(sunrise)} to ${toTime(sunset)}, so this walk stays out of Holyrood Park.`;
};
