export type LayoutId = "calendar" | "family" | "hub";
export type Topic = "All" | "Markets" | "Tech" | "Local";
export type Category = "Family" | "Trading" | "Home" | "Errand";
export type WeatherFace = 0 | 1 | 2;

export interface CalEvent {
  id: string;
  date: string;
  time: string;
  title: string;
  category: Category;
  place: string;
  source: "sample" | "feed" | "local";
  calendarId?: string;
  calendarName?: string;
  color?: string;
}

export interface ConnectedCalendar {
  id: string;
  name: string;
  url: string;
  color: string;
}

export interface Headline {
  topic: Exclude<Topic, "All">;
  text: string;
  source?: string;
}

export interface Photo {
  src: string;
  alt: string;
  caption: string;
  when: string;
}

export interface Theme {
  bg: string;
  dark: boolean;
  ink: string;
  muted: string;
  surface: string;
  surfaceStrong: string;
  line: string;
  accent: string;
  accentInk: string;
  chip: string;
  circle: string;
  circleInk: string;
}

export interface LocationSetting {
  query: string;
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface HourlyPoint {
  label: string;
  temp: number;
  rain: number;
  hour: number;
}

export interface DailyPoint {
  day: string;
  hi: number;
  lo: number;
  cond: string;
  code: number;
}

export interface WeatherPayload {
  ok: boolean;
  source: "open-meteo" | "fallback";
  location: LocationSetting;
  current: {
    temp: number;
    humidity: number;
    windMph: number;
    windDir: string;
    code: number;
    cond: string;
    high: number;
    low: number;
  };
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  sunrise: string;
  sunset: string;
  fetchedAt: string;
}

export interface YoutubePreset {
  id: string;
  name: string;
  channelId: string;
  fallbackVideoId: string;
}
