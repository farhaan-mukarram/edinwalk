import { expect, test, vi } from "vitest";
import { EDINBURGH_LOCATIONS, THEMES } from "../data/mockData";
import climbs from "../data/climbs.json";
import paths from "../data/paths.json";
import walks from "../data/walks.json";
import { daylight } from "./daylight";
import { TAGS } from "../test/openingHours";
import { chosenBy } from "./highs";
import { openOn, readTimes } from "./openingHours";
import {
  planRoute,
  timeRoute,
  type Candidate,
  type RouteInput,
  type Visit,
} from "./planRoute";
import { buildTour as build } from "./tourGenerator";
import { toMinutes } from "./time";
import type { TourPreferences, Weather } from "../types";

const times = await readTimes(TAGS);
const buildTour = (preferences: TourPreferences, weather: Weather) =>
  build(preferences, weather, times);

// Small seeded generator, so a failure can be repeated
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const randomCase = (seed: number): RouteInput & { candidates: Candidate[] } => {
  const next = random(seed);
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  const ids = ["a", "b", "c", "d", "e", "f"];
  const walk = new Map<string, number>();
  for (const a of ids)
    for (const b of ids) if (a < b) walk.set(a + b, int(1, 40));
  return {
    start: 600,
    end: 600 + int(1, 5) * 60,
    late: next() < 0.5,
    maxWait: [0, 10, 20, 60, Infinity][int(0, 4)],
    origin: next() < 0.5 ? "a" : undefined,
    walkMin: (a, b) => walk.get(a < b ? a + b : b + a)!,
    candidates: ids.map((id) => {
      const from = int(540, 720);
      return {
        id,
        visitMin: int(10, 90),
        value: int(1, 6),
        cantBeFirst: next() < 0.2,
        setOffFrom: next() < 0.3 ? int(580, 780) : undefined,
        walkBackMin: next() < 0.3 ? int(5, 60) : 0,
        open: next() < 0.15 ? null : { from, to: from + int(60, 400) },
      };
    }),
  };
};

const orders = (ids: string[]): string[][] =>
  ids.flatMap((id) => [
    [id],
    ...orders(ids.filter((x) => x !== id)).map((rest) => [id, ...rest]),
  ]);

test("matches brute force on 200 random cases", async () => {
  for (let seed = 1; seed <= 200; seed++) {
    const input = randomCase(seed);
    const score = (ids: string[]) =>
      ids.reduce(
        (sum, id) => sum + input.candidates.find((c) => c.id === id)!.value,
        0,
      );
    let value = 0;
    const back = (id?: string) =>
      input.candidates.find((c) => c.id === id)?.walkBackMin ?? 0;
    // How long the walk takes, from setting off
    const length = (route: Visit[]) =>
      route.length
        ? route.at(-1)!.leave +
          back(route.at(-1)!.id) -
          (input.late ? route[0].arrive - route[0].walkMin : input.start)
        : 0;
    let shortest = 0;
    for (const ids of orders(input.candidates.map((c) => c.id))) {
      const route = timeRoute(input, ids);
      if (!route) continue;
      if (
        score(ids) > value ||
        (score(ids) === value && length(route) < shortest)
      )
        [value, shortest] = [score(ids), length(route)];
    }
    const planned = await planRoute(input);
    expect([seed, score(planned.map((v) => v.id)), length(planned)]).toEqual([
      seed,
      value,
      shortest,
    ]);
  }
});

