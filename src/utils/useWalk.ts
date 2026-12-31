import { useEffect, useMemo, useRef, useState } from "react";
import { THEMES } from "../data/places";
import type {
  Options,
  Theme,
  ThemeDetail,
  Tour,
  TourPreferences,
} from "../types";
import { getForecast } from "./conditions";
import { getOpeningTimes, type OpeningTimes } from "./openingHours";
import { stopPlanning } from "./planner";
import { addTips } from "./tips";
import { planWalk } from "./tourGenerator";

interface Request {
  options: Options;
  /** Null means our pick */
  chosen: Theme | null;
}

export interface Plan extends Awaited<ReturnType<typeof planWalk>> {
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
  const [forecast, setForecast] = useState<{
    date: string;
    hours: Awaited<ReturnType<typeof getForecast>>;
  } | null>(null);
  const [times, setTimes] = useState<OpeningTimes | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [failure, setFailure] = useState<{
    request: Request;
    attempt: number;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tips, setTips] = useState<{ for: Tour; result: Tour } | null>(null);
  const tipsRequested = useRef<Tour | null>(null);

  // The same object until a choice really changes, so going Back to the same ones doesn't plan or ask for tips again
  const key = JSON.stringify({ options, chosen });
  const request = useMemo((): Request => JSON.parse(key), [key]);
  const { date } = request.options;
  const checking = plan?.request !== request;
  // Any new choice tries again
  const failed = failure?.request === request && failure.attempt === attempt;

  const forecastDate = forecast?.date;
  useEffect(() => {
    // Changing the date and back: a second copy would plan the same walk again
    if (forecastDate === date) return;
    let stale = false;
    getForecast(date).then((hours) => {
      if (!stale) setForecast({ date, hours });
    });
    return () => {
      stale = true;
    };
  }, [date, forecastDate]);
  useEffect(() => {
    getOpeningTimes().then(setTimes);
  }, []);

  useEffect(() => {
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
      stopPlanning();
    };
  }, [forecast, times, request, date, attempt]);

  useEffect(() => {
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

export type Walk = ReturnType<typeof useWalk>;
