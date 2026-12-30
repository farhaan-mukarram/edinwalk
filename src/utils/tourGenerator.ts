import { EDINBURGH_LOCATIONS } from "../data/mockData";
import climbs from "../data/climbs.json";
import metres from "../data/walks.json";
import type { Location, Theme, Tour, TourPreferences, Weather } from "../types";
import { estimateCrowds } from "./conditions";
import { daylight } from "./daylight";
import { openOn } from "./openingHours";
import { explainPick, pickTheme } from "./pickTheme";
import { planRoute, timeRoute, type RouteInput, type Visit } from "./planRoute";
import { toMinutes, toTime } from "./time";

/** An easy walking speed, so nobody has to rush. Shown to visitors. */
export const WALKING_KMH = 4;

const metresBetween = (a: string, b: string) => {
  const walks: Record<string, number> = metres;
  return walks[`${a}|${b}`] ?? walks[`${b}|${a}`];
};

/** Metres of climb on the way from a to b */
export const climbBetween = (a: string, b: string) => {
  const all = climbs as unknown as Record<string, [up: number, down: number]>;
  return all[`${a}|${b}`]?.[0] ?? all[`${b}|${a}`][1];
};

// Scarf's rule: a metre up takes as long as about 8 on the flat
const effort = (a: string, b: string) => metresBetween(a, b) + 8 * climbBetween(a, b);

// A sunset walk arrives this long before the sun sets, and leaves this long after
const BEFORE_SUNSET = 20;
const AFTER_SUNSET = 10;

/** The part of the day a walk can use. A sunset walk is planned back from sunset. */
export const walkWindow = ({ theme, date, startTime, durationHours }: Omit<TourPreferences, "theme"> & { theme?: Theme }) => {
  const start = toMinutes(startTime);
  const length = durationHours * 60;
  if (theme !== "sunset") return { start, end: start + length };
  const end = daylight(date).sunset + AFTER_SUNSET;
  return { start: Math.max(start, end - length), end };
};

/** A walk can't end out in Holyrood Park, so this is the nearest place in the city to walk back to. */
const wayBack = (park: Location) =>
  EDINBURGH_LOCATIONS.filter((l) => !l.holyroodPark).reduce((a, b) =>
    metresBetween(park.id, b.id) < metresBetween(park.id, a.id) ? b : a,
  );

/** 1 to 3, from how often people look the place up. */
const interest = ({ views }: Location) => (views > 100_000 ? 3 : views > 20_000 ? 2 : 1);

// Worth more than every other stop together
const COMPULSORY = 1000;

const place = (id: string) => EDINBURGH_LOCATIONS.find((l) => l.id === id)!;

// Longest wait outside a stop before we'd rather leave it out
const MAX_WAIT = 20;

/** Plans backwards from sunset, so the walk sets off as late as it can. Swaps shared stops that no longer fit. */
const planToSunset = (input: RouteInput, shared?: string[]) => {
  const { origin, walkMin } = input;
  const walkFromOrigin = (id: string) => (origin && origin !== id ? walkMin(origin, id) : 0);
  const backwards: RouteInput = {
    start: -input.end,
    end: -input.start,
    maxWait: input.maxWait,
    walkMin: (from, to) => walkMin(to, from),
    candidates: input.candidates.map(({ id, visitMin, value, open, cantBeFirst }) => ({
      id,
      visitMin,
      value,
      open: open && { from: -open.to, to: -open.from },
      // The end of the backwards walk is where the real one sets off
      walkBackMin: !origin && cantBeFirst ? Infinity : walkFromOrigin(id),
    })),
  };
  const endsAtView = (id?: string) => id !== undefined && place(id).sunsetView;
  const kept = shared && endsAtView(shared.at(-1)) ? timeRoute(backwards, [...shared].reverse()) : null;
  const route = (kept ?? planRoute(backwards)).reverse().map(
    (v, i, all): Visit => ({
      id: v.id,
      walkMin: i ? walkMin(all[i - 1].id, v.id) : walkFromOrigin(v.id),
      arrive: -v.leave,
      leave: -v.arrive,
    }),
  );
  return endsAtView(route.at(-1)?.id) ? route : [];
};

