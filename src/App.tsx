import React from "react";
import { About } from "./components/About";
import { ItineraryView } from "./components/ItineraryView";
import { Photo } from "./components/Photo";
import { ShareButton } from "./components/ShareButton";
import { TourMap } from "./components/TourMap";
import { WalkOptions, type Options } from "./components/WalkOptions";
import { THEMES } from "./data/mockData";
import type { Selection, Theme, Tour } from "./types";
import { getForecast, weatherDuring } from "./utils/conditions";
import { daylight } from "./utils/daylight";
import { formatDate } from "./utils/format";
import { defaultStart, hasPassed, today } from "./utils/pickTheme";
import { addressQuery, fromQuery, isWalkLink, shareQuery } from "./utils/share";
import { toTime } from "./utils/time";
import { addTips, buildTour, recommendTour, walkWindow } from "./utils/tourGenerator";
import { WalkProfile } from "./components/WalkProfile";
import { Button } from "@/components/ui/button";

// Full rows where possible, so no photo is left on its own: columns where space is tight (phones, and beside the map on small laptops), then elsewhere
const photoColumns = (n: number) =>
  ({ "--few": n === 4 ? 2 : Math.min(n, 3), "--many": n > 4 ? Math.ceil(n / 2) : n }) as React.CSSProperties;

const everyMinute = (check: () => void) => {
  const timer = setInterval(check, 60_000);
  return () => clearInterval(timer);
};

const focusOnMount = (el: HTMLElement | null) => el?.focus();

