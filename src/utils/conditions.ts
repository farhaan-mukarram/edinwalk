import { z } from "zod";
import type { Weather } from "../types";

const NO_FORECAST = "No forecast yet";

// WMO weather codes, up to each number: https://open-meteo.com/en/docs
const SKIES: [upTo: number, label: string][] = [
  [1, "Mostly clear"],
  [2, "Partly cloudy"],
  [3, "Overcast"],
  [48, "Fog"],
  [57, "Drizzle"],
  [67, "Rain"],
  [77, "Snow"],
  [82, "Rain showers"],
  [86, "Snow showers"],
  [Infinity, "Thunderstorms"],
];

/** Every summary weatherDuring() can write, so the server can refuse anything else. Change them together. */
export const FORECAST_SUMMARY = new RegExp(
  `^(${SKIES.map(([, label]) => label).join("|")}), (-?\\d{1,2} to )?-?\\d{1,2}°C(, \\d{1,3}% chance of rain or snow)?$`,
);

const values = z.array(z.number().nullable());
const forecastSchema = z.object({
  hourly: z.object({
    weather_code: values,
    temperature_2m: values,
    precipitation_probability: values,
  }),
});

/** A day's forecast: one value for each hour, starting at midnight in Edinburgh. */
type Forecast = z.infer<typeof forecastSchema>["hourly"];

/** Returns the reason instead if there's no forecast. */
export const getForecast = async (date: string): Promise<Forecast | string> => {
  const params = new URLSearchParams({
    latitude: "55.9533",
    longitude: "-3.1883",
    timezone: "Europe/London",
    hourly: Object.keys(forecastSchema.shape.hourly.shape).join(","),
    start_date: date,
    end_date: date,
  });

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params}`,
      {
        signal: AbortSignal.timeout(4000),
      },
    );
    // The date is already validated, so a 400 means it is beyond the forecast range.
    if (res.status === 400) return NO_FORECAST;
    if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);
    return forecastSchema.parse(await res.json()).hourly;
  } catch (error) {
    console.error("Weather lookup failed:", error);
    return "Forecast unavailable";
  }
};

/** The weather between two times, in minutes since midnight. */
export const weatherDuring = (
  forecast: Forecast | string,
  { start, end }: { start: number; end: number },
): Weather => {
  if (typeof forecast === "string")
    return { available: false, summary: forecast };
  // Each value covers the hour before it, so a walk from 14:00 to 16:00 needs 15:00 and 16:00
  const first = Math.min(23, Math.floor(start / 60) + 1);
  const last = Math.min(23, Math.ceil(end / 60));
  const known = (hours: (number | null)[]) =>
    hours.slice(first, last + 1).filter((v) => v !== null);
  const codes = known(forecast.weather_code);
  const temperatures = known(forecast.temperature_2m);
  // The last day of a forecast can stop partway through
  if (Math.min(codes.length, temperatures.length) < last - first + 1)
    return { available: false, summary: NO_FORECAST };

  const code = Math.max(...codes); // higher codes are worse weather
  const min = Math.round(Math.min(...temperatures));
  const max = Math.round(Math.max(...temperatures));
  const chances = known(forecast.precipitation_probability);
  const chance = chances.length
    ? `, ${Math.max(...chances)}% chance of rain or snow`
    : "";
  const wetSky = code >= 51; // drizzle, rain, snow or storms
  const storms = code >= 95;
  const enough = storms ? 30 : 50; // more careful with storms, as some walks go up hills
  // Without a chance to go by, trust the type
  const wet = chances.length ? Math.max(...chances) >= enough : wetSky;
  return {
    available: true,
    summary: `${SKIES.find(([upTo]) => code <= upTo)![1]}, ${min === max ? "" : `${min} to `}${max}°C${chance}`,
    wet,
    mayRain: wetSky && !wet,
    storms,
  };
};

// A rule of thumb from season and weekday, not live data. The UI labels it as an estimate.
export const estimateCrowds = (date: string): string => {
  const d = new Date(date); // YYYY-MM-DD parses as UTC, so read it back as UTC
  const month = d.getUTCMonth() + 1;
  const dayOfMonth = d.getUTCDate();
  const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;

  const isHogmanay =
    (month === 12 && dayOfMonth >= 29) || (month === 1 && dayOfMonth === 1);
  if (month === 8 || isHogmanay) return "Very busy";

  const isHighSeason = [6, 7, 9, 12].includes(month);
  if (isHighSeason && isWeekend) return "Busy";
  return isHighSeason || isWeekend ? "Moderately busy" : "Fairly quiet";
};
