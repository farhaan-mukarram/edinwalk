import React from "react";
import type { Tour } from "../types";
import { cn } from "@/lib/utils";
import { Photo } from "./Photo";

/** One big photo and up to four small ones. Phones show two small ones at most. */
export const PhotoGrid: React.FC<{ tour: Tour; className?: string }> = ({
  tour,
  className,
}) => {
  const places = tour.itinerary.map((i) => i.location);
  // The viewpoint is what a sunset walk is for. Otherwise, lead with the best-known place.
  const lead =
    tour.theme === "sunset"
      ? places[places.length - 1]
      : places.reduce((a, b) => (b.views > a.views ? b : a));
  const others = places.filter((p) => p !== lead).slice(0, 4);
  const photo = "aspect-auto h-full min-h-0 rounded-none";
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-1 overflow-hidden lg:h-[23.75rem] lg:grid-cols-[2fr_1fr_1fr] lg:grid-rows-2 lg:gap-2 lg:rounded-2xl",
        className,
      )}
    >
      <div
        className={cn(
          "col-span-2 h-50 sm:h-80 lg:row-span-2 lg:h-auto lg:min-h-0",
          others.length ? "lg:col-span-1" : "lg:col-span-3",
        )}
      >
        <Photo id={lead.id} className={photo} />
      </div>
      {others.map(({ id }, i) => (
        <div
          key={id}
          className={cn(
            "h-24 sm:h-40 lg:h-auto lg:min-h-0",
            // On a phone, one alone would leave a gap beside it
            (i > 1 || others.length === 1) && "max-lg:hidden",
            // With fewer than four, stretch them to fill the space
            (others.length < 3 || (others.length === 3 && i === 2)) &&
              "lg:col-span-2",
            others.length === 1 && "lg:row-span-2",
          )}
        >
          <Photo id={id} className={photo} />
        </div>
      ))}
    </div>
  );
};
