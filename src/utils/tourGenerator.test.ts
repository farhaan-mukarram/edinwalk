import { generateText } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TourPreferences } from "../types";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import { PHOTOS } from "../data/photos";
import { estimateCrowds, getForecast, weatherDuring } from "./conditions";
import { defaultStart, explainPick, hasPassed, notPast, pickTheme } from "./pickTheme";
import { addressQuery, fromQuery, fromSaved, isWalkLink, shareQuery, toQuery } from "./share";
import { addTips, buildTour, recommendTour, walkWindow } from "./tourGenerator";

vi.mock("ai", async (original) => ({
  ...(await original<typeof import("ai")>()),
  generateText: vi.fn(),
}));

const prefs: TourPreferences = {
  startPoint: "edinburgh-castle",
  theme: "old-and-new-town",
  durationHours: 3,
  date: "2099-06-01",
  startTime: "10:00",
};

const now = new Date("2026-12-29T12:00:00Z");

const generateTour = async (p: TourPreferences) =>
  addTips(buildTour(p, weatherDuring(await getForecast(p.date), walkWindow(p))), p);

const forecast = () =>
  Response.json({
    hourly: {
      weather_code: Array(24).fill(61),
      temperature_2m: Array.from({ length: 24 }, (_, hour) => hour - 7.8),
      precipitation_probability: Array(24).fill(70),
    },
  });

const tips = {
  output: {
    stops: [
      ...EDINBURGH_LOCATIONS.map(({ id }) => ({ id, weatherAdvice: "Bring a coat.", crowdAdvice: "Go early." })),
      { id: "invented-place", weatherAdvice: "x", crowdAdvice: "x" },
    ],
  },
} as unknown as Awaited<ReturnType<typeof generateText>>;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => forecast()));
  vi.mocked(generateText).mockReset().mockResolvedValue(tips);
});

test("returns the forecast and tips, ignoring places the AI invents", async () => {
  const tour = await generateTour(prefs);
  expect(tour.weather.summary).toBe("Rain, 3 to 5°C, 70% chance of rain or snow");
  expect(tour.weather).toMatchObject({ wet: true });
  expect(tour.itinerary[0].weatherAdvice).toBe("Bring a coat.");
  expect(tour.itinerary.map((i) => i.location.id)).not.toContain("invented-place");
  expect(tour.tipsAvailable).toBe(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

test("never calls the AI in production", async () => {
  vi.stubEnv("DEV", false);
  const tour = await generateTour(prefs);
  expect(tour.itinerary.length).toBeGreaterThan(1);
  expect(tour.tipsAvailable).toBe(false);
  expect(generateText).not.toHaveBeenCalled();
});

test("still returns the route when the AI fails", async () => {
  vi.mocked(generateText).mockRejectedValue(new Error("down"));
  const tour = await generateTour(prefs);
  expect(tour.itinerary.length).toBeGreaterThan(1);
  expect(tour.tipsAvailable).toBe(false);
  expect(tour.itinerary[0].crowdAdvice).toBeUndefined();
});

test.each([
  [400, "No forecast yet"],
  [500, "Forecast unavailable"],
])("weather status %i says %s and drops weather tips", async (status, summary) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));
  const tour = await generateTour(prefs);
  expect(tour.weather).toEqual({ available: false, summary });
  expect(tour.itinerary[0].weatherAdvice).toBeUndefined();
  expect(tour.itinerary[0].crowdAdvice).toBe("Go early.");
});

test.each([
  ["2027-08-11", "Very busy"],
  ["2026-12-31", "Very busy"],
  ["2027-07-03", "Busy"],
  ["2027-07-07", "Moderately busy"],
  ["2027-02-06", "Moderately busy"],
  ["2027-02-03", "Fairly quiet"],
])("estimates crowds for %s as %s", (date, expected) => {
  expect(estimateCrowds(date)).toBe(expected);
});

test.each(THEMES)("$label has enough places and a walk that stays on theme", ({ id }) => {
  const places = EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(id));
  expect(places.length).toBeGreaterThanOrEqual(6);
  const tour = buildTour({ ...prefs, startPoint: undefined, theme: id }, dry);
  expect(tour.itinerary.length).toBeGreaterThan(1);
  expect(tour.itinerary.every((i) => i.location.themes.includes(id))).toBe(true);
});

