import { expect, test } from "vitest";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import climbs from "../data/climbs.json";
import paths from "../data/paths.json";
import walks from "../data/walks.json";
import { daylight } from "./daylight";
import { openOn } from "./openingHours";
import { planRoute, timeRoute, type Candidate, type RouteInput } from "./planRoute";
import { buildTour } from "./tourGenerator";
import { toMinutes } from "./time";

// Small seeded generator, so a failure can be repeated
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const randomCase = (seed: number): RouteInput & { candidates: Candidate[] } => {
  const next = random(seed);
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const ids = ["a", "b", "c", "d", "e", "f"];
  const walk = new Map<string, number>();
  for (const a of ids) for (const b of ids) if (a < b) walk.set(a + b, int(1, 40));
  return {
    start: 600,
    end: 600 + int(1, 5) * 60,
    origin: next() < 0.5 ? "a" : undefined,
    walkMin: (a, b) => walk.get(a < b ? a + b : b + a)!,
    candidates: ids.map((id) => {
      const from = int(540, 720);
      return { id, visitMin: int(10, 90), value: int(1, 6), cantBeFirst: next() < 0.2, walkBackMin: next() < 0.3 ? int(5, 60) : 0, open: next() < 0.15 ? null : { from, to: from + int(60, 400) } };
    }),
  };
};

const orders = (ids: string[]): string[][] =>
  ids.flatMap((id) => [[id], ...orders(ids.filter((x) => x !== id)).map((rest) => [id, ...rest])]);

test("matches brute force on 200 random cases", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const input = randomCase(seed);
    const score = (ids: string[]) =>
      ids.reduce((sum, id) => sum + input.candidates.find((c) => c.id === id)!.value, 0);
    let value = 0;
    const back = (id?: string) => input.candidates.find((c) => c.id === id)?.walkBackMin ?? 0;
    let finish = input.start;
    for (const ids of orders(input.candidates.map((c) => c.id))) {
      const route = timeRoute(input, ids);
      if (!route) continue;
      const end = route.at(-1)!.leave + back(ids.at(-1));
      if (score(ids) > value || (score(ids) === value && end < finish)) [value, finish] = [score(ids), end];
    }
    const planned = planRoute(input);
    expect([seed, score(planned.map((v) => v.id)), (planned.at(-1)?.leave ?? input.start) + back(planned.at(-1)?.id)]).toEqual([seed, value, finish]);
  }
});

test("never runs over time, visits a closed place, starts on a hilltop or is up a hill in the dark", () => {
  for (const { id: theme } of THEMES)
    for (const date of ["2026-12-25", "2026-12-29", "2027-01-05", "2027-02-02", "2027-07-04"])
      for (const startTime of ["04:00", "08:00", "10:00", "14:30", "19:00"])
        for (const durationHours of [1, 2, 4, 6])
          for (const pace of ["relaxed", "brisk"] as const)
            for (const startPoint of [undefined, "dean-village"]) {
              // No forecast: safety on the hills must not depend on one
              const weather = { available: false, summary: "" };
              const { sunrise, sunset } = daylight(date);
              const tour = buildTour({ theme, date, startTime, durationHours, pace, startPoint }, weather);
              expect(toMinutes(tour.end) - toMinutes(tour.start)).toBeLessThanOrEqual(durationHours * 60);
              expect(toMinutes(tour.start)).toBeGreaterThanOrEqual(toMinutes(startTime));
              expect(Boolean(tour.walkBack)).toBe(Boolean(tour.itinerary.at(-1)?.location.hill));
              if (tour.walkBack) expect(toMinutes(tour.end)).toBeLessThanOrEqual(sunset);
              if (!startPoint) expect(tour.itinerary[0]?.location.hill).toBeFalsy();
              for (const { location, arrival, visitMin } of tour.itinerary) {
                if (location.hill) {
                  expect(toMinutes(arrival)).toBeGreaterThanOrEqual(sunrise);
                  expect(toMinutes(arrival) + visitMin).toBeLessThanOrEqual(sunset - 45);
                }
                const open = openOn(location, date);
                expect(open).not.toBeNull();
                expect(toMinutes(arrival)).toBeGreaterThanOrEqual(open!.from);
                expect(toMinutes(arrival) + visitMin).toBeLessThanOrEqual(open!.to);
              }
            }
});

