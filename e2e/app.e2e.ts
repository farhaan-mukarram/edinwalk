import { expect, test, type Locator, type Page } from "@playwright/test";
import { TAGS } from "../src/test/openingHours.ts";

const cors = { "access-control-allow-origin": "*" };
const PHONE = { width: 390, height: 844 };
const SUMMER = "?theme=nature&date=2027-07-10&time=18:00&hours=2";

const stopNames = (page: Page) => page.locator("ol h3").allTextContents();

/** Picks from a menu as a person would, with the menu on screen. */
const choose = async (menu: Locator, value: string) => {
  await menu.scrollIntoViewIfNeeded();
  await menu.selectOption(value);
};

/** Answers for OpenAI with one tip per stop, or an error. Returns the calls made. */
const mockTips = async (page: Page, status = 200) => {
  const calls: string[] = [];
  await page.route("https://api.openai.com/**", (route) => {
    const body = route.request().postData() ?? "";
    calls.push(body);
    if (status !== 200)
      return route.fulfill({
        status,
        headers: cors,
        json: { error: { message: "Mocked failure" } },
      });
    // The prompt lists each stop as "- id: name"
    const stops = [...body.matchAll(/\\n- ([a-z0-9-]+): /g)].map(([, id]) => ({
      id,
      weatherAdvice: `Weather tip for ${id}`,
      crowdAdvice: `Crowd tip for ${id}`,
    }));
    return route.fulfill({
      headers: cors,
      json: {
        id: "resp_1",
        object: "response",
        created_at: 1,
        status: "completed",
        model: "mock",
        output: [
          {
            type: "message",
            id: "msg_1",
            role: "assistant",
            status: "completed",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ stops }),
                annotations: [],
              },
            ],
          },
        ],
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    });
  });
  return calls;
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2027-01-13T10:00:00Z"); // a Wednesday
  // Nothing may reach a real service. Later routes win, so tests can answer for one.
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort(),
  );
  await page.route("https://overpass-api.de/**", (route) =>
    route.fulfill({
      headers: cors,
      json: {
        elements: Object.entries(TAGS).map(([osm, opening_hours]) => {
          const [type, id] = osm.split("/");
          return { type, id: Number(id), tags: { opening_hours } };
        }),
      },
    }),
  );
  await page.route("https://api.open-meteo.com/**", async (route) => {
    await new Promise((done) => setTimeout(done, 300)); // slow enough to see the old forecast in use
    const day = (value: number) => Array(24).fill(value);
    await route.fulfill({
      headers: cors,
      json: {
        hourly: {
          weather_code: day(1),
          temperature_2m: day(15),
          precipitation_probability: day(0),
        },
      },
    });
  });
});

test("without opening hours, still gives a walk and says what's missing", async ({
  page,
}) => {
  await page.route("https://overpass-api.de/**", (route) => route.abort());
  await page.goto(
    "?theme=dark-history&date=2027-01-20&time=10:00&hours=3&include=surgeons-hall",
  );
  await expect(
    page.getByText("We couldn't look up opening times"),
  ).toBeVisible();
  await expect(
    page.getByText("We couldn't find opening times for Surgeons' Hall Museums"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Share this walk" }),
  ).toBeVisible();
});

test("still gives a walk when the opening hours library doesn't load", async ({
  page,
}) => {
  await page.route(/opening_hours/, (route) => route.abort());
  await page.goto("/");
  await expect(
    page.getByText("We couldn't look up opening times"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "See the full walk" }),
  ).toBeEnabled();
});

