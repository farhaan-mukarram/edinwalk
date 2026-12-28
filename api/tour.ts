import { z } from "zod";
import { createTour } from "../server/tour.js";
import { EDINBURGH_LOCATIONS, THEMES } from "../src/data/mockData.js";
import type { TourPreferences } from "../src/types/index.js";

const todayInEdinburgh = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });

const preferencesSchema = z.object({
  startPoint: z.enum(EDINBURGH_LOCATIONS.map((loc) => loc.id)),
  theme: z.enum(THEMES.map((theme) => theme.id)),
  durationHours: z.number().int().min(1).max(6),
  pace: z.enum(["relaxed", "moderate", "brisk"]),
  date: z.iso.date().refine((date) => date >= todayInEdinburgh()),
}) satisfies z.ZodType<TourPreferences>;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 10;
const hits = new Map<string, number>();
let windowStart = Date.now();

// shortcut: counts per server instance, add a Vercel Firewall rate limit rule if traffic grows
const isRateLimited = (ip: string) => {
  if (Date.now() - windowStart > WINDOW_MS) {
    hits.clear();
    windowStart = Date.now();
  }
  const count = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, count);
  return count > MAX_REQUESTS;
};

export async function POST(request: Request): Promise<Response> {
  // Vercel sets x-real-ip itself, so callers cannot spoof it.
  if (isRateLimited(request.headers.get("x-real-ip") ?? "local")) {
    return Response.json(
      { error: "Too many tours requested. Please try again in a few minutes." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const preferences = preferencesSchema.safeParse(body);
  if (!preferences.success) {
    return Response.json(
      { error: "Please check your tour options and try again." },
      { status: 400 },
    );
  }

  return Response.json(await createTour(preferences.data));
}
