import type { FC, ReactNode } from "react";
import type { Tour } from "../types";
import { Button } from "@/components/ui/button";

/** `role="status"` has screen readers say it when it appears */
export const Notice: FC<{ role?: "status"; children: ReactNode }> = ({
  role,
  children,
}) => (
  <p role={role} className="border-l-4 border-foreground pl-3">
    {children}
  </p>
);

export const LeftOut: FC<{ tour: Tour }> = ({ tour }) =>
  tour.leftOut && (
    <Notice>
      {tour.leftOutUnknown
        ? `We couldn't find opening times for ${tour.leftOut.name}, so it isn't on this walk.`
        : `We couldn't fit in ${tour.leftOut.name}: it's closed or there isn't enough time. Try a longer walk, or another start time or date.`}
    </Notice>
  );

export const NothingFits = () => (
  <>
    Nothing on this walk fits that time. Allow longer, start earlier or
    somewhere else, or pick another theme.
  </>
);

export const PlanFailed: FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div role="alert" className="space-y-4 text-lg">
    <p className="font-semibold">
      We couldn't plan this walk. Check your connection and try again.
    </p>
    <Button size="lg" onClick={onRetry}>
      Try again
    </Button>
  </div>
);