test("never runs over time, visits a closed place, starts in Holyrood Park or is there in the dark", async () => {
  let count = 0;
  for (const { id: theme } of THEMES)
    for (const date of [
      "2026-12-25",
      "2026-12-29",
      "2027-01-05",
      "2027-02-02",
      "2027-07-04",
    ])
      for (const startTime of ["04:00", "08:00", "10:00", "14:30", "19:00"])
        for (const durationHours of [1, 2, 4, 6])
          for (const [startPoint, mustInclude] of [
            [],
            ["dean-village"],
            [undefined, "arthurs-seat"],
          ]) {
            if (count++ % 13) continue; // a spread of the 1,200 combinations, to keep this quick
            // No forecast: safety in the park must not depend on one
            const weather = { available: false, summary: "" };
            const { sunrise, sunset } = daylight(date);
            const tour = await buildTour(
              {
                theme,
                date,
                startTime,
                durationHours,
                startPoint,
                mustInclude,
              },
              weather,
            );
            expect(
              toMinutes(tour.end) - toMinutes(tour.start),
            ).toBeLessThanOrEqual(durationHours * 60);
            expect(toMinutes(tour.start)).toBeGreaterThanOrEqual(
              toMinutes(startTime),
            );
            expect(Boolean(tour.walkBack)).toBe(
              Boolean(tour.itinerary.at(-1)?.location.holyroodPark),
            );
            if (tour.walkBack)
              expect(toMinutes(tour.end)).toBeLessThanOrEqual(sunset);
            if (!startPoint)
              expect(tour.itinerary[0]?.location.holyroodPark).toBeFalsy();
            expect(
              Math.max(0, ...tour.itinerary.map((i) => i.waitMin)),
            ).toBeLessThanOrEqual(20);
            for (const {
              location,
              arrival,
              visitMin,
              walkMin,
            } of tour.itinerary) {
              if (location.holyroodPark) {
                expect(toMinutes(arrival) - walkMin).toBeGreaterThanOrEqual(
                  sunrise,
                );
                expect(toMinutes(arrival) + visitMin).toBeLessThanOrEqual(
                  sunset - 45,
                );
              }
              if (theme === "sunset" && location.sunsetView) continue; // stays past sunset on purpose
              const open = openOn(location, date, times);
              expect(open).not.toBeNull();
              expect(toMinutes(arrival)).toBeGreaterThanOrEqual(open!.from);
              expect(toMinutes(arrival) + visitMin).toBeLessThanOrEqual(
                open!.to,
              );
            }
          }
});

const place = (id: string) => EDINBURGH_LOCATIONS.find((l) => l.id === id)!;
test.each([
  ["surgeons-hall", "2027-01-05", [600, 1020]],
  ["surgeons-hall", "2026-12-25", null], // lists no festive hours, so assumed shut
  ["surgeons-hall", "2026-12-31", [600, 900]], // and assumed to close early
  ["national-museum", "2026-12-25", null],
  ["national-museum", "2026-12-26", [720, 1020]], // lists its own festive hours
  ["st-giles-cathedral", "2027-01-10", [780, 1020]], // Sunday
  ["national-gallery", "2027-01-07", [600, 1140]], // open late on Thursday
  ["edinburgh-castle", "2027-07-06", [570, 1080]],
  ["edinburgh-castle", "2027-01-05", [570, 1020]],
  ["princes-street-gardens", "2027-07-06", [420, 1320]],
  ["museum-of-edinburgh", "2027-02-07", null], // Sunday
  ["museum-of-edinburgh", "2027-08-01", [720, 1020]], // Sunday in August
  ["princes-street-gardens", "2026-12-25", [420, 1080]], // its season dates aren't festive hours, but it stays open
  ["scottish-parliament", "2027-01-05", null], // OpenStreetMap has no hours for it
  ["grassmarket", "2026-12-25", [0, 1440]],
])("%s on %s is open %j", async (id, date, expected) => {
  const open = openOn(place(id), date, times);
  expect(open && [open.from, open.to]).toEqual(expected);
});

test("every pair of places has a walking distance, path and climb", async () => {
  const ids = EDINBURGH_LOCATIONS.map((l) => l.id);
  for (const data of [walks, paths, climbs])
    ids.forEach((a, i) =>
      ids
        .slice(i + 1)
        .forEach((b) =>
          expect(`${a}|${b}` in data || `${b}|${a}` in data).toBe(true),
        ),
    );
});

test("a sunset walk arrives 20 minutes before sunset without a long wait", async () => {
  for (const date of ["2026-12-29", "2027-03-28", "2027-06-21"])
    for (const durationHours of [1, 2, 4, 6]) {
      const walk = {
        theme: "sunset",
        date,
        startTime: "10:00",
        durationHours,
      } as const;
      const tour = await buildTour(walk, { available: false, summary: "" });
      const last = tour.itinerary.at(-1)!;
      expect(last.location.sunsetView).toBe(true);
      expect(toMinutes(last.arrival)).toBe(daylight(date).sunset - 20);
      expect(last.waitMin).toBeLessThanOrEqual(20);
      const stops = tour.itinerary.map((i) => i.location.id);
      expect(
        await buildTour({ ...walk, stops }, { available: false, summary: "" }),
      ).toEqual(tour);
    }
});

test("a sunset walk is empty once it's too late to get there", async () => {
  const walk = {
    theme: "sunset",
    date: "2026-12-29",
    durationHours: 2,
  } as const;
  const plan = (startTime: string) =>
    buildTour({ ...walk, startTime }, { available: false, summary: "" });
  expect((await plan("15:20")).itinerary.length).toBe(1);
  expect((await plan("15:40")).itinerary).toEqual([]);
});