test("only the weather during the walk counts", () => {
  const hours = (value: number | null) => Array<number | null>(24).fill(value);
  // Each value covers the hour before it, so this is rain from 13:00 to 14:00
  const rain = { weather_code: hours(1).fill(61, 14, 15), temperature_2m: hours(5), precipitation_probability: hours(10) };
  const wet = (start: number, end: number) => weatherDuring(rain, { start: start * 60, end: end * 60 }).wet;
  expect([wet(11, 13), wet(12, 13.5), wet(13, 14), wet(13.75, 15), wet(14, 16)]).toEqual([false, true, true, true, false]);
  expect(weatherDuring(rain, { start: 1425, end: 1665 }).summary).toBe("Mostly clear, 5°C, 10% chance of rain or snow"); // runs past midnight
  const stops = { ...rain, weather_code: hours(null).fill(1, 0, 13) }; // nothing after 12:00
  expect(weatherDuring(stops, { start: 600, end: 720 }).available).toBe(true);
  expect(weatherDuring(stops, { start: 660, end: 780 })).toEqual({ available: false, summary: "No forecast yet" });
  const noChance = weatherDuring({ ...rain, precipitation_probability: hours(null) }, { start: 600, end: 720 });
  expect(noChance).toEqual({ available: true, summary: "Mostly clear, 5°C", wet: false });
});

const dry = { available: true, summary: "", wet: false };
test.each([
  ["dry with daylight", dry, "10:00", 2, "nature"],
  ["dry and out at sunset", dry, "14:00", 2, "sunset"],
  ["dry but after dark", dry, "18:00", 2, "old-and-new-town"],
  ["dry with too little time to get down", dry, "13:15", 2, "old-and-new-town"],
  ["dry but before sunrise", dry, "07:00", 2, "old-and-new-town"],
  ["wet", { ...dry, wet: true }, "10:00", 2, "dark-history"],
  ["no forecast", { available: false, summary: "" }, "10:00", 2, "old-and-new-town"],
])("picks a theme when %s", (_, weather, time, hours, expected) => {
  expect(pickTheme(weather, "2026-12-29", time, hours)).toBe(expected);
});

test("defaults to the next half hour, or 10am tomorrow from 4pm, in Edinburgh time", () => {
  expect(defaultStart(new Date("2026-07-01T06:00:00Z"))).toEqual({ date: "2026-07-01", startTime: "10:00" });
  expect(defaultStart(new Date("2026-07-01T14:59:00Z"))).toEqual({ date: "2026-07-01", startTime: "16:00" });
  expect(defaultStart(new Date("2026-07-01T15:00:00Z"))).toEqual({ date: "2026-07-02", startTime: "10:00" });
});

test("the reason matches the planned stops", () => {
  const reason = (theme: "dark-history" | "nature", wet: boolean, startTime: string, durationHours: number) =>
    explainPick(buildTour({ ...prefs, startPoint: undefined, date: "2027-02-02", theme, startTime, durationHours }, { ...dry, wet }));
  expect(reason("dark-history", true, "10:00", 2)).toContain("favours places indoors");
  expect(reason("dark-history", true, "19:00", 2)).toContain("all outdoors");
  expect(reason("nature", false, "10:00", 4)).toContain("enough daylight for Holyrood Park");
  expect(reason("nature", false, "10:00", 1)).not.toContain("Holyrood Park");
});

test("any place can be asked for, and our pick suits it", () => {
  // A Saturday in July, when everywhere is open
  const options = { ...prefs, startPoint: undefined, date: "2027-07-10", durationHours: 6 };
  for (const { id, name, themes } of EDINBURGH_LOCATIONS)
    for (const wet of [false, true]) {
      const { tour, reason } = recommendTour({ ...options, mustInclude: id }, { ...dry, wet });
      expect(tour.itinerary.map((i) => i.location.id)).toContain(id);
      expect(tour.leftOut).toBeUndefined();
      expect(themes).toContain(tour.theme);
      expect(reason).toMatch(new RegExp(`includes ${name}|forecast|likely`));
    }
});

