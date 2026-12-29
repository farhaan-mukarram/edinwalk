import { generateText } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TourPreferences } from "../types";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import { PHOTOS } from "../data/photos";
import { estimateCrowds, getWeather } from "./conditions";
import { defaultStart, explainPick, notPast, pickTheme } from "./pickTheme";
import { fromQuery, toQuery } from "./share";
import { addTips, buildTour, recommendTour } from "./tourGenerator";

vi.mock("ai", async (original) => ({
  ...(await original<typeof import("ai")>()),
  generateText: vi.fn(),
}));

const prefs: TourPreferences = {
  startPoint: "edinburgh-castle",
  theme: "old-and-new-town",
  durationHours: 3,
  pace: "moderate",
  date: "2099-06-01",
  startTime: "10:00",
};

const now = new Date("2026-12-29T12:00:00Z");

const generateTour = async (p: TourPreferences) =>
  addTips(buildTour(p, await getWeather(p.date)), p);

const forecast = () =>
  Response.json({
    daily: {
      weather_code: [61],
      temperature_2m_min: [3.2],
      temperature_2m_max: [8.7],
      precipitation_probability_max: [70],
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
  expect(tour.weather.summary).toBe("Rain, 3 to 9°C, 70% chance of rain or snow");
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
  expect(reason("dark-history", true, "19:00", 2)).toContain("no indoor stops fit");
  expect(reason("nature", false, "10:00", 4)).toContain("enough daylight for the hills");
  expect(reason("nature", false, "10:00", 1)).not.toContain("hills");
});

test("changing the date to today never leaves a start time that has passed", () => {
  const now = new Date("2026-12-29T17:10:00Z");
  expect(notPast("2026-12-29", "10:00", now)).toBe("17:30");
  expect(notPast("2026-12-29", "19:00", now)).toBe("19:00");
  expect(notPast("2026-12-30", "10:00", now)).toBe("10:00");
  expect(notPast("2026-12-29", "10:00", new Date("2026-12-29T23:50:00Z"))).toBe("23:30");
});

test("a guided tour takes the same time at any pace", () => {
  for (const pace of ["relaxed", "brisk"] as const) {
    const tour = buildTour({ ...prefs, startPoint: undefined, theme: "dark-history", pace, stops: ["mary-kings-close"] }, dry);
    expect(tour.itinerary.map((i) => i.visitMin)).toEqual([60]);
  }
});

test("a shared link rebuilds the same walk", () => {
  expect(fromQuery(toQuery(prefs), now)).toEqual(prefs);
  const noStart = { ...prefs, startPoint: undefined };
  expect(fromQuery(toQuery(noStart), now)).toEqual(noStart);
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
