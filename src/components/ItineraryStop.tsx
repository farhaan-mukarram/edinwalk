import { useEffect, useRef, type FC } from "react";
import { cn } from "cn";
import type { Selection, Tour } from "../types";
import { formatDuration, formatGettingThere } from "../utils/format";
import { Photo } from "./Photo";
import { Skeleton } from "@/components/ui/skeleton";

const LINK = "min-h-11 py-2.5 underline underline-offset-4"; // tall enough to tap

interface ItineraryStopProps {
  stop: Tour["itinerary"][number];
  number: number;
  last: boolean;
  tipsLoading: boolean;
  /** Whether to leave room for a weather tip */
  forecast: boolean;
  selected: Selection | null;
  onSelect: (id: string) => void;
}

/** One stop on the full walk, with its photo, links and tips */
export const ItineraryStop: FC<ItineraryStopProps> = ({
  stop: {
    location,
    arrival,
    visitMin,
    walkMin,
    waitMin,
    weatherAdvice,
    crowdAdvice,
  },
  number,
  last,
  tipsLoading,
  forecast,
  selected,
  onSelect,
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (selected?.from !== "map" || selected.id !== location.id) return;
    heading.current?.scrollIntoView();
    heading.current?.focus({ preventScroll: true });
  }, [selected, location.id]);

  return (
    <li className="relative flex gap-4 pb-8 last:pb-0 sm:gap-5">
      {!last && (
        <span
          aria-hidden="true"
          className="absolute top-9 bottom-0 left-4 w-0.5 bg-foreground"
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          "map-pin size-[34px] shrink-0",
          location.id === selected?.id && "map-pin-selected",
        )}
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <h3
          ref={heading}
          tabIndex={-1}
          className="scroll-mt-6 text-xl leading-tight font-bold outline-none lg:scroll-mt-24"
        >
          {location.name}
        </h3>
        <p>
          <strong className="text-lg">{arrival}</strong>, stay about{" "}
          {formatDuration(visitMin)}
          {location.indoor && ", indoors"}
        </p>
        {(walkMin > 0 || waitMin > 0) && (
          <p className="text-muted-foreground">
            {formatGettingThere({ walkMin, waitMin })} before this stop
          </p>
        )}
        <div className="py-2">
          <Photo id={location.id} />
        </div>
        <p>{location.description}</p>
        <div className="flex flex-wrap gap-x-5">
          <button
            type="button"
            onClick={() => onSelect(location.id)}
            className={LINK}
          >
            Show<span className="sr-only"> {location.name}</span> on map
          </button>
          {/* With no starting point given, it sets off from wherever the visitor is */}
          <a
            href={`https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${location.lat},${location.lng}`}
            target="_blank"
            rel="noreferrer"
            className={LINK}
          >
            Directions
            <span className="sr-only">
              {" "}
              to {location.name} (opens in a new tab)
            </span>
          </a>
          {location.website && (
            <a
              href={location.website}
              target="_blank"
              rel="noreferrer"
              className={LINK}
            >
              Check opening times
              <span className="sr-only">
                {" "}
                for {location.name} (opens in a new tab)
              </span>
            </a>
          )}
        </div>
        {tipsLoading && (
          <div className="mt-3 space-y-1 border-l-4 border-secondary pl-3">
            {forecast && <Skeleton className="h-12 sm:h-6" />}
            <Skeleton className="h-12 sm:h-6" />
          </div>
        )}
        {(weatherAdvice || crowdAdvice) && (
          <ul className="mt-3 space-y-1 border-l-4 border-secondary pl-3">
            {weatherAdvice && <li>{weatherAdvice}</li>}
            {crowdAdvice && <li>{crowdAdvice}</li>}
          </ul>
        )}
      </div>
    </li>
  );
};
