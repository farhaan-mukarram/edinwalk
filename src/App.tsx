import React from "react";
import { About } from "./components/About";
import { ItineraryView } from "./components/ItineraryView";
import { PhotoCredit } from "./components/Photo";
import { PhotoGrid } from "./components/PhotoGrid";
import { ShareButton } from "./components/ShareButton";
import { LeftOut, NothingFits, StopList } from "./components/StopList";
import { TourMap } from "./components/TourMap";
import { WalkOptions, type Options } from "./components/WalkOptions";
import { THEMES } from "./data/mockData";
import type { Selection, Theme, Tour } from "./types";
import { getForecast, weatherDuring } from "./utils/conditions";
import { daylight } from "./utils/daylight";
import { formatDate } from "./utils/format";
import { defaultStart, hasPassed, today } from "./utils/pickTheme";
import { addressQuery, fromQuery, fromSaved, isWalkLink, shareQuery, type Place } from "./utils/share";
import { toTime } from "./utils/time";
import { addTips, buildTour, recommendTour, walkWindow, WALKING_KMH } from "./utils/tourGenerator";
import { WalkProfile } from "./components/WalkProfile";
import { WalkStats } from "./components/WalkStats";
import { Button } from "@/components/ui/button";

const everyMinute = (check: () => void) => {
  const timer = setInterval(check, 60_000);
  return () => clearInterval(timer);
};

const summary = ({ itinerary, totalDistanceKm, start, end }: Tour) =>
  `${itinerary.length} ${itinerary.length === 1 ? "stop" : "stops"}, ${totalDistanceKm} km, ${start} to about ${end}`;

