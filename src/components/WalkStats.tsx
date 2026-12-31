import type { FC } from "react";
import {
  Clock,
  CloudSun,
  Footprints,
  MapPin,
  Mountain,
  Sunset,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Tour } from "../types";
import { daylight } from "../utils/daylight";
import { formatDuration } from "../utils/format";
import { walkProfile } from "../utils/profile";
import { toMinutes, toTime } from "../utils/time";

const Stat: FC<{
  icon: LucideIcon;
  value: string;
  label: string;
  className?: string;
}> = ({ icon: Icon, value, label, className }) => (
  <div
    className={`flex max-w-60 flex-col-reverse justify-end ${className ?? ""}`}
  >
    <dt className="flex gap-1.5 leading-snug text-muted-foreground">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {label}
    </dt>
    <dd className="text-xl leading-tight font-extrabold lg:text-2xl">
      {value}
    </dd>
  </div>
);

/** The walk in numbers. Phones already have the first ones in a line under the title. */
export const WalkStats: FC<{ tour: Tour }> = ({ tour }) => {
  const { climb } = walkProfile(tour);
  const [sky, ...details] = tour.weather.summary.split(", ");
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:flex lg:flex-wrap lg:gap-x-12">
      <Stat
        className="max-lg:hidden"
        icon={Footprints}
        value={`${tour.totalDistanceKm} km`}
        label="Distance"
      />
      <Stat
        className="max-lg:hidden"
        icon={Clock}
        value={formatDuration(toMinutes(tour.end) - toMinutes(tour.start))}
        label={`${tour.start} to about ${tour.end}`}
      />
      <Stat
        className="max-lg:hidden"
        icon={Mountain}
        value={climb ? `About ${climb} m` : "Almost none"}
        label="Climbing"
      />
      <Stat
        className="max-lg:hidden"
        icon={MapPin}
        value={String(tour.itinerary.length)}
        label={tour.itinerary.length === 1 ? "Stop" : "Stops"}
      />
      {tour.theme === "sunset" && (
        <Stat
          icon={Sunset}
          value={toTime(daylight(tour.date).sunset)}
          label="Sunset"
        />
      )}
      <Stat
        icon={CloudSun}
        value={sky}
        label={details.length ? `Weather: ${details.join(", ")}` : "Weather"}
      />
      <Stat icon={Users} value={tour.crowds} label="Crowds, our estimate" />
    </dl>
  );
};