test("climbing takes longer than coming down", async () => {
  const tour = await buildTour(
    {
      theme: "nature",
      date: "2027-06-21",
      startTime: "10:00",
      durationHours: 6,
      startPoint: "holyroodhouse",
      stops: ["arthurs-seat"],
    },
    { available: false, summary: "" },
  );
  expect(tour.itinerary[0].walkMin).toBeGreaterThan(tour.walkBack!.min + 10);
});

test("a shared sunset walk is replanned if a new date leaves a long wait", async () => {
  const stops = ["edinburgh-castle", "calton-hill"];
  const tour = await buildTour(
    {
      theme: "sunset",
      date: "2027-04-10",
      startTime: "10:00",
      durationHours: 6,
      stops,
    },
    { available: false, summary: "" },
  );
  expect(tour.replanned).toBe(true);
  expect(tour.itinerary.at(-1)!.location.id).toBe("calton-hill");
  expect(Math.max(...tour.itinerary.map((i) => i.waitMin))).toBeLessThanOrEqual(
    20,
  );
});

test("daylight-only places are never visited in the dark", async () => {
  for (const date of ["2026-12-30", "2027-06-21"])
    for (const id of [
      "calton-hill",
      "the-meadows",
      "inverleith-park",
      "greyfriars-kirkyard",
      "canongate-kirkyard",
      "st-cuthberts-kirkyard",
    ]) {
      const open = openOn(place(id), date, times)!;
      expect([open.from, open.to]).toEqual([
        daylight(date).sunrise,
        daylight(date).sunset,
      ]);
    }
});

test("everywhere in Holyrood Park is marked as such", async () => {
  const park = EDINBURGH_LOCATIONS.filter((l) => l.holyroodPark).map(
    (l) => l.id,
  );
  expect(park.sort()).toEqual([
    "arthurs-seat",
    "duddingston-loch",
    "salisbury-crags",
    "st-anthonys-chapel",
  ]);
});

test("a walk never sets off from Holyrood Park in the dark", async () => {
  const from = async (startPoint: string, startTime: string) =>
    (
      await buildTour(
        {
          theme: "old-and-new-town",
          date: "2027-02-03",
          startTime,
          durationHours: 3,
          startPoint,
        },
        { available: false, summary: "" },
      )
    ).itinerary.length;
  expect(await from("arthurs-seat", "21:00")).toBe(0);
  expect(await from("duddingston-loch", "05:00")).toBe(0);
  expect(await from("arthurs-seat", "16:40")).toBe(0); // sunset is 16:48
  expect(await from("st-anthonys-chapel", "16:00")).toBeGreaterThan(0);
  expect(await from("st-anthonys-chapel", "16:30")).toBe(0); // under 45 minutes of light left
  expect(await from("arthurs-seat", "12:00")).toBeGreaterThan(0);
  expect(await from("grassmarket", "21:00")).toBeGreaterThan(0);
});

test("nobody climbs Arthur's Seat before sunrise", async () => {
  const climb = async (startTime: string) =>
    (
      await buildTour(
        {
          theme: "nature",
          date: "2026-12-31",
          startTime,
          durationHours: 3,
          startPoint: "holyroodhouse",
          mustInclude: "arthurs-seat",
        },
        { available: false, summary: "" },
      )
    ).itinerary.find((i) => i.location.id === "arthurs-seat");
  const early = await climb("07:40"); // sunrise is 08:44
  if (early)
    expect(toMinutes(early.arrival) - early.walkMin).toBeGreaterThanOrEqual(
      daylight("2026-12-31").sunrise,
    );
  expect(await climb("08:45")).toBeDefined();
});

test("a sunset walk leaves Holyrood Park at least 45 minutes before sunset", async () => {
  for (const startPoint of [
    "arthurs-seat",
    "salisbury-crags",
    "st-anthonys-chapel",
    "duddingston-loch",
  ])
    for (const date of ["2027-02-03", "2027-06-21"]) {
      const tour = await buildTour(
        {
          theme: "sunset",
          date,
          startTime: "12:00",
          durationHours: 3,
          startPoint,
        },
        { available: false, summary: "" },
      );
      if (tour.itinerary.length)
        expect(toMinutes(tour.start)).toBeLessThanOrEqual(
          daylight(date).sunset - 45,
        );
    }
});

