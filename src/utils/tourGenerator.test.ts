import { generateText } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TourPreferences } from "../types";
import { estimateCrowds } from "./conditions";
import { generateTour } from "./tourGenerator";

vi.mock("ai", async (original) => ({
  ...(await original<typeof import("ai")>()),
  generateText: vi.fn(),
}));

const prefs: TourPreferences = {
  startPoint: "edinburgh-castle",
  theme: "history",
  durationHours: 3,
  pace: "moderate",
  date: "2099-06-01",
};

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