test("a place asked for joins a theme it isn't part of, sunset walks included", () => {
  const options = { ...prefs, startPoint: undefined, date: "2027-07-10", durationHours: 4, mustInclude: "surgeons-hall" };
  for (const { id: theme } of THEMES) {
    const tour = buildTour({ ...options, theme }, dry);
    const ids = tour.itinerary.map((i) => i.location.id);
    if (theme === "sunset") {
      expect(tour.leftOut?.id).toBe("surgeons-hall"); // closes hours before sunset
      expect(ids.at(-1)).toBe("calton-hill");
    } else expect(ids).toContain("surgeons-hall");
  }
});

test("a place that's closed is left out, and the walk still goes ahead", () => {
  const options = { ...prefs, startPoint: undefined, date: "2027-01-02", mustInclude: "surgeons-hall" };
  const { tour } = recommendTour(options, { ...dry, wet: true });
  expect(tour.leftOut?.id).toBe("surgeons-hall");
  expect(tour.theme).toBe("dark-history");
  expect(tour.itinerary.length).toBeGreaterThan(0);
});

test("a wet walk goes indoors whenever a short one could", () => {
  for (const startTime of ["10:00", "12:00", "15:00"])
    for (const durationHours of [1, 2, 4]) {
      const tour = buildTour({ ...prefs, startPoint: undefined, date: "2027-02-03", theme: "dark-history", startTime, durationHours }, { ...dry, wet: true });
      expect(tour.itinerary.some((i) => i.location.indoor)).toBe(true);
    }
});

test("tomorrow is the next day, even when the clocks go forward", () => {
  expect(defaultStart(new Date("2027-03-27T23:30:00Z")).date).toBe("2027-03-28");
  expect(defaultStart(new Date("2027-10-30T22:30:00Z")).date).toBe("2027-10-31");
});

test("doesn't claim AI tips when none match the stops", async () => {
  vi.mocked(generateText).mockResolvedValue({ output: { stops: [] } } as unknown as Awaited<ReturnType<typeof generateText>>);
  expect((await generateTour(prefs)).tipsAvailable).toBe(false);
});

test("changing the date to today never leaves a start time that has passed", () => {
  const now = new Date("2026-12-29T17:10:00Z");
  expect(notPast("2026-12-29", "10:00", now)).toBe("17:30");
  expect(notPast("2026-12-29", "19:00", now)).toBe("19:00");
  expect(notPast("2026-12-30", "10:00", now)).toBe("10:00");
  expect(notPast("2026-12-29", "10:00", new Date("2026-12-29T23:50:00Z"))).toBe("23:30");
});

test("a walk left open overnight has passed, even if it's now earlier in the day", () => {
  const morning = new Date("2026-12-30T09:00:00Z");
  expect(hasPassed("2026-12-29", "14:00", morning)).toBe(true);
  expect(hasPassed("2026-12-30", "14:00", morning)).toBe(false);
  expect(hasPassed("2026-12-31", "08:00", morning)).toBe(false);
});

test("a shared link rebuilds the same walk", () => {
  expect(fromQuery(toQuery(prefs), now)).toEqual(prefs);
  const asked = { ...prefs, mustInclude: "botanic-garden", stops: ["botanic-garden", "dean-village"] };
  expect(fromQuery(toQuery(asked), now)).toEqual(asked);
  const noStart = { ...prefs, startPoint: undefined };
  expect(fromQuery(toQuery(noStart), now)).toEqual(noStart);
  expect(fromQuery(`${toQuery(prefs)}&pace=brisk`, now)).toEqual(prefs); // links from when pace was a choice
});

