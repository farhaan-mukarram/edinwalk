export type Theme = 'nature' | 'dark-history' | 'old-and-new-town' | 'sunset';

export interface ThemeDetail {
  id: Theme;
  label: string;
  description: string;
}

/** Dates are MM-DD and may wrap over New Year. Days are 0 (Sunday) to 6. */
export interface OpeningHours {
  open: string;
  close: string;
  /** Set when they stop letting people in well before closing */
  lastEntry?: string;
  days?: number[];
  from?: string;
  to?: string;
}

export interface Location {
  id: string;
  name: string;
  lat: number;
  lng: number;
  description: string;
  themes: Theme[];
  indoor?: boolean;
  /** Typical visit at a moderate pace: our estimate */
  visitMin: number;
  /** English Wikipedia page views, December 2025 to November 2026 */
  views: number;
  /** The first entry that matches the date applies. Left out for open-air places. */
  hours?: OpeningHours[];
  /** The hours above already cover Christmas and New Year */
  festiveHoursKnown?: boolean;
  /** Yearly closures as [first, last] MM-DD */
  closed?: [string, string][];
  /** Out in Holyrood Park: a walk can't begin here, and it needs daylight, including to get back */
  holyroodPark?: boolean;
  /** Not a sensible stop after dark, even if it stays open */
  daylightOnly?: boolean;
  /** A tour of fixed length, whatever the visitor's pace */
  guided?: boolean;
  /** Looks west over the city, and is safe to leave at dusk */
  sunsetView?: boolean;
  website?: string;
}

export interface TourPreferences {
  startPoint?: string;
  theme: Theme;
  durationHours: number;
  pace: 'relaxed' | 'moderate' | 'brisk';
  date: string;
  /** Edinburgh local time, HH:MM. A sunset walk may start later than this. */
  startTime: string;
  /** Id of a place the visitor asked for, whatever the theme */
  mustInclude?: string;
  /** Exact stops from a shared link */
  stops?: string[];
}

export interface Weather {
  available: boolean;
  summary: string;
  wet?: boolean;
}

export interface ItineraryItem {
  location: Location;
  /** HH:MM */
  arrival: string;
  visitMin: number;
  /** From the previous stop, or from the chosen starting point */
  walkMin: number;
  /** Time spent waiting for it to open, or for daylight */
  waitMin: number;
  weatherAdvice?: string;
  crowdAdvice?: string;
}

/** The stop the visitor picked, and where, so the other side can show it. A new object each time, so picking it again works. */
export interface Selection {
  id: string;
  from: "map" | "list";
}

export interface Tour {
  itinerary: ItineraryItem[];
  /** Set when the walk sets off from somewhere that isn't its first stop */
  origin?: Location;
  /** Set when the last stop is in Holyrood Park. Included in the end time and distance. */
  walkBack?: { id: string; to: string; min: number };
  /** True if a shared link's stops no longer fit, so these are different ones */
  replanned: boolean;
  /** The place the visitor asked for, if it couldn't be included */
  leftOut?: Location;
  start: string;
  end: string;
  totalDistanceKm: number;
  theme: Theme;
  date: string;
  weather: Weather;
  crowds: string;
  tipsAvailable: boolean;
}
