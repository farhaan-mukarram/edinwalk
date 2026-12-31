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
    <div className="grid h-23 grid-cols-2 gap-x-6 lg:flex lg:h-18.5 lg:gap-x-12">
      {[1, 2, 3, 4, 5, 6].map((stat) => (
        <div key={stat} className="space-y-2 nth-[n+3]:max-lg:hidden">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
    <div className="grid gap-8 border-t pt-7 lg:grid-cols-2 lg:gap-12">
      <div className="space-y-4">
        <Skeleton className="h-8 w-24" />
        {[1, 2, 3].map((stop) => (
          <div key={stop} className="flex h-24 items-center gap-3.5">
            <Skeleton className="size-[30px] shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 max-sm:hidden" />
            </div>
            <Skeleton className="aspect-3/2 w-23 shrink-0 sm:w-30" />
          </div>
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
    <div className="space-y-2">
      <Skeleton className="h-40" />
      <Skeleton className="h-5 w-4/5" />
    </div>
    <div className="flex gap-3">
      <Skeleton className="h-12 w-44 rounded-lg" />
      <Skeleton className="h-12 w-40 rounded-lg" />
    </div>
    <div className="space-y-2">
      {[1, 2, 3, 4, 5].map((fact) => (
        <div key={fact} className="flex h-5 gap-2">
          <Skeleton className="size-4 rounded-full" />
          <Skeleton className="mr-3 h-4 w-16" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
    <Skeleton className="h-6 w-4/5" />
    {[1, 2, 3].map((stop) => (
      <div key={stop} className="flex gap-4 sm:gap-5">
        <Skeleton className="size-[34px] shrink-0 rounded-full" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="aspect-3/2" />
          <Skeleton className="h-10" />
          <Skeleton className="h-6 w-1/2" />
          {/* The AI tips */}
          <Skeleton className="h-50 rounded-lg sm:h-38" />
        </div>
      </div>
    ))}
  </div>
);
