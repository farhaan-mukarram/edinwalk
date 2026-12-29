import { generateText } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TourPreferences } from "../types";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import { PHOTOS } from "../data/photos";
import { estimateCrowds, getWeather } from "./conditions";
import { defaultDate, pickTheme } from "./pickTheme";
import { fromQuery, toQuery } from "./share";
import { addTips, buildTour } from "./tourGenerator";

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
};

const generateTour = async (p: TourPreferences) =>
  addTips(buildTour(p, await getWeather(p.date)), p);

const forecast = () =>
  Response.json({
    daily: {
      weather_code: [61],
      temperature_2m_min: [3.2],
      temperature_2m_max: [8.7],
      precipitation_probability_max: [70],
      sunset: ["2099-06-01T21:47"],
    },
  });

const tips = {
  output: {
    stops: [
      { id: "edinburgh-castle", weatherAdvice: "Bring a coat.", crowdAdvice: "Go early." },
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
  expect(tour.weather).toMatchObject({ wet: true, sunset: "21:47" });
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
  expect(tour.itinerary).toHaveLength(3);
  expect(tour.tipsAvailable).toBe(false);
  expect(generateText).not.toHaveBeenCalled();
});

test("still returns the route when the AI fails", async () => {
  vi.mocked(generateText).mockRejectedValue(new Error("down"));
  const tour = await generateTour(prefs);
  expect(tour.itinerary).toHaveLength(3);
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

test.each(THEMES)("$label has enough places and a walk that stays on theme", (theme) => {
  const places = EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme.id));
  expect(places.length).toBeGreaterThanOrEqual(6);
  const tour = buildTour(
    { theme: theme.id, durationHours: 2, pace: "moderate", date: prefs.date },
    { available: false, summary: "" },
  );
  expect(tour.itinerary[0].location.id).toBe(theme.start);
  expect(tour.itinerary.every((i) => i.location.themes.includes(theme.id))).toBe(true);
});

const noon = new Date("2026-12-29T12:00:00Z");
const dry = { available: true, summary: "", wet: false, sunset: "15:45" };
test.each([
  ["dry with daylight", dry, "2026-12-29", 2, "nature"],
  ["dry but dark soon", dry, "2026-12-29", 4, "old-and-new-town"],
  ["dry on a later day", dry, "2026-12-30", 4, "nature"],
  ["wet", { ...dry, wet: true }, "2026-12-29", 2, "dark-history"],
  ["no forecast", { available: false, summary: "" }, "2026-12-29", 2, "old-and-new-town"],
])("picks a theme when %s", (_, weather, date, hours, expected) => {
  expect(pickTheme(weather, date, hours, noon).theme).toBe(expected);
});

test("the wet-weather walk really has indoor stops", () => {
  const { theme } = pickTheme({ ...dry, wet: true }, prefs.date, 2);
  const tour = buildTour({ theme, durationHours: 2, pace: "moderate", date: prefs.date }, dry);
  expect(tour.itinerary.filter((i) => i.location.indoor).length).toBeGreaterThanOrEqual(2);
});

test("defaults to today, or tomorrow from 6pm, in Edinburgh time", () => {
  expect(defaultDate(new Date("2026-07-01T16:59:00Z"))).toBe("2026-07-01");
  expect(defaultDate(new Date("2026-07-01T17:00:00Z"))).toBe("2026-07-02");
});

test("a shared link rebuilds the same walk", () => {
  expect(fromQuery(toQuery(prefs), "2026-12-29")).toEqual(prefs);
  const noStart = { ...prefs, startPoint: undefined };
  expect(fromQuery(toQuery(noStart), "2026-12-29")).toEqual(noStart);
});

test("a shared link with a past date moves to the next possible day", () => {
  expect(fromQuery(toQuery({ ...prefs, date: "2026-01-05" }), "2026-12-29")?.date).toBe("2026-12-29");
});

test.each([
  "",
  "?theme=nature",
  toQuery(prefs).replace("old-and-new-town", "ghosts"),
  toQuery(prefs).replace("hours=3", "hours=9999"),
  toQuery(prefs).replace("2099-06-01", "2099-02-31"),
  toQuery(prefs).replace("edinburgh-castle", "%3Cscript%3E"),
])("ignores a broken link: %s", (query) => {
  expect(fromQuery(query, "2026-12-29")).toBeNull();
});

test("every place has a credited photo", () => {
  const files = Object.keys(import.meta.glob("/public/photos/*.webp"));
  for (const { id } of EDINBURGH_LOCATIONS) {
    expect(files).toContain(`/public/photos/${id}.webp`);
    expect(PHOTOS[id]?.author).toBeTruthy();
    expect(PHOTOS[id]?.license).toBeTruthy();
  }
});