test("takes the slower way round when the quick one means waiting too long at the next stop", async () => {
  // The quick order gets to z at 45, the slow one at 70, and z opens at 90
  const minutes: Record<string, number> = {
    "a|b": 5,
    "b|c": 5,
    "a|c": 30,
    "a|z": 5,
    "b|z": 200,
    "c|z": 5,
  };
  const always = { from: 0, to: 1440 };
  const route = await planRoute({
    start: 0,
    end: 150,
    maxWait: 20,
    walkMin: (from, to) => minutes[[from, to].sort().join("|")],
    candidates: [
      ...["a", "b", "c"].map((id) => ({
        id,
        visitMin: 10,
        value: 1,
        open: always,
      })),
      { id: "z", visitMin: 10, value: 1, open: { from: 90, to: 1440 } },
    ],
  });
  expect(route.length).toBe(4);
  expect(route.at(-1)).toMatchObject({ id: "z", arrive: 90 });
});

test("takes the slower way round when the quick one is too early to set off for the next stop", async () => {
  // The quick order leaves c at 40, the slow one at 65, and nobody can set off for z before 60
  const minutes: Record<string, number> = {
    "a|b": 5,
    "b|c": 5,
    "a|c": 30,
    "a|z": 200,
    "b|z": 200,
    "c|z": 5,
  };
  const always = { from: 0, to: 1440 };
  const route = await planRoute({
    start: 0,
    end: 150,
    maxWait: 20,
    walkMin: (from, to) => minutes[[from, to].sort().join("|")],
    candidates: [
      ...["a", "b", "c"].map((id) => ({
        id,
        visitMin: 10,
        value: 1,
        open: always,
      })),
      { id: "z", visitMin: 10, value: 1, open: always, setOffFrom: 60 },
    ],
  });
  expect(route.length).toBe(4);
  expect(route.at(-1)).toMatchObject({ id: "z", arrive: 70 });
});

test("a place is only taken at its word on the festive dates it lists", async () => {
  const dates = [
    "2026-12-24",
    "2026-12-25",
    "2026-12-26",
    "2026-12-31",
    "2027-01-01",
  ];
  // When it shuts on each date, or 0 if it doesn't open. Shut or closing at 15 is our assumption.
  for (const [tag, shuts] of [
    ["10:00-17:00", [15, 0, 0, 15, 0]],
    ["Jan 01-Oct 31 10:00-17:00; Nov 01-Dec 31 10:00-16:00", [15, 0, 0, 15, 0]],
    ["Dec 01-31 10:00-16:00; Jan 01-31 10:00-16:00", [15, 0, 0, 15, 0]],
    ["Nov 01-Dec 24 10:00-16:00", [15, 0, 0, 0, 0]],
    ["10:00-17:00; Dec 25 off", [15, 0, 0, 15, 0]],
    ["10:00-17:00; Dec 25-26 12:00-16:00", [15, 16, 16, 15, 0]],
    [
      "10:00-17:00; Dec 25,26 12:00-16:00; Jan 1 12:00-14:00",
      [15, 16, 16, 15, 14],
    ],
    ["10:00-17:00; Dec 24 10:00-16:00; Dec 31 10:00-13:00", [16, 0, 0, 13, 0]],
    ["10:00-17:00; 2025 Dec 25 12:00-16:00", [15, 0, 0, 15, 0]],
    ["Mo-Su,PH 10:00-17:00", [15, 0, 0, 15, 0]],
  ] as const) {
    const hours = await readTimes({ "node/3072411821": tag });
    expect([
      tag,
      dates.map(
        (d) => (openOn(place("surgeons-hall"), d, hours)?.to ?? 0) / 60,
      ),
    ]).toEqual([tag, shuts]);
  }
});

test("when time runs out with no walk found, HiGHS carries on until it has one", () => {
  const found = {
    Status: "Optimal",
    Columns: { visit_0: { Name: "visit_0", Primal: 1 } },
  };
  const none = {
    Status: "Time limit reached",
    Columns: { visit_0: { Name: "visit_0", Primal: 0 } },
  };
  const solving = (...answers: object[]) => {
    const solve = vi.fn();
    answers.forEach((a) => solve.mockReturnValueOnce(a));
    return { solve };
  };
  const slow = solving(none, found);
  expect(chosenBy(slow, "")).toEqual(["visit_0"]);
  expect(slow.solve.mock.lastCall![1]).not.toHaveProperty("time_limit");
  const partway = solving({ ...found, Status: "Time limit reached" });
  expect(chosenBy(partway, "")).toEqual(["visit_0"]);
  expect(chosenBy(solving({ ...none, Status: "Optimal" }), "")).toEqual([]); // nothing fits
});
