import React from "react";
import type { Options, Tour } from "../types";
import { EDINBURGH_LOCATIONS } from "../data/mockData";
import { formatDuration, formatGettingThere } from "../utils/format";
import { Photo } from "./Photo";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

interface PlaceSelectProps {
  id: string;
  label: string;
  /** Shown like a button until a place is chosen */
  prompt: string;
  /** Goes back to having no place chosen */
  none: string;
  value?: string;
  onChange: (id?: string) => void;
}

const PlaceSelect: React.FC<PlaceSelectProps> = ({
  id,
  label,
  prompt,
  none,
  value,
  onChange,
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <Label htmlFor={id} className={value ? "text-base" : "sr-only"}>
      {label}
    </Label>
    <NativeSelect
      id={id}
      className="max-w-full font-semibold"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <NativeSelectOption value="">{value ? none : prompt}</NativeSelectOption>
      {EDINBURGH_LOCATIONS.map((location) => (
        <NativeSelectOption key={location.id} value={location.id}>
          {location.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  </div>
);

const Stop: React.FC<{ stop: Tour["itinerary"][number]; number: number }> = ({
  stop,
  number,
}) => {
  const { location, arrival, visitMin } = stop;
  const gettingThere = formatGettingThere(stop);
  return (
    <>
      {gettingThere && (
        <p className="ml-3.5 border-l-3 border-dotted border-input py-2 pl-4 text-muted-foreground">
          {gettingThere}
        </p>
      )}
      <div className="flex items-center gap-3.5 py-1">
        <span
          aria-hidden="true"
          className="map-pin size-[30px] shrink-0 text-sm"
        >
          {number}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-bold">{location.name}</h3>
          <p>
            {arrival}, stay about {formatDuration(visitMin)}
            {location.indoor && ", indoors"}
          </p>
          <p className="leading-snug text-muted-foreground max-sm:hidden">
            {location.description}
          </p>
        </div>
        <Photo id={location.id} decorative className="w-23 shrink-0 sm:w-30" />
      </div>
    </>
  );
};

interface StopListProps {
  tour: Tour;
  options: Options;
  onChange: (options: Options) => void;
}

/** The stops, with the choices that only make sense once you can see them. Those stay when no stops fit, as they may be why. */
export const StopList: React.FC<StopListProps> = ({
  tour,
  options,
  onChange,
}) => {
  const [first, ...rest] = tour.itinerary;
  return (
    <section aria-labelledby="stops" className="space-y-4">
      <h2 id="stops" className="text-2xl font-extrabold">
        Stops
      </h2>
      {!first && (
        <p className="font-semibold">
          <NothingFits />
        </p>
      )}
      {tour.origin && first && (
        <p>
          Set off from <strong>{tour.origin.name}</strong> at {tour.start}.
        </p>
      )}
      <ol>
        {/* A fixed key, so the menu inside keeps the keyboard focus when the walk changes */}
        <li key="first">
          {first && <Stop stop={first} number={1} />}
          <div className="py-2 sm:pl-11">
            <PlaceSelect
              id="start"
              label="Start from"
              prompt="Start somewhere else"
              none="Best place for this walk"
              value={options.startPoint}
              onChange={(startPoint) => onChange({ ...options, startPoint })}
            />
          </div>
        </li>
        {rest.map((stop, i) => (
          <li key={stop.location.id}>
            <Stop stop={stop} number={i + 2} />
          </li>
        ))}
      </ol>
      {tour.walkBack && (
        <p>
          Allow about {formatDuration(tour.walkBack.min)} to walk back to{" "}
          {tour.walkBack.to}.
        </p>
      )}
      <div className="space-y-3 sm:pl-11">
        <PlaceSelect
          id="include"
          label="Must include"
          prompt="Add a place"
          none="No particular place"
          value={options.mustInclude}
          onChange={(mustInclude) => onChange({ ...options, mustInclude })}
        />
        <div role="status">{first && <LeftOut tour={tour} />}</div>
      </div>
    </section>
  );
};

export const NothingFits = () => (
  <>
    Nothing on this walk fits that time. Allow longer, start earlier or
    somewhere else, or pick another theme.
  </>
);

export const LeftOut: React.FC<{ tour: Tour }> = ({ tour }) =>
  tour.leftOut && (
    <p className="border-l-4 border-foreground pl-3">
      {tour.leftOutUnknown
        ? `We couldn't find opening times for ${tour.leftOut.name}, so it isn't on this walk.`
        : `We couldn't fit in ${tour.leftOut.name}: it's closed or there isn't enough time. Try a longer walk, or another start time or date.`}
    </p>
  );
