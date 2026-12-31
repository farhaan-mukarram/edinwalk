import React from "react";
import type { TourMap } from "./TourMap";
import { Skeleton } from "@/components/ui/skeleton";

const MapFailed = () => (
  <p
    role="status"
    className="grid h-full place-items-center bg-muted p-5 text-center"
  >
    The map couldn't load. Refresh to try again.
  </p>
);

// Leaflet is one of the biggest parts of the page, so the walk doesn't wait for it, or fail with it
const Map = React.lazy<typeof TourMap>(() =>
  import("./TourMap").then(
    (module) => ({ default: module.TourMap }),
    (error) => {
      console.error("The map didn't load:", error);
      return { default: MapFailed };
    },
  ),
);

export const LazyMap: typeof TourMap = (props) => (
  <React.Suspense fallback={<Skeleton className="h-full rounded-none" />}>
    <Map {...props} />
  </React.Suspense>
);
