import type { FC } from "react";
import type { Selection, Tour } from "../types";
import { formatDuration } from "../utils/format";
import { ItineraryStop } from "./ItineraryStop";

interface ItineraryViewProps {
  tour: Tour;
  tipsLoading: boolean;
  selected: Selection | null;
  onSelect: (id: string) => void;
}

export const ItineraryView: FC<ItineraryViewProps> = ({
  tour,
  tipsLoading,
  selected,
  onSelect,
}) => (
  <div>
    <p role="status" className="min-h-6 text-muted-foreground">
      {tipsLoading
        ? "Adding tips for each stop…"
        : tour.tipsAvailable
          ? "Tips are written by AI from the forecast and crowd estimate."
          : "AI tips aren't available for this walk. Your route is not affected."}
    </p>

    <ol className="mt-6">
      {tour.itinerary.map((stop, i) => (
        <ItineraryStop
          key={stop.location.id}
          stop={stop}
          number={i + 1}
          last={i === tour.itinerary.length - 1}
          tipsLoading={tipsLoading}
          forecast={tour.weather.available}
          selected={selected}
          onSelect={onSelect}
        />
      ))}
    </ol>
    {tour.walkBack && (
      <p className="mt-6">
        Allow about {formatDuration(tour.walkBack.min)} to walk back to{" "}
        {tour.walkBack.to}.
      </p>
    )}
  </div>
);
