import { useSyncExternalStore, type FC, type ReactNode, type Ref } from "react";
import type { Tour } from "../types";
import { formatDate } from "../utils/format";
import { hasPassed, today } from "../utils/time";
import type { Plan } from "../utils/useWalk";
import { Notice } from "./Notices";

const everyMinute = (check: () => void) => {
  const timer = setInterval(check, 60_000);
  return () => clearInterval(timer);
};

interface WalkIntroProps {
  plan: Plan;
  tour: Tour;
  checking: boolean;
  /** True if the visitor hasn't chosen a theme */
  ourPick: boolean;
  title: Ref<HTMLHeadingElement>;
  /** The walk in one line */
  summary?: string;
  /** Goes above the other messages */
  children?: ReactNode;
}

/** The walk's title, the reason for it and anything to know before setting off */
export const WalkIntro: FC<WalkIntroProps> = ({
  plan,
  tour,
  checking,
  ourPick,
  title,
  summary,
  children,
}) => {
  const { date } = plan.preferences;
  const empty = tour.itinerary.length === 0;
  // A page can stay open past the start time, or past midnight. These only redraw it when the answer changes.
  const currentDate = useSyncExternalStore(everyMinute, () => today());
  const passed = useSyncExternalStore(everyMinute, () =>
    hasPassed(date, tour.start),
  );
  const day = date === currentDate ? "today" : formatDate(date);
  const heading = ourPick
    ? `Our pick for ${day}`
    : day === "today"
      ? "Today"
      : day;
  const hills = [tour.origin, ...tour.itinerary.map((i) => i.location)].some(
    (place) => place?.holyroodPark,
  );

  return (
    <>
      <div className="space-y-1" aria-live="polite">
        <p className="font-semibold text-muted-foreground">
          {checking ? "Planning your walk…" : heading}
        </p>
        <h1
          id="walk"
          ref={title}
          tabIndex={-1}
          className="scroll-mt-24 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance outline-none sm:text-5xl"
        >
          {plan.theme.label}
        </h1>
        <p className="pt-1 text-lg leading-snug">
          {plan.reason ?? plan.theme.description}
        </p>
        {summary && <p className="pt-1 font-bold lg:sr-only">{summary}</p>}
      </div>

      {children}
      {tour.replanned && !empty && (
        <Notice role="status">
          The shared stops no longer all fit, so this walk has different ones.
          Check with whoever sent it before you meet.
        </Notice>
      )}
      {tour.hoursUnknown && (
        <Notice role="status">
          We couldn't look up opening times, so this walk only has places that
          never close. Refresh to try again.
        </Notice>
      )}
      {tour.weather.storms && hills && (
        <Notice role="status">
          Thunderstorms are possible, so stay off the hills if you hear thunder.
        </Notice>
      )}
      {passed && !empty && (
        <Notice>
          This walk was due to start at {tour.start}
          {date < currentDate && ` on ${formatDate(date)}`}. If you haven't set
          off, change the {date < currentDate ? "date" : "start time"}.
        </Notice>
      )}
    </>
  );
};
