import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import type { Location, Tour, TourPreferences, Weather } from "../types";
import { estimateCrowds } from "./conditions";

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
  const startId =
    preferences.startPoint ??
    THEMES.find((theme) => theme.id === preferences.theme)?.start;
  const startLocation =
    EDINBURGH_LOCATIONS.find((loc) => loc.id === startId) ||
    EDINBURGH_LOCATIONS[0];
  const unvisited = EDINBURGH_LOCATIONS.filter(
    (loc) =>
      loc.themes.includes(preferences.theme) && loc.id !== startLocation.id,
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

export const buildTour = (
  preferences: TourPreferences,
  weather: Weather,
): Tour => {
  const { stops, totalDistance } = getRoute(preferences);
  const walkingMin =
    (totalDistance / PACE[preferences.pace].walkingKmh) * 60;
  const visitMin = Math.max(
    15,
    Math.floor((preferences.durationHours * 60 - walkingMin) / stops.length),
  );

  return {
    itinerary: stops.map((location) => ({
      location,
      estimatedTimeMin: visitMin,
    })),
    totalDistanceKm: Number(totalDistance.toFixed(2)),
    totalDurationMin: Math.round(visitMin * stops.length + walkingMin),
    theme: preferences.theme,
    date: preferences.date,
    weather,
    crowds: estimateCrowds(preferences.date),
    tipsAvailable: false,
  };
};

/** Returns the tour with AI tips, or unchanged if they aren't available. */
export const addTips = async (
  tour: Tour,
  preferences: TourPreferences,
): Promise<Tour> => {
  // Development only: a production build drops this branch, so the API key never ships.
  if (import.meta.env.DEV) {
    try {
      const { getTips } = await import("./tips");
      const stops = tour.itinerary.map((item) => item.location);
      const tips = await getTips(preferences, stops, tour.weather, tour.crowds);
      return {
        ...tour,
        tipsAvailable: true,
        itinerary: tour.itinerary.map((item) => {
          const tip = tips.get(item.location.id);
          return {
            ...item,
            weatherAdvice: tour.weather.available
              ? (tip?.weatherAdvice ?? undefined)
              : undefined,
            crowdAdvice: tip?.crowdAdvice,
          };
        }),
      };
    } catch (error) {
      console.error("AI tips failed, returning the route without them:", error);
    }
  }
  return tour;
};
