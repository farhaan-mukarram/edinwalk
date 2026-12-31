export type Theme = "nature" | "dark-history" | "old-and-new-town" | "sunset";

export interface ThemeDetail {
  id: Theme;
  label: string;
  description: string;
}

export interface Location {
  id: string;
  name: string;
  lat: number;
  lng: number;
  description: string;
  themes: Theme[];
  indoor?: boolean;
  /** Typical visit: our estimate */
  visitMin: number;
  /** English Wikipedia page views, December 2025 to November 2026 */
  views: number;
  /** Where OpenStreetMap keeps its opening hours. Left out for open-air places that never close. */
  osm?: string;
  /** Keeps its usual hours at Christmas and New Year, though OpenStreetMap doesn't say so */
  festiveAsUsual?: boolean;
  /** Out in Holyrood Park: a walk can't begin here, and it needs daylight, including to get back */
  holyroodPark?: boolean;
  /** Not a sensible stop after dark, even if it stays open */
  daylightOnly?: boolean;
  /** Looks west over the city, and is safe to leave at dusk */
  sunsetView?: boolean;
  website?: string;
}

export interface TourPreferences {
  startPoint?: string;
  theme: Theme;
  durationHours: number;
  date: string;
  /** Edinburgh local time, HH:MM. A sunset walk may start later than this. */
  startTime: string;
  /** Id of a place the visitor asked for, whatever the theme */
  mustInclude?: string;
  /** Exact stops from a shared link */
  stops?: string[];
}

/** What the visitor chooses, apart from the theme */
export type Options = Omit<TourPreferences, "theme">;

export interface Weather {
  available: boolean;
  summary: string;
  wet?: boolean;
  /** Not wet enough to plan around, but the forecast still shows rain, snow or storms */
  mayRain?: boolean;
  /** Thunderstorms are forecast, whatever the chance */
  storms?: boolean;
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
  /** True if that's because we don't know when it opens */
  leftOutUnknown: boolean;
  /** True if no opening hours could be looked up, so the walk only has places that never close */
  hoursUnknown: boolean;
  start: string;
  end: string;
  totalDistanceKm: number;
  theme: Theme;
  date: string;
  weather: Weather;
  crowds: string;
  tipsAvailable: boolean;
}
