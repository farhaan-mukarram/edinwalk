// Saves the walking distance, path and climb between every pair of places to src/data/.
// After adding places: node scripts/fetch-walks.ts
// After moving a place: node scripts/fetch-walks.ts its-id
// Uses FOSSGIS's public router: one connection, at most 10 requests a minute.
// Heights come from Open Topo Data: at most 100 points a request and one request a second.
import { readFileSync, writeFileSync } from "node:fs";
import { EDINBURGH_LOCATIONS as places } from "../src/data/mockData.ts";

type Point = [number, number];
interface Leg {
  distance: number;
  steps: { geometry: { coordinates: Point[] } }[];
}

const read = (file: string) => {
  try {
    return JSON.parse(
      readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8"),
    );
  } catch {
    return {};
  }
};
const moved = process.argv.slice(2);
const ids = new Set(places.map((p) => p.id));
const keep = ([key]: [string, unknown]) =>
  key.split("|").every((id) => ids.has(id) && !moved.includes(id));
const metres: Record<string, number> = Object.fromEntries(
  Object.entries<number>(read("walks.json")).filter(keep),
);
const paths: Record<string, Point[]> = Object.fromEntries(
  Object.entries<Point[]>(read("paths.json")).filter(keep),
);

const climbs: Record<string, [up: number, down: number]> = Object.fromEntries(
  Object.entries<[number, number]>(read("climbs.json")).filter(keep),
);
const saveClimbs = () =>
  writeFileSync(
    new URL("../src/data/climbs.json", import.meta.url),
    JSON.stringify(climbs),
  );

// Drops points that sit within about 4 m of a straight line (Ramer-Douglas-Peucker)
const simplify = (path: Point[]): Point[] => {
  if (path.length < 3) return path;
  const xy = ([lat, lng]: Point) => [lng * 62_400, lat * 111_300]; // metres per degree in Edinburgh
  const [ax, ay] = xy(path[0]);
  const [bx, by] = xy(path[path.length - 1]);
  const length2 = (bx - ax) ** 2 + (by - ay) ** 2;
  let far = 0;
  let index = 0;
  path.forEach((p, i) => {
    const [x, y] = xy(p);
    const t = length2
      ? Math.min(
          1,
          Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length2),
        )
      : 0;
    const off = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
    if (off > far) [far, index] = [off, i];
  });
  if (far <= 4) return [path[0], path[path.length - 1]];
  return [
    ...simplify(path.slice(0, index + 1)).slice(0, -1),
    ...simplify(path.slice(index)),
  ];
};

// One long trip can cover many pairs. Walk every pair once, reusing the last stop where possible.
const left = new Set<string>();
places.forEach((a, i) =>
  places.slice(i + 1).forEach((b) => {
    const key = `${a.id}|${b.id}`;
    const back = `${b.id}|${a.id}`;
    if (!(key in metres) && !(back in metres)) left.add(key);
  }),
);
const pairKey = (a: string, b: string) =>
  left.has(`${a}|${b}`) ? `${a}|${b}` : `${b}|${a}`;
const trips: string[][] = [];
while (left.size > 0) {
  const trip = [[...left][0].split("|")[0]];
  while (trip.length < 25) {
    const here = trip[trip.length - 1];
    const next = places.find((p) => left.has(pairKey(here, p.id)));
    if (!next) break;
    left.delete(pairKey(here, next.id));
    trip.push(next.id);
  }
  trips.push(trip);
}

const byId = new Map(places.map((p) => [p.id, p]));
for (const [i, trip] of trips.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, 6500));
  const coords = trip
    .map((id) => `${byId.get(id)!.lng},${byId.get(id)!.lat}`)
    .join(";");
  const res = await fetch(
    `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coords}?overview=false&steps=true&geometries=geojson&continue_straight=false`,
    { headers: { "User-Agent": "edinburgh-walking-tour-planner/1.0" } },
  );
  if (!res.ok) throw new Error(`Router returned ${res.status}`);
  const data = await res.json();
  data.waypoints.forEach((w: { distance: number }, n: number) => {
    if (w.distance > 40)
      console.warn(
        `${trip[n]} is ${Math.round(w.distance)} m from the nearest path`,
      );
  });
  (data.routes[0].legs as Leg[]).forEach((leg, n) => {
    const path = leg.steps.flatMap((s) => s.geometry.coordinates);
    const key = `${trip[n]}|${trip[n + 1]}`;
    metres[key] = Math.round(leg.distance);
    paths[key] = simplify(
      path.map(
        ([lng, lat]): Point => [Number(lat.toFixed(5)), Number(lng.toFixed(5))],
      ),
    );
  });
  console.log(`${i + 1}/${trips.length}`);
}
writeFileSync(
  new URL("../src/data/walks.json", import.meta.url),
  JSON.stringify(metres, null, 1),
);
writeFileSync(
  new URL("../src/data/paths.json", import.meta.url),
  JSON.stringify(paths),
);
saveClimbs(); // drops a moved place's old climbs now, in case the height lookup fails
console.log(`${Object.keys(metres).length} walks saved`);

// A point about every 40 m, rounded so that paths which overlap share points
const sample = (path: Point[]) =>
  path.flatMap(([lat, lng], i) => {
    const [toLat, toLng] = path[i + 1] ?? [lat, lng];
    const n = Math.max(
      1,
      Math.round(
        Math.hypot((toLat - lat) * 111_300, (toLng - lng) * 62_400) / 40,
      ),
    );
    return Array.from(
      { length: n },
      (_, k) =>
        `${(lat + ((toLat - lat) * k) / n).toFixed(4)},${(lng + ((toLng - lng) * k) / n).toFixed(4)}`,
    );
  });
const missing = Object.keys(paths).filter((key) => !(key in climbs));
const points = [...new Set(missing.flatMap((key) => sample(paths[key])))];
const heights = new Map<string, number>();
for (let i = 0; i < points.length; i += 100) {
  if (i > 0) await new Promise((r) => setTimeout(r, 1100));
  const batch = points.slice(i, i + 100);
  const res = await fetch("https://api.opentopodata.org/v1/mapzen", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "edinburgh-walking-tour-planner/1.0",
    },
    body: JSON.stringify({ locations: batch.join("|") }),
  });
  if (!res.ok) throw new Error(`Height lookup returned ${res.status}`);
  const { results } = await res.json();
  batch.forEach((point, n) => {
    if (typeof results[n]?.elevation !== "number")
      throw new Error(`No height for ${point}`);
    heights.set(point, results[n].elevation);
  });
}
for (const key of missing) {
  const profile = sample(paths[key]).map((point) => heights.get(point)!);
  let [up, down, from] = [0, 0, profile[0]];
  profile.forEach((height, i) => {
    // The data includes buildings and bridges, so ignore bumps under 10 m
    if (Math.abs(height - from) < 10 && i < profile.length - 1) return;
    if (height > from) up += height - from;
    else down += from - height;
    from = height;
  });
  climbs[key] = [Math.round(up), Math.round(down)];
}
saveClimbs();
console.log(`${Object.keys(climbs).length} climbs saved`);
