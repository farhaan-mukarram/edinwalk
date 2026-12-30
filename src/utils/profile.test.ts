import { expect, test } from "vitest";
import { walkProfile } from "./profile";
import { toMinutes } from "./time";
import { buildTour } from "./tourGenerator";

const plan = (o: object) =>
  buildTour(
    {
      theme: "nature",
      date: "2027-06-21",
      startTime: "10:00",
      durationHours: 6,
      ...o,
    },
    { available: false, summary: "" },
    {},
  );

test("the profile runs from start to end, and Arthur's Seat is its highest stop", async () => {
  const tour = await plan({});
  const { line, stops, climb } = walkProfile(tour);
  expect([line[0].time, line.at(-1)!.time]).toEqual([
    toMinutes(tour.start),
    toMinutes(tour.end),
  ]);
  line
    .slice(1)
    .forEach((p, i) => expect(p.time).toBeGreaterThanOrEqual(line[i].time));
  expect(Math.min(...line.map((p) => p.height))).toBe(0);
  const highest = stops.reduce((a, b) => (b.height > a.height ? b : a));
  expect(highest.id).toBe("arthurs-seat");
  expect(climb).toBeGreaterThanOrEqual(highest.height - line[0].height - 2.5);
});

test("the profile includes the way from the starting point and the way back", async () => {
  const { line } = walkProfile(
    await plan({ startPoint: "holyroodhouse", stops: ["arthurs-seat"] }),
  );
  expect(line[0].height).toBeLessThan(line[1].height - 100);
  expect(line.at(-1)!.height).toBeLessThan(line[1].height - 100);
});
