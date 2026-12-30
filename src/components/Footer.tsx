import React from "react";
import { Credits } from "./Credits";

/** Ends the page on the same hills as the walk charts. The links come from the header's list. */
export const Footer: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <footer className="mt-8">
    {/* Castle Rock, Calton Hill, then Salisbury Crags and Arthur's Seat: a drawing, not to scale */}
    <svg
      viewBox="0 0 1440 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block h-14 w-full sm:h-24"
    >
      <path
        d="M-10 88H150L215 46H300L345 80H560L615 58H700L745 84H930L1010 42H1090L1120 54L1190 10H1235L1330 72H1450V110H-10Z"
        className="fill-secondary stroke-foreground"
        strokeWidth={4}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
    <div className="bg-secondary text-secondary-foreground [--ring:#fff]">
      <div className="mx-auto flex max-w-[77.5rem] flex-wrap items-end justify-between gap-x-10 gap-y-4 px-5 pt-4 pb-8 sm:px-10">
        <div>
          <p className="text-2xl font-extrabold">EdinWalk</p>
          <p className="mt-1 text-lg">
            One good walk in Edinburgh, picked for the weather and daylight.
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6">
          {children}
          <Credits />
        </div>
      </div>
    </div>
  </footer>
);
