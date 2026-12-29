export type Theme = 'nature' | 'dark-history' | 'old-and-new-town';

export interface ThemeDetail {
  id: Theme;
  label: string;
  description: string;
  /** Location id the walk starts from unless the visitor picks another */
  start: string;
}

export interface Location {
  id: string;
  name: string;
  lat: number;
  lng: number;
  description: string;
  themes: Theme[];
  indoor?: boolean;
  /** Set for places with opening hours, so visitors can check them */
  website?: string;
}

export interface TourPreferences {
  startPoint?: string;
  theme: Theme;
  durationHours: number;
  pace: 'relaxed' | 'moderate' | 'brisk';
  date: string;
}

export interface Weather {
  available: boolean;
  summary: string;
  wet?: boolean;
  /** Edinburgh local time, HH:MM */
  sunset?: string;
}

export interface ItineraryItem {
  location: Location;
  estimatedTimeMin: number;
  weatherAdvice?: string;
  crowdAdvice?: string;
}

export interface Tour {
  itinerary: ItineraryItem[];
  totalDistanceKm: number;
  totalDurationMin: number;
  theme: Theme;
  date: string;
  weather: Weather;
  crowds: string;
  tipsAvailable: boolean;
}
