import { EDINBURGH_LOCATIONS } from "../data/mockData";
import metres from "../data/walks.json";
import type { Location, Tour, TourPreferences, Weather } from "../types";
import { estimateCrowds } from "./conditions";
import { openOn } from "./openingHours";
import { planRoute, timeRoute, type RouteInput } from "./planRoute";
import { toMinutes, toTime } from "./time";

const PACE = {
  relaxed: { visit: 1.3, kmh: 3 },
  moderate: { visit: 1, kmh: 4.5 },
  brisk: { visit: 0.7, kmh: 6 },
};

const metresBetween = (a: string, b: string) => {
  const walks: Record<string, number> = metres;
  return walks[`${a}|${b}`] ?? walks[`${b}|${a}`];
};

/** A walk can't end up a hill, so this is the nearest place in the city to walk back to. */
const wayBack = (hill: Location) =>
  EDINBURGH_LOCATIONS.filter((l) => !l.hill).reduce((a, b) =>
    metresBetween(hill.id, b.id) < metresBetween(hill.id, a.id) ? b : a,
  );

/** 1 to 3, from how often people look the place up. */
const interest = ({ views }: Location) => (views > 100_000 ? 3 : views > 20_000 ? 2 : 1);

export const buildTour = (preferences: TourPreferences, weather: Weather): Tour => {
  const { theme, date, startPoint, startTime, durationHours } = preferences;
  const pace = PACE[preferences.pace];
  const start = toMinutes(startTime);
  const walkMin = (a: string, b: string) =>
    Math.ceil(metresBetween(a, b) / ((pace.kmh * 1000) / 60));
  const walkBackMin = (l: Location) => (l.hill ? walkMin(l.id, wayBack(l).id) : 0);
  const input: RouteInput = {
    start,
    end: start + durationHours * 60,
    origin: startPoint,
    walkMin,
    candidates: EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme)).map((l) => ({
      id: l.id,
      visitMin: l.guided ? l.visitMin : Math.round((l.visitMin * pace.visit) / 5) * 5,
      value: interest(l) * (weather.wet && l.indoor ? 2 : 1),
      open: openOn(l, date, walkBackMin(l)),
      cantBeFirst: l.hill,
      walkBackMin: walkBackMin(l),
    })),
  };
  const kept = preferences.stops && timeRoute(input, preferences.stops);
  const route = kept || planRoute(input);

  const place = (id: string) => EDINBURGH_LOCATIONS.find((l) => l.id === id)!;
  const last = route.length ? place(route.at(-1)!.id) : undefined;
  const backTo = last?.hill ? wayBack(last) : undefined;
  const path = [startPoint, ...route.map((v) => v.id), backTo?.id].filter((id) => id !== undefined);
  const distance = path.slice(1).reduce(
    (sum, id, i) => sum + (id === path[i] ? 0 : metresBetween(path[i], id)),
    0,
  );
  const end = (route.at(-1)?.leave ?? start) + (last ? walkBackMin(last) : 0);

  return {
    itinerary: route.map((v, i) => ({
      location: place(v.id),
      arrival: toTime(v.arrive),
      visitMin: v.leave - v.arrive,
      walkMin: v.walkMin,
      waitMin: v.arrive - v.walkMin - (route[i - 1]?.leave ?? start),
    })),
    origin: startPoint && startPoint !== route[0]?.id ? place(startPoint) : undefined,
    walkBack: last && backTo && { to: backTo.name, min: walkBackMin(last) },
    replanned: Boolean(preferences.stops && !kept),
    end: toTime(end),
    totalDistanceKm: Number((distance / 1000).toFixed(1)),
    theme,
    date,
    weather,
    crowds: estimateCrowds(date),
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
