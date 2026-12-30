import React from 'react';
import type { Theme, TourPreferences } from '../types';
import { EDINBURGH_LOCATIONS, THEMES } from '../data/mockData';
import { notPast, today } from '../utils/pickTheme';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

export type Options = Omit<TourPreferences, 'theme'>;

interface WalkOptionsProps {
  options: Options;
  onChange: (options: Options) => void;
  /** Undefined while the forecast is loading */
  theme?: Theme;
  onThemeChange: (theme: Theme) => void;
}

const nextYear = () => today().replace(/^\d+/, (year) => String(Number(year) + 1));

const DateField: React.FC<{ value: string; onChange: (date: string) => void }> = ({ value, onChange }) => {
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
      className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
};

export const WalkOptions: React.FC<WalkOptionsProps> = ({ options, onChange, theme, onThemeChange }) => (
  <section aria-labelledby="options" className="space-y-5 border-t border-input pt-6">
    <h2 id="options" className="text-xl font-bold">Make it yours</h2>
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <span id="theme-label" className="block leading-none font-medium">Theme</span>
        <ToggleGroup
          aria-labelledby="theme-label"
          variant="outline"
          className="flex-wrap"
          value={theme ? [theme] : []}
          onValueChange={([next]) => {
            if (next) onThemeChange(next as Theme);
          }}
        >
          {THEMES.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>{label}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="space-y-2">
        <Label htmlFor="duration" className="text-base">Time you have</Label>
        <NativeSelect
          id="duration"
          className="w-full"
          value={options.durationHours}
          onChange={(e) => onChange({ ...options, durationHours: Number(e.target.value) })}
        >
          {[1, 2, 3, 4, 6].map((h) => (
            <NativeSelectOption key={h} value={h}>
              {h} {h === 1 ? 'hour' : 'hours'}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-2">
        <Label htmlFor="time" className="text-base">{theme === 'sunset' ? 'Earliest start' : 'Start time'}</Label>
        <input
          id="time"
          type="time"
          required
          step={900}
          value={options.startTime}
          onChange={(e) => {
            if (e.target.value) onChange({ ...options, startTime: e.target.value });
          }}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="date" className="text-base">Date</Label>
        <DateField value={options.date} onChange={(date) => onChange({ ...options, date, startTime: notPast(date, options.startTime) })} />
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="start" className="text-base">Start from</Label>
        <NativeSelect
          id="start"
          className="w-full"
          value={options.startPoint ?? ''}
          onChange={(e) => onChange({ ...options, startPoint: e.target.value || undefined })}
        >
          <NativeSelectOption value="">Best place for this walk</NativeSelectOption>
          {EDINBURGH_LOCATIONS.map((location) => (
            <NativeSelectOption key={location.id} value={location.id}>
              {location.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="include" className="text-base">Must include</Label>
        <NativeSelect
          id="include"
          className="w-full"
          value={options.mustInclude ?? ''}
          onChange={(e) => onChange({ ...options, mustInclude: e.target.value || undefined })}
        >
          <NativeSelectOption value="">No particular place</NativeSelectOption>
          {EDINBURGH_LOCATIONS.map((location) => (
            <NativeSelectOption key={location.id} value={location.id}>
              {location.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="space-y-2 sm:col-span-2">
        <span id="pace-label" className="block leading-none font-medium">Pace</span>
        <ToggleGroup
          aria-labelledby="pace-label"
          variant="outline"
          value={[options.pace]}
          onValueChange={([pace]) => {
            if (pace) onChange({ ...options, pace: pace as Options['pace'] });
          }}
        >
          <ToggleGroupItem value="relaxed">Relaxed</ToggleGroupItem>
          <ToggleGroupItem value="moderate">Moderate</ToggleGroupItem>
          <ToggleGroupItem value="brisk">Brisk</ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  </section>
);
