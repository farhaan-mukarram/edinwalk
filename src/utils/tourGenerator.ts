import { EDINBURGH_LOCATIONS } from "../data/mockData";
import climbs from "../data/climbs.json";
import metres from "../data/walks.json";
import type { Location, Tour, TourPreferences, Weather } from "../types";
import { estimateCrowds } from "./conditions";
import { daylight } from "./daylight";
import { openOn } from "./openingHours";
import { explainPick, pickTheme } from "./pickTheme";
import { planRoute, timeRoute, type RouteInput, type Visit } from "./planRoute";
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

const climbBetween = (a: string, b: string) => {
  const all = climbs as unknown as Record<string, [up: number, down: number]>;
  return all[`${a}|${b}`]?.[0] ?? all[`${b}|${a}`][1];
};

// Scarf's rule: a metre up takes as long as about 8 on the flat
const effort = (a: string, b: string) => metresBetween(a, b) + 8 * climbBetween(a, b);

// A sunset walk arrives this long before the sun sets, and leaves this long after
const BEFORE_SUNSET = 20;
const AFTER_SUNSET = 10;

/** The part of the day a walk can use. A sunset walk is planned back from sunset. */
const walkWindow = ({ theme, date, startTime, durationHours }: TourPreferences) => {
  const start = toMinutes(startTime);
  const length = durationHours * 60;
  if (theme !== "sunset") return { start, end: start + length };
  const end = daylight(date).sunset + AFTER_SUNSET;
  return { start: Math.max(start, end - length), end };
};

/** A walk can't end up a hill, so this is the nearest place in the city to walk back to. */
const wayBack = (hill: Location) =>
  EDINBURGH_LOCATIONS.filter((l) => !l.hill).reduce((a, b) =>
    metresBetween(hill.id, b.id) < metresBetween(hill.id, a.id) ? b : a,
  );

/** 1 to 3, from how often people look the place up. */
const interest = ({ views }: Location) => (views > 100_000 ? 3 : views > 20_000 ? 2 : 1);

const place = (id: string) => EDINBURGH_LOCATIONS.find((l) => l.id === id)!;

const endsAtSunset = (route: Visit[]) => route.length > 0 && place(route.at(-1)!.id).sunsetView;

/** Sets off as late as possible, dropping stops (even shared ones) that would leave a long wait for sunset. */
const timeForSunset = (input: RouteInput, shared: Visit[] | null) => {
  let kept = shared && endsAtSunset(shared) ? shared : null;
  let { start } = input;
  for (;;) {
    let route = kept ?? planRoute({ ...input, start });
    if (!endsAtSunset(route)) return { route: [], start: input.start };
    const ids = route.map((v) => v.id);
    for (let later; (later = timeRoute({ ...input, start: start + 1 }, ids)); start++) route = later;
    const last = route.at(-1)!;
    const wait = last.arrive - last.walkMin - (route.at(-2)?.leave ?? start);
    if (wait <= 20) return { route, start };
    start = kept ? input.start : start + 1;
    kept = null;
  }
};

export const buildTour = (preferences: TourPreferences, weather: Weather): Tour => {
  const { theme, date, startPoint } = preferences;
  const pace = PACE[preferences.pace];
  const { start: earliest, end: latest } = walkWindow(preferences);
  const walkMin = (a: string, b: string) =>
    Math.ceil(effort(a, b) / ((pace.kmh * 1000) / 60));
  const walkBackMin = (l: Location) => (l.hill ? walkMin(l.id, wayBack(l).id) : 0);
  const input: RouteInput = {
    start: earliest,
    end: latest,
    origin: startPoint,
    walkMin,
    candidates: EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme)).map((l) => {
      if (theme === "sunset" && l.sunsetView)
        // Worth more than everything else together, and nothing can follow it
        return {
          id: l.id,
          visitMin: BEFORE_SUNSET + AFTER_SUNSET,
          value: 100,
          open: { from: latest - BEFORE_SUNSET - AFTER_SUNSET, to: latest },
        };
      const visitMin = l.guided ? l.visitMin : Math.round((l.visitMin * pace.visit) / 5) * 5;
      return {
        id: l.id,
        visitMin,
        value: interest(l) * (weather.wet && l.indoor ? 2 : 1),
        open: openOn(l, date, walkBackMin(l), visitMin),
        cantBeFirst: l.hill,
        walkBackMin: walkBackMin(l),
      };
    }),
  };
  const { stops } = preferences;
  const kept = stops ? timeRoute(input, stops) : null;
  const { route, start } =
    theme === "sunset" ? timeForSunset(input, kept) : { route: kept ?? planRoute(input), start: earliest };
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
    replanned: stops !== undefined && stops.join() !== route.map((v) => v.id).join(),
    start: toTime(start),
    end: toTime(end),
    totalDistanceKm: Number((distance / 1000).toFixed(1)),
    theme,
    date,
    weather,
    crowds: estimateCrowds(date),
    tipsAvailable: false,
  };
};

/** Our pick for the visitor, or another walk if none of its stops fit their time and starting point. */
export const recommendTour = (options: Omit<TourPreferences, "theme">, weather: Weather) => {
  const pick = pickTheme(weather, options.date, options.startTime, options.durationHours);
  const tour = buildTour({ ...options, theme: pick }, weather);
  if (tour.itinerary.length) return { tour, reason: explainPick(tour) };
  for (const theme of ["old-and-new-town", "dark-history", "nature"] as const) {
    const other = buildTour({ ...options, theme }, weather);
    if (other.itinerary.length)
      return { tour: other, reason: "This walk fits the time and starting point you chose." };
  }
  return { tour, reason: undefined };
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