test("keeps the form when the planner doesn't load, and can try again", async ({
  page,
}) => {
  await page.route(/highs.*\.wasm/, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("We couldn't plan this walk.")).toBeVisible();
  await page.getByLabel("Time you have").selectOption("3");
  await expect(page.getByText("We couldn't plan this walk.")).toBeVisible();
  await page.unroute(/highs.*\.wasm/);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("button", { name: "See the full walk" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Time you have")).toHaveValue("3");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("a refresh stays on About, and goes back to the same walk", async ({
  page,
}) => {
  await page.goto(SUMMER);
  await expect(
    page.getByRole("button", { name: "Share this walk" }),
  ).toBeVisible();
  const address = page.url();
  await page.getByRole("banner").getByRole("button", { name: "About" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "How your walk is picked",
  );
  await page.getByRole("button", { name: "Your walk" }).first().click();
  await expect(
    page.getByRole("button", { name: "Share this walk" }),
  ).toBeVisible();
  expect(page.url()).toBe(address);
});

test("a refresh when nothing fits still lets us pick the theme", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Start from").selectOption("botanic-garden");
  await page.getByLabel("Start time").fill("23:55");
  await expect(
    page.getByText("Nothing on this walk fits that time.").first(),
  ).toBeVisible();
  await expect(page).toHaveURL(/time=23/);
  await page.reload();
  await expect(
    page.getByText("Nothing on this walk fits that time.").first(),
  ).toBeVisible();
  await page.getByLabel("Start time").fill("10:30");
  await expect(page.getByText("Our pick for today")).toBeVisible();
});

test("trying today's date doesn't change the start time for other days", async ({
  page,
}) => {
  await page.clock.setFixedTime("2027-01-13T17:10:00Z");
  await page.goto("/");
  const start = page.locator("#time");
  await expect(start).toHaveValue("10:00");
  await page.getByLabel("Date").fill("2027-01-13");
  await expect(start).toHaveValue("17:30");
  await page.getByLabel("Date").fill("2027-01-16");
  await expect(start).toHaveValue("10:00");
});

test("keeps only the newest walk when choices change quickly", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "See the full walk" }),
  ).toBeEnabled();
  for (const hours of ["6", "4", "6", "1"])
    await page.getByLabel("Time you have").selectOption(hours);
  await expect(
    page.getByRole("button", { name: "See the full walk" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "See the full walk" }).click();
  await expect(page).toHaveURL(/hours=1/);
});

test("opens on a finished walk, and asks for AI tips only once it's opened", async ({
  page,
}) => {
  const calls = await mockTips(page);
  await page.goto("/");
  await expect(page.getByText("Our pick for today")).toBeVisible();
  const stops = await stopNames(page);
  expect(stops.length).toBeGreaterThan(1);
  expect(calls).toHaveLength(0);

  await page.getByRole("button", { name: "See the full walk" }).click();
  await expect(page.getByText(/^Crowd tip for /)).toHaveCount(stops.length);
  expect(calls).toHaveLength(1);
});

test("keeps the walk when the AI fails", async ({ page }) => {
  await mockTips(page, 401);
  await page.goto(SUMMER);
  await expect(
    page.getByText("AI tips aren't available for this walk."),
  ).toBeVisible();
  await expect(page.getByText("Calton Hill").first()).toBeVisible();
});

test("a link to a walk with no stops that fit opens the form", async ({
  page,
}) => {
  await page.goto("?theme=nature&date=2027-12-31&time=18:00&hours=2");
  await expect(
    page.getByText("Nothing on this walk fits that time.").first(),
  ).toBeVisible();
  await expect(page.getByLabel("Date")).toHaveValue("2027-12-31");
});

test("Back returns to the walk after trying a date when nothing fits", async ({
  page,
}) => {
  await page.goto(SUMMER);
  await page.getByRole("button", { name: "Change this walk" }).click();
  const stops = await stopNames(page);
  expect(stops.length).toBeGreaterThan(1);
  await page.getByLabel("Date").fill("2027-12-31");
  await expect(
    page.getByText("Nothing on this walk fits that time.").first(),
  ).toBeVisible();

  await page.goBack();
  await expect(
    page.getByRole("button", { name: "Share this walk" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/date=2027-07-10/);
  await page.getByRole("button", { name: "Change this walk" }).click();
  await expect.poll(() => stopNames(page)).toEqual(stops);
});

test.describe("on a phone, messages show where the change was made", () => {
  test.use({ viewport: PHONE });

  test("a place that no longer fits", async ({ page }) => {
    await page.goto("/");
    await choose(page.getByLabel("Must include"), "edinburgh-castle");
    await expect(
      page.locator("ol h3", { hasText: "Edinburgh Castle" }),
    ).toBeVisible();
    await choose(page.getByLabel("Time you have"), "1");
    await expect(
      page.getByText("We couldn't fit in Edinburgh Castle").first(),
    ).toBeInViewport();
  });

  test("a starting point nothing fits from", async ({ page }) => {
    await page.goto("?theme=sunset&date=2027-01-20&time=13:00&hours=1");
    await page.getByRole("button", { name: "Change this walk" }).click();
    await choose(page.getByLabel("Start from"), "botanic-garden");
    await expect(
      page
        .getByRole("region", { name: "Stops" })
        .getByText("Nothing on this walk fits that time."),
    ).toBeInViewport();
  });
});
