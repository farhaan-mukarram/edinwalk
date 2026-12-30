import React from "react";
import { About } from "./components/About";
import { ItineraryView } from "./components/ItineraryView";
import { Footer } from "./components/Footer";
import { PhotoGrid } from "./components/PhotoGrid";
import { ShareButton } from "./components/ShareButton";
import { LeftOut, NothingFits, StopList } from "./components/StopList";
import { TourMap } from "./components/TourMap";
import { WalkOptions, type Options } from "./components/WalkOptions";
import { THEMES } from "./data/mockData";
import type { Selection, Theme, ThemeDetail, Tour, TourPreferences } from "./types";
import { getForecast } from "./utils/conditions";
import { daylight } from "./utils/daylight";
import { formatDate } from "./utils/format";
import { getOpeningTimes, type OpeningTimes } from "./utils/openingHours";
import { defaultStart, hasPassed, today } from "./utils/pickTheme";
import { addressQuery, fromQuery, fromSaved, isWalkLink, shareQuery, type Place } from "./utils/share";
import { stopSolving } from "./utils/solver";
import { toTime } from "./utils/time";
import { addTips, planWalk, WALKING_KMH } from "./utils/tourGenerator";
import { WalkProfile } from "./components/WalkProfile";
import { WalkStats } from "./components/WalkStats";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Plan extends Awaited<ReturnType<typeof planWalk>> {
  /** The choices it was planned for */
  options: Options;
  chosen: Theme | null;
  preferences: TourPreferences;
  theme: ThemeDetail;
}

const everyMinute = (check: () => void) => {
  const timer = setInterval(check, 60_000);
  return () => clearInterval(timer);
};

const summary = ({ itinerary, totalDistanceKm, start, end }: Tour) =>
  `${itinerary.length} ${itinerary.length === 1 ? "stop" : "stops"}, ${totalDistanceKm} km, ${start} to about ${end}`;

function App() {
  const [link] = React.useState(() => fromQuery(window.location.search));
  // The address holds a started walk. The form's choices are only in the browser's history.
  const [saved] = React.useState(() => fromSaved(window.history.state));
  // A form where nothing fits is in the address too, but its saved choices say more
  const shared = saved?.view === "pick" ? null : link;
  const [badLink, setBadLink] = React.useState(!link && isWalkLink(window.location.search));
  const [view, setView] = React.useState<Place["view"]>(shared ? "walk" : (saved?.view ?? "pick"));
  const [about, setAbout] = React.useState(saved?.about ?? false);
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [options, setOptions] = React.useState<Options>(() => ({
    durationHours: 2,
    ...defaultStart(),
    ...saved?.options,
    ...(shared && {
      durationHours: shared.durationHours,
      date: shared.date,
      startTime: shared.startTime,
      startPoint: shared.startPoint,
      mustInclude: shared.mustInclude,
      stops: shared.stops,
    }),
  }));
  const [forecast, setForecast] = React.useState<{ date: string; hours: Awaited<ReturnType<typeof getForecast>> } | null>(null);
  const [times, setTimes] = React.useState<OpeningTimes | null>(null);
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const [failure, setFailure] = React.useState<Pick<Plan, "options" | "chosen"> | null>(null);
  const [chosen, setChosen] = React.useState<Theme | null>(shared?.theme ?? saved?.chosen ?? null); // null means our pick
  const [tips, setTips] = React.useState<{ for: Tour; result: Tour } | null>(null);
  const tipsRequested = React.useRef<Tour | null>(null);

  const { date } = options;
  // Until the new walk is ready, the one on screen is still for the old choices
  const checking = plan?.options !== options || plan.chosen !== chosen;
  // Any new choice tries again
  const failed = failure?.options === options && failure.chosen === chosen;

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
  React.useEffect(() => {
    getOpeningTimes().then(setTimes);
  }, []);

  React.useEffect(() => {
    if (forecast?.date !== date || !times) return;
    let stale = false;
    planWalk(options, chosen, forecast.hours, times).then(
      (walk) => {
        if (stale) return;
        const theme = THEMES.find((t) => t.id === walk.tour.theme)!;
        setPlan({ ...walk, options, chosen, preferences: { ...options, theme: theme.id }, theme });
      },
      (error) => {
        console.error("Planning failed:", error);
        if (!stale) setFailure({ options, chosen });
      },
    );
    return () => {
      stale = true;
      stopSolving();
    };
  }, [forecast, times, options, chosen, date]);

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
        <p className="font-semibold text-muted-foreground">{checking ? "Planning your walk…" : heading}</p>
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
      {tour.hoursUnknown && (
        <p role="status" className="border-l-4 border-foreground pl-3">
          We couldn't look up opening times, so this walk only has places that never close. Refresh
          to try again.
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

  const progress = failed ? (
    <div role="alert" className="space-y-4 text-lg">
      <p className="font-semibold">We couldn't plan this walk. Check your connection and try again.</p>
      <Button
        size="lg"
        onClick={() => {
          moved.current = true; // this button goes, so move the focus to the walk
          setOptions({ ...options });
        }}
      >
        Try again
      </Button>
    </div>
  ) : (
    <p role="status" className="text-lg">Planning your walk…</p>
  );

  const navLinks = (className: string) =>
    ([["pick", "Your walk"], ["about", "About"]] as const).map(([id, label]) => (
      <button
        key={id}
        onClick={() => {
          if (about !== (id === "about")) goTo({ about: !about });
          else window.scrollTo(0, 0);
        }}
        aria-current={about === (id === "about") ? "page" : undefined}
        className={className}
      >
        {label}
      </button>
    ));

  return (
    <div className="flex min-h-svh flex-col">
      <header className="z-10 flex h-16 items-center justify-between bg-foreground px-5 text-background [--ring:#fff] sm:px-10 lg:sticky lg:top-0">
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
        <span className="flex items-center gap-2.5 text-xl font-extrabold">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-9 max-[359px]:hidden" />
          EdinWalk
        </span>
        <nav className="flex gap-1">
          {navLinks(
            "rounded-lg px-2 py-2.5 font-semibold hover:bg-background/15 aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground min-[360px]:px-3",
          )}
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
              progress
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
            {plan && tour && !failed ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                  <div className="space-y-3 lg:flex-1">{intro}</div>
                  {empty ? (
                    <p role="alert" className="w-full text-lg font-semibold">
                      <NothingFits />
                    </p>
                  ) : (
                    // Until the new walk is ready, this is still the old one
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
              <div className={cn("pt-6", !failed && "min-h-[34rem]")}>{progress}</div>
            )}
          </div>

          <WalkOptions
            options={options}
            onChange={changeOptions}
            theme={chosen ?? plan?.theme.id}
            onThemeChange={(theme) => {
              setChosen(theme);
              changeOptions(options);
            }}
          />

          {tour && !failed && (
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
            </>
          )}
        </main>
      )}
      <Footer>{navLinks("min-h-11 underline underline-offset-4")}</Footer>
    </div>
  );
}

export default App;