function App() {
  const [shared] = React.useState(() => fromQuery(window.location.search));
  const [badLink, setBadLink] = React.useState(!shared && isWalkLink(window.location.search));
  const [view, setView] = React.useState<"pick" | "walk">(shared ? "walk" : "pick");
  const [about, setAbout] = React.useState(false);
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [options, setOptions] = React.useState<Options>(() => ({
    durationHours: shared?.durationHours ?? 2,
    pace: shared?.pace ?? "moderate",
    ...defaultStart(),
    ...(shared && {
      date: shared.date,
      startTime: shared.startTime,
      startPoint: shared.startPoint,
      mustInclude: shared.mustInclude,
      stops: shared.stops,
    }),
  }));
  const [forecast, setForecast] = React.useState<{ date: string; hours: Awaited<ReturnType<typeof getForecast>> } | null>(null);
  const [chosen, setChosen] = React.useState<Theme | null>(shared?.theme ?? null); // null means our pick
  const [tips, setTips] = React.useState<{ for: Tour; result: Tour } | null>(null);
  const tipsRequested = React.useRef<Tour | null>(null);

  const { date } = options;
  React.useEffect(() => {
    let stale = false;
    getForecast(date).then((hours) => {
      if (!stale) setForecast({ date, hours });
    });
    return () => {
      stale = true;
    };
  }, [date]);

  const plan = React.useMemo(() => {
    if (!forecast) return null;
    // After a date change, keep the current walk on screen until the new forecast arrives
    const { date, hours } = forecast;
    const weather = weatherDuring(hours, walkWindow({ ...options, date, theme: chosen ?? undefined }));
    const recommended = recommendTour({ ...options, date }, weather);
    const preferences = { ...options, date, theme: chosen ?? recommended.tour.theme };
    const ours = preferences.theme === recommended.tour.theme;
    return {
      preferences,
      theme: THEMES.find((t) => t.id === preferences.theme)!,
      reason: ours ? recommended.reason : undefined,
      tour: ours ? recommended.tour : buildTour(preferences, weather),
    };
  }, [forecast, options, chosen]);

  const empty = plan?.tour.itinerary.length === 0;
  // A shared walk with nothing left to show opens on the form instead, which then stays put
  if (view === "walk" && empty) setView("pick");

  const planTips = tips && tips.for === plan?.tour ? tips : null;
  const tour = planTips?.result ?? plan?.tour;

  // Tips cost money, so fetch them only once a walk is started or opened from a link
  React.useEffect(() => {
    if (view !== "walk" || !plan || empty || tipsRequested.current === plan.tour) return;
    tipsRequested.current = plan.tour;
    addTips(plan.tour, plan.preferences).then((result) => {
      if (tipsRequested.current === plan.tour) setTips({ for: plan.tour, result });
    });
  }, [view, plan, empty]);

  // A started walk lives in the address, so it can be shared, bookmarked and refreshed.
  // So do choices that give no walk, so a refresh doesn't lose them.
  React.useEffect(() => {
    if (view === "walk" && !plan) return;
    if (view === "pick" && badLink) return; // a refresh should still say the link is broken
    window.history.replaceState(
      null,
      "",
      plan && (view === "walk" || empty)
        ? addressQuery(plan.preferences, plan.tour)
        : window.location.pathname,
    );
  }, [view, plan, empty, badLink]);

  // A page can stay open past the start time, or past midnight. These only redraw it when the answer changes.
  const currentDate = React.useSyncExternalStore(everyMinute, () => today());
  const passed = React.useSyncExternalStore(everyMinute, () => !!tour && hasPassed(date, tour.start));

  const day =
    forecast?.date !== date ? "Checking the forecast…" : date === currentDate ? "Today" : formatDate(date);

  return (
    <div className="flex min-h-svh flex-col">
      <header className="z-10 flex h-16 items-center justify-between bg-foreground px-5 text-background sm:px-8 lg:sticky lg:top-0">
        <span className="text-xl font-extrabold">EdinGuide AI</span>
        <nav className="flex gap-6">
          {([["pick", "Your walk"], ["about", "About"]] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setAbout(id === "about");
                if (id === "about") setSelected(null);
              }}
              aria-current={about === (id === "about") ? "page" : undefined}
              className="py-2 font-semibold underline-offset-8 outline-offset-4 outline-background hover:underline aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-3"
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {about ? (
        <main>
          <About />
        </main>
      ) : (
        <main className="grid flex-1 lg:grid-cols-[minmax(26rem,5fr)_7fr]">
          <div className="h-[34svh] lg:sticky lg:top-16 lg:order-last lg:h-[calc(100svh-4rem)]">
            <TourMap
              stops={tour?.itinerary ?? []}
              origin={tour?.origin}
              selected={selected}
              onSelect={view === "walk" ? (id) => setSelected({ id, from: "map" }) : undefined}
            />
          </div>

          <div className="px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
            <div className="max-w-xl space-y-6">
              {!plan || !tour ? (
                <p role="status" className="min-h-[34.5rem] text-lg">Checking the forecast…</p>
              ) : (
                <>
                  <div className="space-y-3" aria-live="polite">
                    <p className="text-lg font-semibold">{day}</p>
                    <h1
                      key={view}
                      ref={view === "walk" ? focusOnMount : undefined}
                      tabIndex={-1}
                      className="text-4xl leading-[1.05] font-extrabold tracking-tight outline-none sm:text-6xl"
                    >
                      {plan.theme.label}
                    </h1>
                    <p className="text-xl leading-snug">
                      {plan.reason ?? plan.theme.description}
                    </p>
                  </div>

                  {badLink && view === "pick" && (
                    <p role="status" className="border-l-4 border-primary pl-3">
                      This link doesn't work, so here's our pick instead. If someone sent it to you,
                      ask them to share it again.
                    </p>
                  )}
                  {tour.replanned && !empty && (
                    <p role="status" className="border-l-4 border-primary pl-3">
                      The shared stops no longer all fit, so this walk has different ones. Check
                      with whoever sent it before you meet.
                    </p>
                  )}
                  {tour.leftOut && !empty && (
                    <p role="status" className="border-l-4 border-primary pl-3">
                      We couldn't fit in {tour.leftOut.name}: it's closed or there isn't enough time.
                      Try a longer walk, or another start time or date.
                    </p>
                  )}
                  {passed && !empty && (
                    <p className="border-l-4 border-primary pl-3">
                      This walk was due to start at {tour.start}
                      {date < currentDate && ` on ${formatDate(date)}`}. If you haven't set off,
                      change the {date < currentDate ? "date" : "start time"}.
                    </p>
                  )}

                  {empty ? (
                    <p role="alert" className="text-lg font-semibold">
                      Nothing on this walk fits that time. Allow longer, start earlier or pick
                      another theme.
                    </p>
                  ) : (
                    <>
                      <WalkProfile tour={tour} />

                      {view === "walk" ? (
                        <ShareButton
                          title={`${plan.theme.label} walk in Edinburgh`}
                          query={shareQuery(plan.preferences, plan.tour)}
                        />
                      ) : (
                        // Until the new forecast arrives, this is still the walk for the old date
                        <Button
                          size="lg"
                          disabled={forecast?.date !== date}
                          onClick={() => {
                            setBadLink(false);
                            setView("walk");
                          }}
                        >
                          Start this walk
                        </Button>
                      )}

                      {view === "pick" && (
                        <ol
                          className="grid grid-cols-[repeat(var(--few),minmax(0,1fr))] gap-x-2 gap-y-4 sm:max-lg:grid-cols-[repeat(var(--many),minmax(0,1fr))] min-[1400px]:grid-cols-[repeat(var(--many),minmax(0,1fr))]"
                          style={photoColumns(tour.itinerary.length)}
                          aria-label="Stops on this walk"
                        >
                          {tour.itinerary.map(({ location }, i) => (
                            <li key={location.id} className="relative text-sm leading-tight font-semibold">
                              <span aria-hidden="true" className="map-pin absolute top-1.5 left-1.5 size-7">{i + 1}</span>
                              <Photo id={location.id} className="mb-1.5" />
                              {location.name}
                            </li>
                          ))}
                        </ol>
                      )}

                      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">
                        <dt className="text-muted-foreground">Walk</dt>
                        <dd>
                          {tour.itinerary.length} {tour.itinerary.length === 1 ? "stop" : "stops"} and{" "}
                          {tour.totalDistanceKm} km on foot
                        </dd>
                        <dt className="text-muted-foreground">Time</dt>
                        <dd>
                          {tour.start} to about {tour.end}
                          {tour.walkBack && ", including the walk back"}
                        </dd>
                        {tour.theme === "sunset" && (
                          <>
                            <dt className="text-muted-foreground">Sunset</dt>
                            <dd>{toTime(daylight(tour.date).sunset)}</dd>
                          </>
                        )}
                        <dt className="text-muted-foreground">Start</dt>
                        <dd>{(tour.origin ?? tour.itinerary[0].location).name}</dd>
                        <dt className="text-muted-foreground">Weather</dt>
                        <dd>{tour.weather.summary}</dd>
                        <dt className="text-muted-foreground">Crowds</dt>
                        <dd>{tour.crowds} (our estimate)</dd>
                      </dl>

                      {view === "walk" && (
                        <>
                          <ItineraryView
                            tour={tour}
                            tipsLoading={planTips === null}
                            selected={selected}
                            onSelect={(id) => setSelected({ id, from: "list" })}
                          />
                          <Button
                            variant="outline"
                            onClick={() => {
                              setView("pick");
                              setSelected(null);
                            }}
                          >
                            Change this walk
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
              {view === "pick" && (
                <WalkOptions
                  options={options}
                  onChange={(next) => {
                    setBadLink(false);
                    setOptions({ ...next, stops: undefined });
                  }}
                  theme={plan?.theme.id}
                  onThemeChange={(theme) => {
                    setBadLink(false);
                    setChosen(theme);
                    setOptions({ ...options, stops: undefined });
                  }}
                />
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

export default App;