test("a shared link keeps its stops when the forecast changes, and replans if one has shut", () => {
  const p = { ...prefs, startPoint: undefined, theme: "dark-history" as const, date: "2027-02-03" };
  const ids = (t: ReturnType<typeof buildTour>) => t.itinerary.map((i) => i.location.id);
  const stops = ids(buildTour(p, { ...dry, wet: true }));
  expect(ids(buildTour(p, dry))).not.toEqual(stops);
  expect(ids(buildTour({ ...p, stops }, dry))).toEqual(stops);
  const onNewYearsDay = buildTour({ ...p, stops, date: "2027-01-01" }, dry);
  expect(onNewYearsDay.itinerary.length).toBeGreaterThan(0);
  expect(onNewYearsDay.replanned).toBe(true);
  expect(buildTour({ ...p, stops }, dry).replanned).toBe(false);
  expect(onNewYearsDay.itinerary.some((i) => i.location.hours)).toBe(false);
});

test("a shared link with a past date moves to the next good start", () => {
  const old = toQuery({ ...prefs, date: "2026-01-05" });
  expect(fromQuery(old, new Date("2026-12-29T15:10:00Z"))).toMatchObject({ date: "2026-12-29", startTime: "15:30" });
  expect(fromQuery(old, new Date("2026-12-29T20:00:00Z"))).toMatchObject({ date: "2026-12-30", startTime: "10:00" });
});

test("an old sunset link moves to tomorrow when it's too late today", () => {
  const old = toQuery({ ...prefs, startPoint: undefined, theme: "sunset", date: "2026-12-01" });
  expect(fromQuery(old, new Date("2026-12-29T12:10:00Z"))).toMatchObject({ date: "2026-12-29", startTime: "12:30" });
  expect(fromQuery(old, new Date("2026-12-29T15:10:00Z"))).toMatchObject({ date: "2026-12-30", startTime: "10:00" });
});

test("our pick has stops from any starting point, with a reason that's true", () => {
  const options = { ...prefs, date: "2026-12-30", startTime: "14:45", durationHours: 2 };
  for (const { id } of EDINBURGH_LOCATIONS) {
    const { tour, reason } = recommendTour({ ...options, startPoint: id }, dry);
    expect(tour.itinerary.length).toBeGreaterThan(0);
    if (tour.theme !== "sunset") expect(reason).not.toContain("viewpoint");
  }
  expect(recommendTour({ ...options, startPoint: "botanic-garden" }, dry).tour.theme).not.toBe("sunset");
  const never = recommendTour({ ...options, startTime: "23:55", durationHours: 1, startPoint: "botanic-garden" }, dry);
  expect(never).toMatchObject({ tour: { itinerary: [] }, reason: undefined });
});

test("a link to a walk with no stops keeps the other choices", () => {
  expect(fromQuery(toQuery({ ...prefs, stops: [] }), now)).toEqual({ ...prefs, stops: undefined });
});

test.each([
  "",
  "?theme=nature",
  toQuery(prefs).replace("old-and-new-town", "ghosts"),
  toQuery(prefs).replace("hours=3", "hours=9999"),
  toQuery(prefs).replace("2099-06-01", "2099-02-31"),
  toQuery(prefs).replace("edinburgh-castle", "%3Cscript%3E"),
  toQuery(prefs).replace("10%3A00", "25%3A00"),
  `${toQuery(prefs)}&include=nowhere`,
  `${toQuery(prefs)}&stops=grassmarket,nowhere`,
  `${toQuery(prefs)}&stops=grassmarket,grassmarket`,
])("ignores a broken link: %s", (query) => {
  expect(fromQuery(query, now)).toBeNull();
});

test("every place has a credited photo", () => {
  const files = Object.keys(import.meta.glob("/public/photos/*.webp"));
  for (const { id } of EDINBURGH_LOCATIONS) {
    expect(files).toContain(`/public/photos/${id}.webp`);
    expect(PHOTOS[id]?.author).toBeTruthy();
    expect(PHOTOS[id]?.license).toBeTruthy();
  }
});

test("a place asked for goes later in the walk rather than being left out for a long wait", () => {
  const plan = (o: Partial<TourPreferences>) =>
    buildTour({ theme: "dark-history", date: "2027-01-20", startTime: "09:00", durationHours: 2, ...o }, dry);
  expect(plan({ mustInclude: "national-gallery" }).leftOut).toBeUndefined();
  expect(plan({ mustInclude: "edinburgh-castle", date: "2027-06-16", startTime: "08:00", durationHours: 3 }).leftOut).toBeUndefined();
  expect(plan({ mustInclude: "princes-street-gardens", theme: "sunset", date: "2027-04-20", durationHours: 3 }).leftOut).toBeUndefined();
});