export const buildTour = (preferences: TourPreferences, weather: Weather): Tour => {
  const { theme, date, startPoint, mustInclude } = preferences;
  const { start: earliest, end: latest } = walkWindow(preferences);
  const walkMin = (a: string, b: string) =>
    Math.ceil(effort(a, b) / ((WALKING_KMH * 1000) / 60));
  const walkBackMin = (l: Location) => (l.holyroodPark ? walkMin(l.id, wayBack(l).id) : 0);
  const input: RouteInput = {
    start: earliest,
    end: latest,
    maxWait: MAX_WAIT,
    origin: startPoint,
    walkMin,
    candidates: EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme) || l.id === mustInclude).map((l) => {
      if (theme === "sunset" && l.sunsetView)
        // Nothing can follow it, because the walk ends here
        return {
          id: l.id,
          visitMin: BEFORE_SUNSET + AFTER_SUNSET,
          value: 2 * COMPULSORY,
          open: { from: latest - BEFORE_SUNSET - AFTER_SUNSET, to: latest },
        };
      return {
        id: l.id,
        visitMin: l.visitMin,
        value: l.id === mustInclude ? COMPULSORY : interest(l) * (weather.wet && l.indoor ? 4 : 1),
        open: openOn(l, date, walkBackMin(l), l.visitMin),
        cantBeFirst: l.holyroodPark,
        // The way there needs daylight too. A sunset walk is never long enough to begin before sunrise.
        setOffFrom: l.holyroodPark ? daylight(date).sunrise : undefined,
        walkBackMin: walkBackMin(l),
      };
    }),
  };
  const { stops } = preferences;
  const route =
    theme === "sunset"
      ? planToSunset(input, stops)
      : ((stops && timeRoute(input, stops)) ?? planRoute(input));
  // A sunset walk sets off just in time. The others start when asked.
  const setOff = theme === "sunset" && route.length ? route[0].arrive - route[0].walkMin : earliest;
  // Setting off from Holyrood Park has the same daylight limits as stopping there
  const origin = startPoint ? place(startPoint) : undefined;
  const light = origin?.holyroodPark && openOn(origin, date, walkBackMin(origin));
  if (light && (setOff < light.from || setOff > light.to)) route.length = 0;
  const start = route.length ? setOff : earliest;
  const last = route.length ? place(route.at(-1)!.id) : undefined;
  const backTo = last?.holyroodPark ? wayBack(last) : undefined;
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
    origin: startPoint !== route[0]?.id ? origin : undefined,
    walkBack: last && backTo && { id: backTo.id, to: backTo.name, min: walkBackMin(last) },
    leftOut: mustInclude && !route.some((v) => v.id === mustInclude) ? place(mustInclude) : undefined,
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

/** Our pick for the visitor, or another walk if ours leaves out the place they asked for or has no stops. */
export const recommendTour = (options: Omit<TourPreferences, "theme">, weather: Weather) => {
  const pick = pickTheme(weather, options.date, options.startTime, options.durationHours);
  const asked = options.mustInclude ? place(options.mustInclude) : undefined;
  const others: Theme[] = ["old-and-new-town", "dark-history", "nature"];
  // Themes that suit the place they asked for come first, starting with our pick. A sunset walk is only
  // ever our pick, because it would move the walk to another time of day.
  const themes = new Set([pick, ...others]);
  const order = [...themes].sort((a, b) =>
    asked ? Number(asked.themes.includes(b)) - Number(asked.themes.includes(a)) : 0,
  );
  let fallback: Tour | undefined;
  for (const theme of order) {
    const tour = buildTour({ ...options, theme }, weather);
    if (!tour.itinerary.length) continue;
    if (!tour.leftOut) {
      if (theme === pick) return { tour, reason: explainPick(tour) };
      return {
        tour,
        reason: asked
          ? `This walk includes ${asked.name}, as you asked.`
          : "This walk fits the time and starting point you chose.",
      };
    }
    if (!fallback || theme === pick) fallback = tour;
  }
  if (!fallback) return { tour: buildTour({ ...options, theme: pick }, weather), reason: undefined };
  return { tour: fallback, reason: fallback.theme === pick ? explainPick(fallback) : undefined };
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
      if (!stops.some((stop) => tips.has(stop.id))) throw new Error("No tips for these stops");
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
