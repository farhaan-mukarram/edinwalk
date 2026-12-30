import React from "react";
import type { Options, Theme } from "../types";
import { THEMES } from "../data/mockData";
import { nextYear, notPast, today } from "../utils/time";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

interface WalkOptionsProps {
  options: Options;
  onChange: (options: Options) => void;
  /** Undefined while the forecast is loading */
  theme?: Theme;
  onThemeChange: (theme: Theme) => void;
}

// Without appearance-none, iPhones give date and time fields a width of their own, and they overflow
const PICKER =
  "h-11 w-full min-w-0 appearance-none rounded-lg border border-input bg-card px-3 [&::-webkit-date-and-time-value]:text-left";

const DateField: React.FC<{
  value: string;
  onChange: (date: string) => void;
}> = ({ value, onChange }) => {
  // A half-typed date can look like a past one, so keep what's typed until the visitor leaves the field
  const [typed, setTyped] = React.useState<string | null>(null);
  return (
    <input
      id="date"
      type="date"
      required
      min={today()}
      max={nextYear()}
      value={typed ?? value}
      onBlur={() => setTyped(null)}
      onChange={(e) => {
        const date = e.target.value;
        setTyped(date);
        if (date >= today() && date <= nextYear()) onChange(date); // typing ignores min and max
      }}
      className={PICKER}
    />
  );
};

export const WalkOptions: React.FC<WalkOptionsProps> = ({
  options,
  onChange,
  theme,
  onThemeChange,
}) => {
  // Trying today can push the start later, so remember what they wanted for the next date they try
  const [wantedStart, setWantedStart] = React.useState(options.startTime);
  return (
    <section
      aria-labelledby="options"
      className="flex flex-col gap-4 rounded-2xl border p-4 sm:p-6 lg:flex-row lg:flex-wrap lg:gap-x-7 lg:px-6 lg:py-5"
    >
      <h2 id="options" className="text-2xl font-extrabold lg:sr-only">
        Make it yours
      </h2>
      <div className="flex flex-col gap-2">
        <span id="theme-label" className="leading-none font-medium">
          Theme
        </span>
        <ToggleGroup
          aria-labelledby="theme-label"
          variant="outline"
          className="flex-wrap max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:items-stretch"
          value={theme ? [theme] : []}
          onValueChange={([next]) => {
            if (next) onThemeChange(next as Theme);
          }}
        >
          {THEMES.map(({ id, label }) => (
            <ToggleGroupItem
              key={id}
              value={id}
              className="max-sm:h-auto max-sm:min-h-12 max-sm:px-2 max-sm:py-1.5 max-sm:leading-tight max-sm:text-balance max-sm:whitespace-normal"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-3 gap-y-4 sm:grid-cols-3 lg:min-w-md">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="date" className="text-base leading-none">
            Date
          </Label>
          <DateField
            value={options.date}
            onChange={(date) =>
              onChange({
                ...options,
                date,
                startTime: notPast(date, wantedStart),
              })
            }
          />
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor="time" className="text-base leading-none">
            {theme === "sunset" ? "Earliest start" : "Start time"}
          </Label>
          <input
            id="time"
            type="time"
            required
            step={900}
            value={options.startTime}
            onChange={(e) => {
              if (!e.target.value) return;
              setWantedStart(e.target.value);
              onChange({ ...options, startTime: e.target.value });
            }}
            className={PICKER}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-2 max-sm:col-span-full">
          <Label htmlFor="duration" className="text-base leading-none">
            Time you have
          </Label>
          <NativeSelect
            id="duration"
            className="w-full"
            value={options.durationHours}
            onChange={(e) =>
              onChange({ ...options, durationHours: Number(e.target.value) })
            }
          >
            {[1, 2, 3, 4, 6].map((h) => (
              <NativeSelectOption key={h} value={h}>
                {h} {h === 1 ? "hour" : "hours"}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>
    </section>
  );
};
