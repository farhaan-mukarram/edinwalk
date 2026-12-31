import React from "react";
import type { Selection, Tour } from "../types";
import { formatDuration, formatGettingThere } from "../utils/format";
import { cn } from "@/lib/utils";
import { Photo } from "./Photo";
import { Skeleton } from "@/components/ui/skeleton";

const LINK = "min-h-11 py-2.5 underline underline-offset-4"; // tall enough to tap

interface ItineraryViewProps {
  tour: Tour;
  tipsLoading: boolean;
  selected: Selection | null;
  onSelect: (id: string) => void;
}

export const ItineraryView: React.FC<ItineraryViewProps> = ({
  tour,
  tipsLoading,
  selected,
  onSelect,
}) => {
  const headings = React.useRef<Record<string, HTMLHeadingElement | null>>({});
  React.useEffect(() => {
    if (selected?.from !== "map") return;
    const heading = headings.current[selected.id];
    heading?.scrollIntoView();
    heading?.focus({ preventScroll: true });
  }, [selected]);

  return (
    <div>
      <p role="status" className="min-h-6 text-muted-foreground">
        {tipsLoading
          ? "Adding tips for each stop…"
          : tour.tipsAvailable
            ? "Tips are written by AI from the forecast and crowd estimate."
            : "AI tips aren't available for this walk. Your route is not affected."}
      </p>

      <ol className="mt-6">
        {tour.itinerary.map(
          (
            {
              location,
              arrival,
              visitMin,
              walkMin,
              waitMin,
              weatherAdvice,
              crowdAdvice,
            },
            index,
          ) => (
            <li
              key={location.id}
              className="relative flex gap-4 pb-8 last:pb-0 sm:gap-5"
            >
              {index < tour.itinerary.length - 1 && (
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
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h3
                  ref={(el) => {
                    headings.current[location.id] = el;
                  }}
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
                    {tour.weather.available && (
                      <Skeleton className="h-12 sm:h-6" />
                    )}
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
          ),
        )}
      </ol>
      {tour.walkBack && (
        <p className="mt-6">
          Allow about {formatDuration(tour.walkBack.min)} to walk back to{" "}
          {tour.walkBack.to}.
        </p>
      )}
    </div>
  );
};