test("asking for a place never moves the walk to sunset, or outdoors in the rain", () => {
  const options = { date: "2027-01-20", startTime: "07:00", durationHours: 1 } as const;
  const early = recommendTour({ ...options, mustInclude: "old-calton-burial-ground" }, { ...dry, wet: true });
  expect(early.tour.theme).not.toBe("sunset");
  const wet = recommendTour({ ...options, startTime: "10:00", durationHours: 2, mustInclude: "calton-hill" }, { ...dry, wet: true });
  expect(wet.tour.leftOut).toBeUndefined();
  expect(wet.tour.itinerary.some((i) => i.location.indoor)).toBe(true);
});

test("the reason stays true when a walk goes to Holyrood Park or starts there", () => {
  const options = { theme: "old-and-new-town", date: "2027-01-20", startTime: "10:00", durationHours: 2 } as const;
  const asked = buildTour({ ...options, durationHours: 3, mustInclude: "arthurs-seat" }, { available: false, summary: "" });
  expect(asked.leftOut).toBeUndefined();
  expect(explainPick(asked)).toContain("check the weather");
  expect(explainPick(buildTour({ ...options, startPoint: "arthurs-seat" }, dry))).not.toContain("stays out");
  expect(explainPick(buildTour(options, dry))).toContain("stays out of Holyrood Park");
});

test("a shared walk with a long wait is replanned", () => {
  const walk = { theme: "old-and-new-town", date: "2027-07-10", startTime: "08:00", durationHours: 4, stops: ["edinburgh-castle"] } as const;
  const tour = buildTour({ ...walk, stops: [...walk.stops] }, dry); // opens at 09:30
  expect(tour.replanned).toBe(true);
  expect(Math.max(...tour.itinerary.map((i) => i.waitMin))).toBeLessThanOrEqual(20);
});

test("a changed walk is shared as shown, but its own address remembers the change", () => {
  const walk: TourPreferences = { theme: "old-and-new-town", date: "2027-01-01", startTime: "10:00", durationHours: 3, stops: ["edinburgh-castle", "victoria-street"] };
  const now = new Date("2026-12-29T09:00:00Z");
  const tour = buildTour(walk, dry);
  expect(tour.replanned).toBe(true);
  expect(buildTour(fromQuery(addressQuery(walk, tour), now)!, dry).replanned).toBe(true);
  // The next person gets the same stops, whatever their forecast
  const friend = buildTour(fromQuery(shareQuery(walk, tour), now)!, { ...dry, wet: true });
  expect(friend.itinerary).toEqual(tour.itinerary);
  expect(friend.replanned).toBe(false);
});

test("a refresh keeps the choices, unless they're broken or out of date", () => {
  const { theme, ...options } = { ...prefs, mustInclude: "dean-village" };
  const place = { view: "pick", about: false, options, chosen: theme } as const;
  expect(fromSaved(place, now)).toEqual(place);
  expect(fromSaved({ ...place, chosen: null }, now)).toEqual({ ...place, chosen: null });
  for (const broken of [null, {}, { ...place, options: { ...options, durationHours: 99 } }, { ...place, chosen: "ghosts" }])
    expect(fromSaved(broken, now)).toBeNull();
  const earlier = { ...options, date: "2026-12-29", startTime: "10:00" }; // it's now 12:00
  expect(fromSaved({ ...place, options: earlier }, now)?.options.startTime).toBe("12:00");
  expect(fromSaved({ ...place, view: "walk", options: earlier }, now)?.options.startTime).toBe("10:00");
});

test("a broken walk link is told apart from an address with no walk in it", () => {
  const cutShort = toQuery({ ...prefs, stops: ["dean-village"] }).slice(0, -3);
  expect(fromQuery(cutShort)).toBeNull();
  expect(isWalkLink(cutShort)).toBe(true);
  for (const other of ["", "?utm_source=news", "?fbclid=abc"]) expect(isWalkLink(other)).toBe(false);
});
