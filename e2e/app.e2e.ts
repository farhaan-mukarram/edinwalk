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

/** Answers for our server with one tip per stop, or an error. Returns the calls made. */
const mockTips = async (page: Page, status = 200) => {
  const calls: string[] = [];
  await page.route("**/api/tips?*", (route) => {
    const ids = new URL(route.request().url()).searchParams
      .get("stops")!
      .split(",");
    calls.push(route.request().url());
    const stops = ids.map((id) => ({
      id,
      weatherAdvice: `Weather tip for ${id}`,
      crowdAdvice: `Crowd tip for ${id}`,
    }));
    return route.fulfill({
      status,
      json: status === 200 ? { stops } : { error: "Mocked failure" },
    });
  });
  return calls;
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2027-01-13T10:00:00Z"); // a Wednesday
  // Nothing may reach a real service. Later routes win, so tests can answer for one.
  await page.route(
    (url) => url.hostname !== "localhost" || url.pathname.startsWith("/api/"),
    (route) => route.abort(),
  );
  await page.route("**/api/hours", (route) => route.fulfill({ json: TAGS }));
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
  await page.route("**/api/hours", (route) => route.abort());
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
  await page.route(/planner\.worker.*worker_file/, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("We couldn't plan this walk.")).toBeVisible();
  await page.getByLabel("Time you have").selectOption("3");
  await expect(page.getByText("We couldn't plan this walk.")).toBeVisible();
  await page.unroute(/planner\.worker.*worker_file/);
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
  await expect(page).toHaveURL(/stops=/); // added just after the walk appears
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

test("changing the date and back doesn't fetch the same forecast again", async ({
  page,
}) => {
  const dates: (string | null)[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname === "api.open-meteo.com")
      dates.push(url.searchParams.get("start_date"));
  });
  await page.goto("/");
  const open = page.getByRole("button", { name: "See the full walk" });
  await expect(open).toBeEnabled();
  dates.length = 0; // development mode asks twice at first
  await page.getByLabel("Date").fill("2027-01-20");
  await page.getByLabel("Date").fill("2027-01-13");
  await open.click();
  await expect(
    page.getByRole("button", { name: "Share this walk" }),
  ).toBeVisible();
  expect(dates).toEqual(["2027-01-20"]);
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
  await expect(page.getByText(/^Crowds: Crowd tip for /)).toHaveCount(
    stops.length,
  );
  await expect(page.getByText("AI tips", { exact: true })).toHaveCount(
    stops.length,
  );
  expect(calls).toHaveLength(1);
});

test("the real server addresses answer, and refuse a bad request", async ({
  request,
}) => {
  const res = await request.get("/api/tips"); // refused before it could reach OpenAI
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({
    error: "Not a walk we can write tips for",
  });
  const hours = await request.get("/api/hours?x=1"); // refused before it could reach Overpass
  expect(hours.status()).toBe(400);
  expect(await hours.json()).toEqual({ error: "Takes no options" });
});

test("warns about storms only on a walk with hills", async ({ page }) => {
  await page.route("https://api.open-meteo.com/**", (route) => {
    const day = (value: number) => Array(24).fill(value);
    return route.fulfill({
      headers: cors,
      json: {
        hourly: {
          weather_code: day(95),
          temperature_2m: day(15),
          precipitation_probability: day(10),
        },
      },
    });
  });
  await page.goto("?theme=nature&date=2027-07-10&time=10:00&hours=4");
  await expect(
    page.locator("ol h3", { hasText: "Arthur's Seat" }),
  ).toBeVisible();
  const warning = page.getByText("stay off the hills if you hear thunder");
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Change this walk" }).click();
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Old Town & New Town" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Old Town & New Town",
  );
  await expect(warning).toBeHidden();
});

test("keeps the walk when the map can't load", async ({ page }) => {
  await page.route("**/components/TourMap.tsx*", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("The map couldn't load")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "See the full walk" }),
  ).toBeVisible();
});

