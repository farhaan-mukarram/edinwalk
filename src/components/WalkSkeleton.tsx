import { Skeleton } from "@/components/ui/skeleton";

// These copy the sizes of the real thing, so nothing jumps when it arrives. Change them together.

const Intro = ({ summary }: { summary?: boolean }) => (
  <div className="space-y-1">
    <p role="status" className="font-semibold text-muted-foreground">
      Planning your walk…
    </p>
    <Skeleton className="h-9.5 w-72 max-w-full sm:h-12.5" />
    <div className="pt-1">
      <Skeleton className="h-12.5 max-w-xl sm:h-6" />
    </div>
    {summary && (
      <div className="pt-1 lg:hidden">
        <Skeleton className="h-6 w-64" />
      </div>
    )}
  </div>
);

/** Stands in for the title, button and photos above the form */
export const PickSkeleton = () => (
  <>
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
      <div className="w-full lg:w-auto lg:flex-1">
        <Intro summary />
      </div>
      <Skeleton className="h-12 w-full rounded-lg lg:w-44" />
    </div>
    <Skeleton className="h-75 rounded-none max-lg:order-first max-lg:-mx-5 sm:h-121 sm:max-lg:-mx-10 lg:h-95 lg:rounded-2xl" />
  </>
);

/** Stands in for the numbers, stops and map below the form */
export const StopsSkeleton = () => (
  <>
    <Skeleton className="h-18 lg:h-13" />
    <div className="grid gap-8 border-t pt-7 lg:grid-cols-2 lg:gap-12">
      <div className="space-y-4">
        <Skeleton className="h-8 w-24" />
        {[1, 2, 3].map((stop) => (
          <Skeleton key={stop} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-[45svh] min-h-80 rounded-2xl sm:h-88" />
    </div>
  </>
);

/** Stands in for everything beside the map on a full walk */
export const FullWalkSkeleton = () => (
  <div className="max-w-xl space-y-6">
    <Intro />
    <Skeleton className="h-52" />
    <Skeleton className="h-12 rounded-lg" />
    <Skeleton className="h-40" />
    {[1, 2, 3].map((stop) => (
      <Skeleton key={stop} className="h-96" />
    ))}
  </div>
);
