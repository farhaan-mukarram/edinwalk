import { useState, type FC, type Ref } from "react";
import {
  Clock,
  CloudSun,
  Flag,
  Footprints,
  Sunset,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Selection, Tour } from "../types";
import { daylight } from "../utils/daylight";
import { shareQuery } from "../utils/share";
import { toTime } from "../utils/time";
import type { Walk } from "../utils/useWalk";
import { ItineraryView } from "./ItineraryView";
import { LazyMap } from "./LazyMap";
import { LeftOut, PlanFailed } from "./Notices";
import { ShareButton } from "./ShareButton";
import { WalkIntro } from "./WalkIntro";
import { WalkProfile } from "./WalkProfile";
import { FullWalkSkeleton } from "./WalkSkeleton";
import { Button } from "@/components/ui/button";

const Term: FC<{ icon: LucideIcon; children: string }> = ({
  icon: Icon,
  children,
}) => (
  <dt className="flex gap-2 text-muted-foreground">
    <Icon aria-hidden="true" className="mt-1 size-4 shrink-0" />
    {children}
  </dt>
);

const Facts: FC<{ tour: Tour }> = ({ tour }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">
    <Term icon={Footprints}>Walk</Term>
    <dd>
      {tour.itinerary.length} {tour.itinerary.length === 1 ? "stop" : "stops"}{" "}
      and {tour.totalDistanceKm} km on foot
    </dd>
    <Term icon={Clock}>Time</Term>
    <dd>
      {tour.start} to about {tour.end}
      {tour.walkBack && ", including the walk back"}
    </dd>
    {tour.theme === "sunset" && (
      <>
        <Term icon={Sunset}>Sunset</Term>
        <dd>{toTime(daylight(tour.date).sunset)}</dd>
      </>
    )}
    <Term icon={Flag}>Start</Term>
    <dd>{(tour.origin ?? tour.itinerary[0].location).name}</dd>
    <Term icon={CloudSun}>Weather</Term>
    <dd>{tour.weather.summary}</dd>
    <Term icon={Users}>Crowds</Term>
    <dd>{tour.crowds} (our estimate)</dd>
  </dl>
);

interface WalkScreenProps {
  walk: Walk;
  ourPick: boolean;
  title: Ref<HTMLHeadingElement>;
  /** Goes back to the form */
  onChange: () => void;
  onRetry: () => void;
}

/** The full walk: every stop with its tips, beside a map */
export const WalkScreen: FC<WalkScreenProps> = ({
  walk: { plan, tour, tipsLoading, checking, failed },
  ourPick,
  title,
  onChange,
  onRetry,
}) => {
  const [selected, setSelected] = useState<Selection | null>(null);
  // While a new walk is planned, the last one isn't shown here
  const ready = !checking && !!tour?.itinerary.length;
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(26rem,5fr)_7fr]">
      <div className="h-[45svh] lg:sticky lg:top-16 lg:order-last lg:h-[calc(100svh-4rem)]">
        <LazyMap
          stops={ready ? tour.itinerary : []}
          origin={ready ? tour.origin : undefined}
          selected={selected}
          onSelect={(id) => setSelected({ id, from: "map" })}
        />
      </div>

      <div className="px-5 py-8 sm:px-10 lg:py-12">
        {plan && ready ? (
          <div className="max-w-xl space-y-6">
            <WalkIntro
              plan={plan}
              tour={tour}
              checking={checking}
              ourPick={ourPick}
              title={title}
            />
            <LeftOut tour={tour} />
            <WalkProfile tour={tour} />
            <ShareButton
              title={`${plan.theme.label} walk in Edinburgh`}
              query={shareQuery(plan.preferences, plan.tour)}
            >
              <Button variant="outline" className="h-12" onClick={onChange}>
                Change this walk
              </Button>
            </ShareButton>
            <Facts tour={tour} />
            <ItineraryView
              tour={tour}
              tipsLoading={tipsLoading}
              selected={selected}
              onSelect={(id) => setSelected({ id, from: "list" })}
            />
          </div>
        ) : failed ? (
          <PlanFailed onRetry={onRetry} />
        ) : (
          <FullWalkSkeleton />
        )}
      </div>
    </main>
  );
};
