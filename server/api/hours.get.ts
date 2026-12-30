import { defineHandler } from "nitro";
import { z } from "zod";
import { EDINBURGH_LOCATIONS } from "../../src/data/mockData";

const overpassSchema = z.object({
  remark: z.undefined().optional(), // it gave up partway, so some places are missing
  elements: z.array(
    z.object({
      type: z.string(),
      id: z.number(),
      tags: z.object({ opening_hours: z.string().optional() }).optional(),
    }),
  ),
});

/**
 * GET /api/hours gives OpenStreetMap's opening hours for our places, by its own ids.
 * Overpass is a free, shared service that asks websites not to send it their visitors, so we ask once a day for all of them.
 */
export default defineHandler(async ({ req }) => {
  // Anything extra in the address would get around the kept answer
  if (new URL(req.url).search)
    return Response.json({ error: "Takes no options" }, { status: 400 });
  const ids = EDINBURGH_LOCATIONS.flatMap((l) =>
    l.osm ? [`${l.osm.replace("/", "(")});`] : [],
  );
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "User-Agent": "edinburgh-walking-tour-planner/1.0" },
      body: new URLSearchParams({
        data: `[out:json][timeout:8];(${ids.join("")});out tags;`,
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) throw new Error(`Overpass returned ${res.status}`);
    const { elements } = overpassSchema.parse(await res.json());
    const tags = Object.fromEntries(
      elements.flatMap((e) =>
        e.tags?.opening_hours
          ? [[`${e.type}/${e.id}`, e.tags.opening_hours] as const]
          : [],
      ),
    );
    if (!Object.keys(tags).length)
      throw new Error("Overpass returned no opening hours");
    // Vercel keeps this for a day, then for up to a month hands out the old copy while it fetches a new one
    return Response.json(tags, {
      headers: {
        "Cache-Control": "s-maxage=86400, stale-while-revalidate=2592000",
      },
    });
  } catch (error) {
    console.error("Opening hours lookup failed:", error);
    return Response.json(
      { error: "Opening hours aren't available" },
      { status: 502 },
    );
  }
});
