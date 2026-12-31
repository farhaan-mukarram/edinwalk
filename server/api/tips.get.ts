import { openai } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { defineHandler } from "nitro";
import { z } from "zod";
import { EDINBURGH_LOCATIONS, THEMES } from "../../src/data/places";
import { estimateCrowds, FORECAST_SUMMARY } from "../../src/utils/conditions";
import { nextYear, today } from "../../src/utils/time";
import { tipsSchema } from "../../src/utils/tips";

// Anyone can call this, so it only takes what the page sends: nothing that could turn it into a free chatbot
const querySchema = z.strictObject({
  theme: z.enum(THEMES.map((t) => t.id)),
  date: z.iso.date().refine((date) => date >= today() && date <= nextYear()),
  weather: z.string().regex(FORECAST_SUMMARY).optional(),
  stops: z
    .string()
    .transform((ids) => ids.split(","))
    .pipe(
      z
        .array(z.enum(EDINBURGH_LOCATIONS.map((l) => l.id)))
        .max(15)
        .refine((ids) => new Set(ids).size === ids.length),
    ),
});

/** GET /api/tips writes tips for a planned walk, on the server so the OpenAI key never reaches the browser. */
export default defineHandler(async ({ req }) => {
  const query = querySchema.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!query.success)
    return Response.json(
      { error: "Not a walk we can write tips for" },
      { status: 400 },
    );
  const { theme, date, weather, stops } = query.data;
  const places = EDINBURGH_LOCATIONS.filter((l) => stops.includes(l.id));

  try {
    const { output } = await generateText({
      model: openai("gpt-6-luna"),
      output: Output.object({ schema: tipsSchema }),
      providerOptions: { openai: { reasoningEffort: "low" } },
      maxOutputTokens: 4000,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
      prompt: `Write short, practical tips for each stop on an Edinburgh walking tour. The route is already fixed.

Theme: ${theme}
Date: ${date}
Weather forecast: ${weather ?? "not available"}
Crowd estimate, based on season and weekday only: ${estimateCrowds(date)}

Stops:
${places.map((s) => `- ${s.id}: ${s.name}. ${s.description}`).join("\n")}

Return one entry per stop, using its exact id.
- weatherAdvice: how to handle the forecast at this stop, 12 words at most. Use null if the forecast is not available.
- crowdAdvice: how to handle the expected crowds at this stop, 12 words at most.
Do not state opening hours, prices or events, because you have no data on them.`,
    });
    // An incomplete answer mustn't be kept
    const missing = stops.filter(
      (id) =>
        !output.stops.some(
          (tip) => tip.id === id && (!weather || tip.weatherAdvice),
        ),
    );
    if (missing.length) throw new Error(`No tips for ${missing}`);
    // Vercel keeps the answer for a day, so visitors with the same walk share one paid request
    return Response.json(output, {
      headers: { "Cache-Control": "s-maxage=86400" },
    });
  } catch (error) {
    console.error("Writing tips failed:", error);
    return Response.json({ error: "Tips aren't available" }, { status: 502 });
  }
});