function App() {
  const [shared] = React.useState(() => fromQuery(window.location.search));
  // The address holds a started walk. The form's choices are only in the browser's history.
  const [saved] = React.useState(() => (shared ? null : fromSaved(window.history.state)));
  const [badLink, setBadLink] = React.useState(!shared && isWalkLink(window.location.search));
  const [view, setView] = React.useState<Place["view"]>(shared ? "walk" : (saved?.view ?? "pick"));
  const [about, setAbout] = React.useState(saved?.about ?? false);
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [options, setOptions] = React.useState<Options>(() => ({
    durationHours: shared?.durationHours ?? 2,
    ...defaultStart(),
    ...saved?.options,
    ...(shared && {
      date: shared.date,
      startTime: shared.startTime,
      startPoint: shared.startPoint,
      mustInclude: shared.mustInclude,
      stops: shared.stops,
    }),
  }));
  const [forecast, setForecast] = React.useState<{ date: string; hours: Awaited<ReturnType<typeof getForecast>> } | null>(null);
  const [chosen, setChosen] = React.useState<Theme | null>(shared?.theme ?? saved?.chosen ?? null); // null means our pick
  const [tips, setTips] = React.useState<{ for: Tour; result: Tour } | null>(null);
  const tipsRequested = React.useRef<Tour | null>(null);

  const { date } = options;
  // Until the forecast for this date arrives, the plan is still for the old date
  const checking = forecast?.date !== date;

  const title = React.useRef<HTMLHeadingElement>(null);
  const moved = React.useRef(false);
  /** Changes screen, as a new step for the Back button. The effect below fills in the details. */
  const goTo = (next: { view?: Place["view"]; about?: boolean }) => {
    window.history.pushState(null, "");
    window.scrollTo(0, 0);
    moved.current = true;
    setView(next.view ?? view);
    setAbout(next.about ?? false);
    setSelected(null);
  };
  React.useEffect(() => {
    const goBack = ({ state }: PopStateEvent) => {
      if (!state) return;
      const place = state as Place;
      moved.current = true;
      setView(place.view);
      setAbout(place.about);
      setChosen(place.chosen);
      // Keeping the same object when nothing changed saves planning the walk and asking for tips again
      setOptions((now) => (JSON.stringify(now) === JSON.stringify(place.options) ? now : place.options));
      setSelected(null);
    };
    window.addEventListener("popstate", goBack);
    return () => window.removeEventListener("popstate", goBack);
  }, []);
  React.useEffect(() => {
    if (!moved.current || !title.current) return;
    title.current.focus({ preventScroll: true });
    moved.current = false;
  }, [view, about, checking]);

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
  if (view === "walk" && empty && !checking) setView("pick");

  const walkReady = !checking && !empty;

  const planTips = tips && tips.for === plan?.tour ? tips : null;
  const tour = planTips?.result ?? plan?.tour;

  // Tips cost money, so fetch them only once a walk is started or opened from a link
  React.useEffect(() => {
    if (view !== "walk" || !plan || checking || empty || tipsRequested.current === plan.tour) return;
    tipsRequested.current = plan.tour;
    addTips(plan.tour, plan.preferences).then((result) => {
      if (tipsRequested.current === plan.tour) setTips({ for: plan.tour, result });
    });
  }, [view, plan, checking, empty]);

  // A started walk lives in the address, so it can be shared, bookmarked and refreshed.
  // So do choices that give no walk, so a refresh doesn't lose them.
  React.useEffect(() => {
    const place: Place = { view, about, options, chosen };
    // Not planned yet, or a broken link: a refresh should still say so
    const keep = checking || (view === "pick" && badLink);
    const address =
      plan && (view === "walk" || empty)
        ? addressQuery(plan.preferences, plan.tour)
        : window.location.pathname;
    window.history.replaceState(place, "", keep ? undefined : address);
  }, [view, about, options, chosen, plan, checking, empty, badLink]);

  // A page can stay open past the start time, or past midnight. These only redraw it when the answer changes.
  const currentDate = React.useSyncExternalStore(everyMinute, () => today());
  const passed = React.useSyncExternalStore(everyMinute, () => !!tour && hasPassed(date, tour.start));

  const day = date === currentDate ? "today" : formatDate(date);
  const heading = chosen === null ? `Our pick for ${day}` : day === "today" ? "Today" : day;

  const changeOptions = (next: Options) => {
    setBadLink(false);
    setOptions({ ...next, stops: undefined });
  };

  const intro = plan && tour && (
    <>
      <div className="space-y-1" aria-live="polite">
        <p className="font-semibold text-muted-foreground">{checking ? "Checking the forecast…" : heading}</p>
        <h1
          id="walk"
          ref={title}
          tabIndex={-1}
          className="scroll-mt-24 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance outline-none sm:text-5xl"
        >
          {plan.theme.label}
        </h1>
        <p className="pt-1 text-lg leading-snug">{plan.reason ?? plan.theme.description}</p>
        {view === "pick" && !empty && <p className="pt-1 font-bold lg:sr-only">{summary(tour)}</p>}
      </div>

      {badLink && view === "pick" && (
        <p role="status" className="border-l-4 border-foreground pl-3">
          This link doesn't work, so here's our pick instead. If someone sent it to you, ask them to
          share it again.
        </p>
      )}
      {tour.replanned && !empty && (
        <p role="status" className="border-l-4 border-foreground pl-3">
          The shared stops no longer all fit, so this walk has different ones. Check with whoever
          sent it before you meet.
        </p>
      )}
      {passed && !empty && (
        <p className="border-l-4 border-foreground pl-3">
          This walk was due to start at {tour.start}
          {date < currentDate && ` on ${formatDate(date)}`}. If you haven't set off, change the{" "}
          {date < currentDate ? "date" : "start time"}.
        </p>
      )}
    </>
  );

  return (
    <div className="flex min-h-svh flex-col">
      <header className="z-10 flex h-16 items-center justify-between border-b bg-card px-5 sm:px-10 lg:sticky lg:top-0">
        {!about && (
          <a
            href="#walk"
            onClick={(e) => {
              e.preventDefault(); // the address holds the walk
              title.current?.focus();
            }}
            className="sr-only bg-primary font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-4 focus:py-3"
          >
            Skip to walk
          </a>
        )}
        <span className="text-xl font-extrabold">EdinGuide AI</span>
        <nav className="flex gap-6">
          {([["pick", "Your walk"], ["about", "About"]] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                if (about !== (id === "about")) goTo({ about: !about });
              }}
              aria-current={about === (id === "about") ? "page" : undefined}
              className="py-2.5 font-semibold underline-offset-8 outline-offset-4 hover:underline aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-3"
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {about ? (
        <main>
          <About title={title} />
        </main>
      ) : view === "walk" ? (
        <main className="grid flex-1 lg:grid-cols-[minmax(26rem,5fr)_7fr]">
          <div className="h-[26svh] lg:sticky lg:top-16 lg:order-last lg:h-[calc(100svh-4rem)]">
            <TourMap
              stops={(walkReady && tour?.itinerary) || []}
              origin={walkReady ? tour?.origin : undefined}
              selected={selected}
              onSelect={(id) => setSelected({ id, from: "map" })}
            />
          </div>

          <div className="px-5 py-8 sm:px-10 lg:py-12">
            {!plan || !tour || !walkReady ? (
              <p role="status" className="text-lg">Checking the forecast…</p>
            ) : (
              <div className="max-w-xl space-y-6">
                {intro}
                <LeftOut tour={tour} />
                <WalkProfile tour={tour} />
                <ShareButton
                  title={`${plan.theme.label} walk in Edinburgh`}
                  query={shareQuery(plan.preferences, plan.tour)}
                >
                  <Button variant="outline" className="h-12" onClick={() => goTo({ view: "pick" })}>
                    Change this walk
                  </Button>
                </ShareButton>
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
                <ItineraryView
                  tour={tour}
                  tipsLoading={planTips === null}
                  selected={selected}
                  onSelect={(id) => setSelected({ id, from: "list" })}
                />
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-[77.5rem] flex-1 flex-col gap-6 px-5 pb-8 sm:px-10 lg:pt-7">
          <div className="flex flex-col gap-5">
            {plan && tour ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                  <div className="space-y-3 lg:flex-1">{intro}</div>
                  {empty ? (
                    <p role="alert" className="w-full text-lg font-semibold">
                      <NothingFits />
                    </p>
                  ) : (
                    // Until the new forecast arrives, this is still the walk for the old date
                    <Button
                      size="lg"
                      className="max-lg:w-full"
                      disabled={checking}
                      onClick={() => {
                        setBadLink(false);
                        goTo({ view: "walk" });
                      }}
                    >
                      See the full walk
                    </Button>
                  )}
                </div>
                {!empty && <PhotoGrid tour={tour} className="max-lg:order-first max-lg:-mx-5 sm:max-lg:-mx-10" />}
              </>
            ) : (
              <p role="status" className="min-h-[34rem] pt-6 text-lg">Checking the forecast…</p>
            )}
          </div>

          <WalkOptions
            options={options}
            onChange={changeOptions}
            theme={plan?.theme.id}
            onThemeChange={(theme) => {
              setChosen(theme);
              changeOptions(options);
            }}
          />

          {tour && (
            <>
              {!empty && <LeftOut tour={tour} />}
              {!empty && <WalkStats tour={tour} />}
              <div className="grid gap-8 border-t pt-7 lg:grid-cols-2 lg:gap-12">
                <StopList tour={tour} options={options} onChange={changeOptions} />
                <div className="overflow-hidden rounded-2xl border lg:sticky lg:top-20 lg:self-start">
                  <div className="h-60 sm:h-88">
                    <TourMap stops={tour.itinerary} origin={tour.origin} selected={null} />
                  </div>
                  {!empty && (
                    <div className="space-y-2 pt-4 pb-5 [&_figcaption]:px-5">
                      <h2 className="px-5 text-2xl font-extrabold">Hills</h2>
                      <WalkProfile tour={tour} />
                      <p className="px-5 text-sm text-muted-foreground">
                        Times assume an easy {WALKING_KMH} km an hour on the flat. Want to take it
                        slower? Choose less time for a shorter walk.
                      </p>
                    </div>
                  )}
                </div>
              </div>
              {!empty && (
                <p className="text-sm text-muted-foreground">
                  {tour.itinerary.map(({ location }) => (
                    <React.Fragment key={location.id}>
                      {location.name}: <PhotoCredit id={location.id} />.{" "}
                    </React.Fragment>
                  ))}
                </p>
              )}
            </>
          )}
        </main>
      )}
    </div>
  );
}

export default App;
