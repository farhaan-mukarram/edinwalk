import type { FC, Ref } from "react";
import type { Options, Theme, Tour } from "../types";
import type { Walk } from "../utils/useWalk";
import { WALKING_KMH } from "../utils/walking";
import { LazyMap } from "./LazyMap";
import { LeftOut, NothingFits, Notice, PlanFailed } from "./Notices";
import { PhotoGrid } from "./PhotoGrid";
import { StopList } from "./StopList";
import { WalkIntro } from "./WalkIntro";
import { WalkOptions } from "./WalkOptions";
import { WalkProfile } from "./WalkProfile";
import { PickSkeleton, StopsSkeleton } from "./WalkSkeleton";
import { WalkStats } from "./WalkStats";
import { Button } from "@/components/ui/button";

const summary = ({ itinerary, totalDistanceKm, start, end }: Tour) =>
  `${itinerary.length} ${itinerary.length === 1 ? "stop" : "stops"}, ${totalDistanceKm} km, ${start} to about ${end}`;

interface PickScreenProps {
  walk: Walk;
  options: Options;
  /** Null means our pick */
  chosen: Theme | null;
  /** The visitor followed a link that doesn't work */
  badLink: boolean;
  title: Ref<HTMLHeadingElement>;
  onOptionsChange: (options: Options) => void;
  onThemeChange: (theme: Theme) => void;
  /** Opens the full walk */
  onStart: () => void;
  onRetry: () => void;
}

/** The main page: a finished walk, and the choices to change it */
export const PickScreen: FC<PickScreenProps> = ({
  walk: { plan, tour, checking, failed },
  options,
  chosen,
  badLink,
  title,
  onOptionsChange,
  onThemeChange,
  onStart,
  onRetry,
}) => {
  const empty = tour?.itinerary.length === 0;
  return (
    <main className="mx-auto flex w-full max-w-[77.5rem] flex-1 flex-col gap-6 px-5 pb-8 sm:px-10 lg:pt-7">
      <div className="flex flex-col gap-5">
        {failed ? (
          <div className="pt-6">
            <PlanFailed onRetry={onRetry} />
          </div>
        ) : plan && tour ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <div className="space-y-3 lg:flex-1">
                <WalkIntro
                  plan={plan}
                  tour={tour}
                  checking={checking}
                  ourPick={chosen === null}
                  title={title}
                  summary={empty ? undefined : summary(tour)}
                >
                  {badLink && (
                    <Notice role="status">
                      This link doesn't work, so here's our pick instead. If
                      someone sent it to you, ask them to share it again.
                    </Notice>
                  )}
                </WalkIntro>
              </div>
              {empty ? (
                <p role="alert" className="w-full text-lg font-semibold">
                  <NothingFits />
                </p>
              ) : (
                // Until the new walk is ready, this is still the old one
                <Button
                  size="lg"
                  className="max-lg:w-full"
                  disabled={checking}
                  onClick={onStart}
                >
                  See the full walk
                </Button>
              )}
            </div>
            {!empty && (
              <PhotoGrid
                tour={tour}
                className="max-lg:order-first max-lg:-mx-5 sm:max-lg:-mx-10"
              />
            )}
          </>
        ) : (
          <PickSkeleton />
        )}
      </div>

      <WalkOptions
        options={options}
        onChange={onOptionsChange}
        theme={chosen ?? plan?.theme.id}
        onThemeChange={onThemeChange}
      />

      {!tour && !failed && <StopsSkeleton />}
      {tour && !failed && (
        <>
          {!empty && <LeftOut tour={tour} />}
          {!empty && <WalkStats tour={tour} />}
          <div className="grid gap-8 border-t pt-7 lg:grid-cols-2 lg:gap-12">
            <StopList
              tour={tour}
              options={options}
              onChange={onOptionsChange}
            />
            <div className="overflow-hidden rounded-2xl border lg:sticky lg:top-20 lg:self-start">
              <div className="h-[45svh] min-h-80 sm:h-88">
                <LazyMap
                  stops={tour.itinerary}
                  origin={tour.origin}
                  selected={null}
                />
              </div>
              {!empty && (
                <div className="space-y-2 pt-4 pb-5 [&_figcaption]:px-5">
                  <h2 className="px-5 text-2xl font-extrabold">Hills</h2>
                  <WalkProfile tour={tour} />
                  <p className="px-5 text-sm text-muted-foreground">
                    Times assume an easy {WALKING_KMH} km an hour on the flat.
                    Want to take it slower? Choose less time for a shorter walk.
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
};
