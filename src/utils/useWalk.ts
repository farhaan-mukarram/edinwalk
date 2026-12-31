import React from "react";
import { THEMES } from "../data/mockData";
import type {
  Options,
  Theme,
  ThemeDetail,
  Tour,
  TourPreferences,
} from "../types";
import { getForecast } from "./conditions";
import { getOpeningTimes, type OpeningTimes } from "./openingHours";
import { stopSolving, warmUp } from "./solver";
import { addTips, planWalk } from "./tourGenerator";

interface Request {
  options: Options;
  /** Null means our pick */
  chosen: Theme | null;
}

interface Plan extends Awaited<ReturnType<typeof planWalk>> {
  /** The choices it was planned for */
  request: Request;
  preferences: TourPreferences;
  theme: ThemeDetail;
}

/**
 * Plans the walk for these choices, and plans it again when they change.
 * Until the new walk is ready (`checking`), `plan` and `tour` are still the old one.
 * `tour` is the planned walk, with tips once they arrive. Tips cost money, so they wait until `started`.
 */
export const useWalk = (
  options: Options,
  chosen: Theme | null,
  started: boolean,
) => {
  const [forecast, setForecast] = React.useState<{
    date: string;
    hours: Awaited<ReturnType<typeof getForecast>>;
  } | null>(null);
  const [times, setTimes] = React.useState<OpeningTimes | null>(null);
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const [failure, setFailure] = React.useState<{
    request: Request;
    attempt: number;
  } | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const [tips, setTips] = React.useState<{ for: Tour; result: Tour } | null>(
    null,
  );
  const tipsRequested = React.useRef<Tour | null>(null);

  // The same object until a choice really changes, so going Back to the same ones doesn't plan or ask for tips again
  const key = JSON.stringify({ options, chosen });
  const request = React.useMemo((): Request => JSON.parse(key), [key]);
  const { date } = request.options;
  const checking = plan?.request !== request;
  // Any new choice tries again
  const failed = failure?.request === request && failure.attempt === attempt;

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
    warmUp();
    getOpeningTimes().then(setTimes);
  }, []);

  React.useEffect(() => {
    if (forecast?.date !== date || !times) return;
    let stale = false;
    planWalk(request.options, request.chosen, forecast.hours, times).then(
      (walk) => {
        if (stale) return;
        const theme = THEMES.find((t) => t.id === walk.tour.theme)!;
        setPlan({
          ...walk,
          request,
          preferences: { ...request.options, theme: theme.id },
          theme,
        });
      },
      (error) => {
        console.error("Planning failed:", error);
        if (!stale) setFailure({ request, attempt });
      },
    );
    return () => {
      stale = true;
      stopSolving();
    };
  }, [forecast, times, request, date, attempt]);

  React.useEffect(() => {
    if (
      !started ||
      !plan ||
      checking ||
      !plan.tour.itinerary.length ||
      tipsRequested.current === plan.tour
    )
      return;
    tipsRequested.current = plan.tour;
    addTips(plan.tour).then((result) => {
      if (tipsRequested.current === plan.tour)
        setTips({ for: plan.tour, result });
    });
  }, [started, plan, checking]);

  const planTips = tips && tips.for === plan?.tour ? tips : null;
  return {
    plan,
    tour: planTips?.result ?? plan?.tour,
    tipsLoading: planTips === null,
    checking,
    failed,
    retry: () => setAttempt((n) => n + 1),
  };
};
