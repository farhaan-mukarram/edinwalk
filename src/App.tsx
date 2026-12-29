import React from "react";
import { About } from "./components/About";
import { ItineraryView } from "./components/ItineraryView";
import { TourMap } from "./components/TourMap";
import { WalkOptions, type Options } from "./components/WalkOptions";
import { THEMES } from "./data/mockData";
import type { Theme, Tour, Weather } from "./types";
import { getWeather } from "./utils/conditions";
import { formatDate, formatDuration } from "./utils/format";
import { defaultDate, pickTheme, today } from "./utils/pickTheme";
import { addTips, buildTour } from "./utils/tourGenerator";
import { Button } from "@/components/ui/button";

const focusOnMount = (el: HTMLElement | null) => el?.focus();

function App() {
  const [view, setView] = React.useState<"pick" | "walk" | "about">("pick");
  const [options, setOptions] = React.useState<Options>(() => ({
    durationHours: 2,
    pace: "moderate",
    date: defaultDate(),
  }));
  const [forecast, setForecast] = React.useState<{ date: string; weather: Weather } | null>(null);
  const [chosen, setChosen] = React.useState<Theme | null>(null); // null means our pick
  const [tips, setTips] = React.useState<{ for: Tour; result: Tour | null } | null>(null);

  const { date } = options;
  React.useEffect(() => {
    let stale = false;
    getWeather(date).then((weather) => {
      if (!stale) setForecast({ date, weather });
    });
    return () => {
      stale = true;
    };
  }, [date]);

  const plan = React.useMemo(() => {
    if (forecast?.date !== options.date) return null;
    const pick = pickTheme(forecast.weather, options.date, options.durationHours);
    const preferences = { ...options, theme: chosen ?? pick.theme };
    return {
      preferences,
      pick,
      theme: THEMES.find((t) => t.id === preferences.theme)!,
      tour: buildTour(preferences, forecast.weather),
    };
  }, [forecast, options, chosen]);

  const planTips = tips && tips.for === plan?.tour ? tips : null;
  const tour = planTips?.result ?? plan?.tour;

  const startWalk = async () => {
    if (!plan) return;
    setView("walk");
    if (planTips) return;
    setTips({ for: plan.tour, result: null });
    const result = await addTips(plan.tour, plan.preferences);
    setTips((current) => (current?.for === plan.tour ? { for: plan.tour, result } : current));
  };

  const day = options.date === today() ? "Today" : formatDate(options.date);

  return (
    <div className="flex min-h-svh flex-col">
      <header className="z-10 flex h-16 items-center justify-between bg-foreground px-5 text-background sm:px-8 lg:sticky lg:top-0">
        <span className="text-xl font-extrabold">EdinGuide AI</span>
        <nav className="flex gap-6">
          {([["pick", "Your walk"], ["about", "About"]] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              aria-current={(view === "about") === (id === "about") ? "page" : undefined}
              className="py-2 font-semibold underline-offset-8 outline-offset-4 outline-background hover:underline aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-3"
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {view === "about" ? (
        <main>
          <About />
        </main>
      ) : (
        <main className="grid flex-1 lg:grid-cols-[minmax(26rem,5fr)_7fr]">
          <div className="h-[34svh] lg:sticky lg:top-16 lg:order-last lg:h-[calc(100svh-4rem)]">
            <TourMap stops={tour?.itinerary ?? []} />
          </div>

          <div className="px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
            <div className="max-w-xl space-y-6">
              {!plan || !tour ? (
                // Same height as a loaded walk, so the form below stays put
                <p role="status" className="min-h-[23.4rem] text-lg">Checking the forecast…</p>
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
                      {plan.theme.id === plan.pick.theme ? plan.pick.reason : plan.theme.description}
                    </p>
                  </div>

                  <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">
                    <dt className="text-muted-foreground">Walk</dt>
                    <dd>
                      {tour.itinerary.length} stops, about {formatDuration(tour.totalDurationMin)}, at
                      least {tour.totalDistanceKm} km
                    </dd>
                    <dt className="text-muted-foreground">Start</dt>
                    <dd>{tour.itinerary[0].location.name}</dd>
                    <dt className="text-muted-foreground">Weather</dt>
                    <dd>{tour.weather.summary}</dd>
                    <dt className="text-muted-foreground">Crowds</dt>
                    <dd>{tour.crowds} (our estimate)</dd>
                  </dl>

                  {view === "walk" ? (
                    <>
                      <ItineraryView
                        tour={tour}
                        tipsLoading={planTips !== null && planTips.result === null}
                      />
                      <Button variant="outline" onClick={() => setView("pick")}>
                        Change this walk
                      </Button>
                    </>
                  ) : (
                    <Button size="lg" onClick={startWalk}>Start this walk</Button>
                  )}
                </>
              )}
              {view === "pick" && (
                <WalkOptions
                  options={options}
                  onChange={setOptions}
                  theme={plan?.theme.id}
                  onThemeChange={setChosen}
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
