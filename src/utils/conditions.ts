import { z } from "zod";
import type { Weather } from "../types";

const NO_FORECAST: Weather = { available: false, summary: "No forecast yet" };

// WMO weather codes: https://open-meteo.com/en/docs
const describeCode = (code: number) => {
  if (code <= 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain showers";
  if (code <= 86) return "Snow showers";
  return "Thunderstorms";
};

const day = z.array(z.number().nullable()).length(1);
const forecastSchema = z.object({
  daily: z.object({
    weather_code: day,
    temperature_2m_min: day,
    temperature_2m_max: day,
    precipitation_probability_max: day,
    sunset: z.array(z.string().regex(/T\d{2}:\d{2}/).nullable()).length(1),
  }),
});

export const getWeather = async (date: string): Promise<Weather> => {
  const params = new URLSearchParams({
    latitude: "55.9533",
    longitude: "-3.1883",
    timezone: "Europe/London",
    daily: Object.keys(forecastSchema.shape.daily.shape).join(","),
    start_date: date,
    end_date: date,
  });

  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(4000),
    });
    // The date is already validated, so a 400 means it is beyond the forecast range.
    if (res.status === 400) return NO_FORECAST;
    if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);

    const { daily } = forecastSchema.parse(await res.json());
    const code = daily.weather_code[0];
    const min = daily.temperature_2m_min[0];
    const max = daily.temperature_2m_max[0];
    const wet = daily.precipitation_probability_max[0];
    if (code === null || min === null || max === null) return NO_FORECAST;

    const chance = wet === null ? "" : `, ${wet}% chance of rain or snow`;
    return {
      available: true,
      summary: `${describeCode(code)}, ${Math.round(min)} to ${Math.round(max)}°C${chance}`,
      wet: code >= 51 || (wet ?? 0) >= 50, // 51 and up is drizzle, rain, snow or storms
      sunset: daily.sunset[0]?.slice(11, 16),
    };
  } catch (error) {
    console.error("Weather lookup failed:", error);
    return { available: false, summary: "Forecast unavailable" };
  }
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