const place = (id: string) => EDINBURGH_LOCATIONS.find((l) => l.id === id)!;
test.each([
  ["surgeons-hall", "2026-12-29", null], // shut over New Year
  ["surgeons-hall", "2027-01-05", [600, 1020]],
  ["national-museum", "2026-12-25", null],
  ["national-museum", "2026-12-31", [600, 900]],
  ["st-giles-cathedral", "2027-01-10", [780, 1020]], // Sunday
  ["holyroodhouse", "2027-01-05", null], // winter Tuesday
  ["holyroodhouse", "2027-07-06", [570, 1065]], // summer Tuesday
  ["edinburgh-castle", "2027-07-06", [570, 1080]],
  ["princes-street-gardens", "2027-01-25", [420, 1020]],
  ["princes-street-gardens", "2027-07-06", [420, 1260]],
  ["princes-street-gardens", "2026-12-25", [420, 1020]], // hours known, so no festive guess
  ["national-gallery", "2026-12-26", null],
  ["national-gallery", "2027-01-01", [720, 1020]],
  ["mary-kings-close", "2027-01-05", [600, 1080]],
  ["holyroodhouse", "2027-06-28", null], // royal closure
  ["old-calton-burial-ground", "2027-01-25", [540, 1020]],
  ["grassmarket", "2026-12-25", [0, 1440]],
])("%s on %s is open %j", (id, date, expected) => {
  const open = openOn(place(id), date);
  expect(open && [open.from, open.to]).toEqual(expected);
});

test("every pair of places has a walking distance, path and climb", () => {
  const ids = EDINBURGH_LOCATIONS.map((l) => l.id);
  for (const data of [walks, paths, climbs])
    ids.forEach((a, i) =>
      ids.slice(i + 1).forEach((b) => expect(`${a}|${b}` in data || `${b}|${a}` in data).toBe(true)),
    );
});

test("a sunset walk arrives 20 minutes before sunset without a long wait", () => {
  for (const date of ["2026-12-29", "2027-03-28", "2027-06-21"])
    for (const durationHours of [1, 2, 4, 6]) {
      const walk = { theme: "sunset", date, startTime: "10:00", durationHours, pace: "moderate" } as const;
      const tour = buildTour(walk, { available: false, summary: "" });
      const last = tour.itinerary.at(-1)!;
      expect(last.location.sunsetView).toBe(true);
      expect(toMinutes(last.arrival)).toBe(daylight(date).sunset - 20);
      expect(last.waitMin).toBeLessThanOrEqual(20);
      const stops = tour.itinerary.map((i) => i.location.id);
      expect(buildTour({ ...walk, stops }, { available: false, summary: "" })).toEqual(tour);
    }
});

test("a sunset walk is empty once it's too late to get there", () => {
  const walk = { theme: "sunset", date: "2026-12-29", durationHours: 2, pace: "moderate" } as const;
  const plan = (startTime: string) => buildTour({ ...walk, startTime }, { available: false, summary: "" });
  expect(plan("15:20").itinerary.length).toBe(1);
  expect(plan("15:40").itinerary).toEqual([]);
});

test("climbing takes longer than coming down", () => {
  const tour = buildTour(
    { theme: "nature", date: "2027-06-21", startTime: "10:00", durationHours: 6, pace: "moderate", startPoint: "holyroodhouse", stops: ["arthurs-seat"] },
    { available: false, summary: "" },
  );
  expect(tour.itinerary[0].walkMin).toBeGreaterThan(tour.walkBack!.min + 10);
});

test("nobody arrives at the palace after its last entry", () => {
  for (const startTime of ["15:00", "16:00", "16:20", "16:40"])
    for (const pace of ["relaxed", "moderate", "brisk"] as const) {
      const walk = { theme: "old-and-new-town", date: "2027-07-06", startTime, durationHours: 4, pace, startPoint: "holyroodhouse", stops: ["holyroodhouse"] } as const;
      const tour = buildTour({ ...walk, stops: [...walk.stops] }, { available: false, summary: "" });
      expect(tour.replanned).toBe(startTime === "16:40"); // last entry is 16:30
      if (tour.replanned) expect(tour.itinerary.map((i) => i.location.id)).not.toContain("holyroodhouse");
    }
});

test("when a last stop has to wait, it still takes the shorter way there", () => {
  const minutes: Record<string, number> = { "a|b": 5, "a|z": 30, "b|z": 5 };
  const always = { from: 0, to: 1440 };
  const route = planRoute({
    start: 0,
    end: 300,
    walkMin: (from, to) => minutes[[from, to].sort().join("|")],
    candidates: [
      { id: "a", visitMin: 10, value: 1, open: always },
      { id: "b", visitMin: 10, value: 1, open: always },
      { id: "z", visitMin: 10, value: 9, open: { from: 200, to: 210 } },
    ],
  });
  expect(route.map((v) => v.id)).toEqual(["a", "b", "z"]);
});

test("a shared sunset walk is replanned if a new date leaves a long wait", () => {
  const stops = ["edinburgh-castle", "old-calton-burial-ground", "calton-hill"];
  const tour = buildTour(
    { theme: "sunset", date: "2027-04-10", startTime: "10:00", durationHours: 6, pace: "moderate", stops },
    { available: false, summary: "" },
  );
  expect(tour.replanned).toBe(true);
  expect(tour.itinerary.at(-1)!.location.id).toBe("calton-hill");
  expect(Math.max(...tour.itinerary.map((i) => i.waitMin))).toBeLessThanOrEqual(20);
});
