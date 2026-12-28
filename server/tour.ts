import { anthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { EDINBURGH_LOCATIONS } from "../src/data/mockData.js";
import type { Location, Tour, TourPreferences } from "../src/types/index.js";
import { estimateCrowds, getWeather, type Weather } from "./conditions.js";

const PACE = {
  relaxed: { avgVisit: 60, walkingKmh: 3 },
  moderate: { avgVisit: 45, walkingKmh: 4.5 },
  brisk: { avgVisit: 25, walkingKmh: 6 },
};

const getDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// shortcut: straight-line, nearest-stop-first and can overrun short tours, replace with planRoute() in Phase 2
const getRoute = (preferences: TourPreferences) => {
  let filteredLocations = EDINBURGH_LOCATIONS.filter((loc) =>
    loc.themes.includes(preferences.theme),
  );

  if (filteredLocations.length < 3) {
    const historyLocs = EDINBURGH_LOCATIONS.filter(
      (loc) =>
        loc.themes.includes("history") && !filteredLocations.includes(loc),
    );
    filteredLocations = [...filteredLocations, ...historyLocs].slice(0, 5);
  }

  const startLocation =
    EDINBURGH_LOCATIONS.find((loc) => loc.id === preferences.startPoint) ||
    EDINBURGH_LOCATIONS[0];
  const unvisited = filteredLocations.filter(
    (loc) => loc.id !== startLocation.id,
  );
  const stops: Location[] = [startLocation];

  let currentLoc = startLocation;
  let totalDistance = 0;
  const maxStops = Math.max(
    3,
    Math.floor(
      (preferences.durationHours * 60) /
        (PACE[preferences.pace].avgVisit + 15),
    ),
  );

  while (unvisited.length > 0 && stops.length < maxStops) {
    let nearestIdx = 0;
    let nearestDist = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const dist = getDistance(
        currentLoc.lat,
        currentLoc.lng,
        unvisited[i].lat,
        unvisited[i].lng,
      );
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = i;
      }
    }

    currentLoc = unvisited.splice(nearestIdx, 1)[0];
    totalDistance += nearestDist;
    stops.push(currentLoc);
  }

  return { stops, totalDistance };
};

const tipsSchema = z.object({
  stops: z.array(
    z.object({
      id: z.string(),
      weatherAdvice: z.string().nullable(),
      crowdAdvice: z.string(),
    }),
  ),
});

const getTips = async (
  preferences: TourPreferences,
  stops: Location[],
  weather: Weather,
  crowds: string,
) => {
  const { output } = await generateText({
    model: anthropic("claude-haiku-5-5"),
    output: Output.object({ schema: tipsSchema }),
    providerOptions: { anthropic: { effort: "low" } },
    maxOutputTokens: 4000,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(20_000),
    prompt: `Write short, practical tips for each stop on an Edinburgh walking tour. The route is already fixed.

Theme: ${preferences.theme}
Date: ${preferences.date}
Pace: ${preferences.pace}
Weather forecast: ${weather.available ? weather.summary : "not available"}
Crowd estimate, based on season and weekday only: ${crowds}

Stops:
${stops.map((s) => `- ${s.id}: ${s.name}. ${s.description}`).join("\n")}

Return one entry per stop, using its exact id.
- weatherAdvice: how to handle the forecast at this stop, 12 words at most. Use null if the forecast is not available.
- crowdAdvice: how to handle the expected crowds at this stop, 12 words at most.
Do not state opening hours, prices or events, because you have no data on them.`,
  });
  return new Map(output.stops.map((tip) => [tip.id, tip]));
};

export const createTour = async (
  preferences: TourPreferences,
): Promise<Tour> => {
  const { stops, totalDistance } = getRoute(preferences);
  const crowds = estimateCrowds(preferences.date);
  const weather = await getWeather(preferences.date);

  const tips = await getTips(preferences, stops, weather, crowds).catch(
    (error) => {
      console.error("AI tips failed, returning the route without them:", error);
      return null;
    },
  );

  const walkingMin =
    (totalDistance / PACE[preferences.pace].walkingKmh) * 60;
  const visitMin = Math.max(
    15,
    Math.floor((preferences.durationHours * 60 - walkingMin) / stops.length),
  );

  return {
    id: crypto.randomUUID(),
    itinerary: stops.map((location) => {
      const tip = tips?.get(location.id);
      return {
        location,
        estimatedTimeMin: visitMin,
        weatherAdvice: weather.available
          ? (tip?.weatherAdvice ?? undefined)
          : undefined,
        crowdAdvice: tip?.crowdAdvice,
      };
    }),
    totalDistanceKm: Number(totalDistance.toFixed(2)),
    totalDurationMin: Math.round(visitMin * stops.length + walkingMin),
    theme: preferences.theme,
    date: preferences.date,
    weather,
    crowds,
    tipsAvailable: tips !== null,
  };
};
