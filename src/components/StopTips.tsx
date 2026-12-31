import type { FC, ReactNode } from "react";
import { CloudSun, Sparkles, Users, type LucideIcon } from "lucide-react";
import type { Tour } from "../types";
import { Skeleton } from "@/components/ui/skeleton";

const Tip: FC<{ icon: LucideIcon; label: string; children: ReactNode }> = ({
  icon: Icon,
  label,
  children,
}) => (
  <li className="flex gap-2.5">
    <Icon aria-hidden="true" className="mt-1 size-4 shrink-0" />
    <div className="min-w-0 flex-1">
      <strong>{label}:</strong> {children}
    </div>
  </li>
);

interface StopTipsProps {
  stop: Tour["itinerary"][number];
  loading: boolean;
  /** Whether to leave room for a weather tip */
  forecast: boolean;
}

/** Labelled on every stop, so nobody takes AI's words for the app's own facts */
export const StopTips: FC<StopTipsProps> = ({
  stop: { weatherAdvice, crowdAdvice },
  loading,
  forecast,
}) => {
  if (!loading && !weatherAdvice && !crowdAdvice) return null;
  return (
    <div className="mt-3 rounded-lg bg-muted/40 px-4 py-3">
      <p className="flex items-center gap-2.5 font-bold">
        <Sparkles aria-hidden="true" className="size-4" />
        AI tips
      </p>
      {loading ? (
        <div className="mt-1 space-y-1">
          {forecast && <Skeleton className="h-18 sm:h-12" />}
          <Skeleton className="h-18 sm:h-12" />
        </div>
      ) : (
        <ul className="mt-1 space-y-1">
          {weatherAdvice && (
            <Tip icon={CloudSun} label="Weather">
              {weatherAdvice}
            </Tip>
          )}
          {crowdAdvice && (
            <Tip icon={Users} label="Crowds">
              {crowdAdvice}
            </Tip>
          )}
        </ul>
      )}
    </div>
  );
};
