import { expect, test } from "vitest";
import { daylight } from "./daylight";

// Open-Meteo's times for Edinburgh, with an hour added in summer
test.each([
  ["2026-12-14", 8 * 60 + 36, 15 * 60 + 37],
  ["2026-12-29", 8 * 60 + 44, 15 * 60 + 45],
  ["2026-03-28", 5 * 60 + 53, 18 * 60 + 42], // the day before the clocks change
  ["2026-03-29", 6 * 60 + 51, 19 * 60 + 44],
  ["2026-06-21", 4 * 60 + 26, 22 * 60 + 2],
])("daylight on %s is within 3 minutes", (date, sunrise, sunset) => {
  const sun = daylight(date);
  expect(Math.abs(sun.sunrise - sunrise)).toBeLessThanOrEqual(3);
  expect(Math.abs(sun.sunset - sunset)).toBeLessThanOrEqual(3);
});