for (const width of [390, 1280])
  test(`nothing jumps when the walk arrives, ${width}px wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/hours", async (route) => {
      await new Promise((done) => setTimeout(done, 700)); // long enough to see the skeleton
      await route.fallback();
    });
    await page.goto("?theme=nature&date=2027-07-10&time=10:00&hours=4");
    await expect(page.getByText("Planning your walk…")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Share this walk" }),
    ).toBeVisible();
    const jump = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          let total = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              total += (entry as PerformanceEntry & { value: number }).value;
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => done(total), 500);
        }),
    );
    expect(jump).toBeLessThan(0.1); // Google's limit for a good page
  });

test("the theme follows the device until the switch is used", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const root = page.locator("html");
  const dark = page.getByRole("button", { name: "Dark theme" });
  await expect(root).toHaveClass("dark");
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).not.toHaveClass("dark");
  await dark.click();
  await expect(root).toHaveClass("dark");
  await page.reload();
  await expect(root).toHaveClass("dark");
  await expect(dark).toHaveAttribute("aria-pressed", "true");
});

for (const colorScheme of ["light", "dark"] as const)
  test(`text is easy to read in the ${colorScheme} theme`, async ({ page }) => {
    await mockTips(page);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("?theme=nature&date=2027-07-10&time=10:00&hours=4");
    const faint = () =>
      page.evaluate(() => {
        const pixel = document
          .createElement("canvas")
          .getContext("2d", { willReadFrequently: true })!;
        /** Paints colours over each other, as the page does, and gives the brightness of the result */
        const brightness = (colours: string[]) => {
          pixel.clearRect(0, 0, 1, 1);
          for (const colour of colours) {
            pixel.fillStyle = colour;
            pixel.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = [...pixel.getImageData(0, 0, 1, 1).data].map(
            (n) => {
              const c = n / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            },
          );
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const texts = Array.from(
          document.querySelectorAll<HTMLElement>("body *"),
        ).filter(
          (el) =>
            el.checkVisibility() &&
            !el.closest("svg, script, option, :disabled") &&
            Array.from(el.childNodes).some(
              (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim(),
            ),
        );
        return texts.flatMap((el) => {
          const behind: string[] = [];
          for (let at: Element | null = el; at; at = at.parentElement)
            behind.unshift(getComputedStyle(at).backgroundColor);
          const back = brightness(behind);
          const front = brightness([...behind, getComputedStyle(el).color]);
          const contrast =
            (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
          return contrast < 4.5
            ? [`${contrast.toFixed(1)}: ${el.textContent}`]
            : [];
        });
      });
    const change = page.getByRole("button", { name: "Change this walk" });
    await expect(change).toBeVisible();
    await expect(page.getByText(/^Crowds: Crowd tip/).first()).toBeVisible();
    await expect(page.locator(".leaflet-marker-icon").first()).toBeVisible();
    expect(await faint()).toEqual([]);
    // Leaflet has its own colours for these
    const zoom = page.getByRole("button", { name: "Zoom in" });
    await zoom.focus();
    expect(await faint()).toEqual([]);
    await zoom.hover();
    expect(await faint()).toEqual([]);
    await page.getByRole("button", { name: "Show Calton Hill on map" }).click();
    const close = page.locator(".leaflet-popup-close-button");
    await close.hover();
    expect(await faint()).toEqual([]);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("body")).toHaveCSS("color", "rgb(37, 52, 61)"); // dark text, for white paper
    await page.emulateMedia({ media: "screen" });
    await change.click();
    await expect(
      page.getByRole("button", { name: "See the full walk" }),
    ).toBeEnabled();
    await expect(page.locator(".leaflet-marker-icon").first()).toBeVisible();
    expect(await faint()).toEqual([]);
  });

test("keeps the walk when the AI fails", async ({ page }) => {
  await mockTips(page, 502);
  await page.goto(SUMMER);
  await expect(
    page.getByText("AI tips aren't available for this walk."),
  ).toBeVisible();
  await expect(page.getByText("Calton Hill").first()).toBeVisible();
  await expect(page.getByText("AI tips", { exact: true })).toHaveCount(0);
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

test("Back checks saved choices, as a refresh does", async ({ page }) => {
  const calls = await mockTips(page);
  const open = page.getByRole("button", { name: "See the full walk" });
  const share = page.getByRole("button", { name: "Share this walk" });
  await page.goto("/");
  await open.click();
  await expect(page.getByText(/^Crowds: Crowd tip/).first()).toBeVisible();
  // Unchanged choices don't need new tips, which cost money
  await page.goBack();
  await expect(open).toBeEnabled();
  await page.goForward();
  await expect(share).toBeVisible();
  expect(calls).toHaveLength(1);

  await page.clock.setFixedTime("2027-01-14T10:00:00Z"); // the next day
  await page.goBack();
  await expect(page.getByLabel("Date")).toHaveValue("2027-01-14");
  await expect(open).toBeEnabled();

  // A place that has since been renamed or removed
  await page.evaluate(() => {
    const { options, ...place } = history.state;
    const old = { ...options, mustInclude: "gone" };
    history.replaceState({ ...place, options: old }, "");
  });
  await open.click();
  await expect(share).toBeVisible();
  await page.goBack();
  await expect(open).toBeEnabled();
});

test("shows where the visitor is, only once they ask", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  const royalMile = { latitude: 55.9503, longitude: -3.1883, accuracy: 30 };
  await page.addInitScript(() => {
    const { geolocation } = navigator;
    const watching = new Set<number>();
    Object.assign(window, { watching });
    const watch = geolocation.watchPosition.bind(geolocation);
    const clear = geolocation.clearWatch.bind(geolocation);
    geolocation.watchPosition = (...args) => {
      const id = watch(...args);
      watching.add(id);
      return id;
    };
    geolocation.clearWatch = (id) => {
      watching.delete(id);
      clear(id);
    };
  });
  const watching = () =>
    page.evaluate(
      () => (window as unknown as { watching: Set<number> }).watching.size,
    );
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));

  await page.goto(SUMMER);
  const show = page.getByRole("button", { name: "Show where I am" });
  const dot = page.locator(".my-location");
  await expect(show).toBeVisible();
  expect(await watching()).toBe(0);
  const leith = { latitude: 55.9786, longitude: -3.1703 };
  await context.setGeolocation({ ...leith, accuracy: 3000 });
  await show.click();
  await expect(page.getByText("We only have a rough idea")).toBeVisible();
  await expect(dot).toHaveCount(0);
  // Off the edge of the map, so it makes room
  await context.setGeolocation(leith);
  await expect(dot).toBeInViewport();

  // After that the dot moves, but the map doesn't
  const pin = page.locator(".leaflet-marker-icon.map-pin").first();
  const places = async () => [await dot.boundingBox(), await pin.boundingBox()];
  const [dotBefore, pinBefore] = await places();
  await context.setGeolocation({ latitude: 56.02, longitude: -3.19 });
  await expect.poll(() => dot.boundingBox()).not.toEqual(dotBefore);
  expect((await places())[1]).toEqual(pinBefore);

  // An old dot could be in the wrong place
  await context.setGeolocation(null);
  await expect(page.getByText("We can't find your location")).toBeVisible();
  await expect(dot).toHaveCount(0);
  await context.setGeolocation(royalMile);
  await expect(dot).toBeInViewport();

  await page.getByRole("button", { name: "Hide my location" }).click();
  await expect(dot).toHaveCount(0);
  expect(await watching()).toBe(0);
  await show.click();
  await expect(dot).toHaveCount(1);

  await context.setGeolocation({ latitude: 51.5, longitude: -0.12 });
  await expect(page.getByText("You're too far from Edinburgh")).toBeVisible();
  await expect(dot).toHaveCount(0);

  await page.getByRole("button", { name: "Change this walk" }).click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(show).toHaveCount(0);
  expect(await watching()).toBe(0);
  expect(sent.filter((r) => /55\.9503|55\.97[89]6|51\.5/.test(r))).toEqual([]);
});

test("says so when the browser won't share the visitor's location", async ({
  page,
}) => {
  await page.goto(SUMMER);
  const show = page.getByRole("button", { name: "Show where I am" });
  await show.click();
  await expect(
    page.getByText("Your browser isn't sharing your location."),
  ).toBeVisible();
  await expect(show).toBeVisible(); // ready to try again
});

test.describe("on a touch screen", () => {
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

  test("a swipe on the map scrolls the page", async ({ page }) => {
    await page.goto("/");
    const map = page.locator(".leaflet-container");
    await map.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const before = await page.evaluate(() => window.scrollY);
    const touch = await page.context().newCDPSession(page);
    const swipe = (type: "touchStart" | "touchMove", y: number) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: [{ x: 195, y }],
      });
    await swipe("touchStart", 500);
    for (let y = 485; y >= 350; y -= 15) await swipe("touchMove", y);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(before + 50);
  });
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
