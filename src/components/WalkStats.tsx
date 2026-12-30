import React from "react";
import type { Tour } from "../types";
import { daylight } from "../utils/daylight";
import { formatDuration } from "../utils/format";
import { walkProfile } from "../utils/profile";
import { toMinutes, toTime } from "../utils/time";

const Stat: React.FC<{ value: string; label: string; className?: string }> = ({
  value,
  label,
  className,
}) => (
  <div
    className={`flex max-w-60 flex-col-reverse justify-end ${className ?? ""}`}
  >
    <dt className="leading-snug text-muted-foreground">{label}</dt>
    <dd className="text-xl leading-tight font-extrabold lg:text-2xl">
      {value}
    </dd>
  </div>
);

/** The walk in numbers. Phones already have the first ones in a line under the title. */
export const WalkStats: React.FC<{ tour: Tour }> = ({ tour }) => {
  const { climb } = walkProfile(tour);
  const [sky, ...details] = tour.weather.summary.split(", ");
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:flex lg:flex-wrap lg:gap-x-12">
      <Stat
        className="max-lg:hidden"
        value={`${tour.totalDistanceKm} km`}
        label="Distance"
      />
      <Stat
        className="max-lg:hidden"
        value={formatDuration(toMinutes(tour.end) - toMinutes(tour.start))}
        label={`${tour.start} to about ${tour.end}`}
      />
      <Stat
        className="max-lg:hidden"
        value={climb ? `About ${climb} m` : "Almost none"}
        label="Climbing"
      />
      <Stat
        className="max-lg:hidden"
        value={String(tour.itinerary.length)}
        label={tour.itinerary.length === 1 ? "Stop" : "Stops"}
      />
      {tour.theme === "sunset" && (
        <Stat value={toTime(daylight(tour.date).sunset)} label="Sunset" />
      )}
      <Stat
        value={sky}
        label={details.length ? `Weather: ${details.join(", ")}` : "Weather"}
      />
      <Stat value={tour.crowds} label="Crowds, our estimate" />
    </dl>
  );
};
