import { compass, hourLabel, wmoLabel } from "./dates";
import { DEFAULT_LOCATION } from "./defaults";
import type { DailyPoint, HourlyPoint, LocationSetting, WeatherPayload } from "./types";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
}

function query(location: LocationSetting): string {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m",
    hourly: "temperature_2m,precipitation_probability",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    timezone: location.timezone || "auto",
    forecast_days: "6",
  });
  return params.toString();
}

async function fetchOpenMeteo(location: LocationSetting): Promise<OpenMeteoResponse> {
  const qs = query(location);
  const hosts = [
    "https://api.open-meteo.com/v1/forecast?",
    "https://historical-forecast-api.open-meteo.com/v1/forecast?",
  ];
  let lastError = "Weather service unavailable.";
  for (const host of hosts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(host + qs, {
        signal: controller.signal,
        headers: { Accept: "application/json", "User-Agent": "HomeBoard/1.0" },
        cache: "no-store",
      });
      const data = (await res.json()) as OpenMeteoResponse & { error?: boolean; reason?: string };
      if (!res.ok || data.error) {
        lastError = data.reason || "Weather service unavailable.";
        continue;
      }
      return data;
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastError);
}

function pickHourly(data: OpenMeteoResponse): HourlyPoint[] {
  const times = data.hourly?.time ?? [];
  const temps = data.hourly?.temperature_2m ?? [];
  const rain = data.hourly?.precipitation_probability ?? [];
  const now = Date.now();
  const points: HourlyPoint[] = [];
  for (let i = 0; i < times.length; i++) {
    const stamp = new Date(times[i]).getTime();
    if (stamp + 30 * 60 * 1000 < now) continue;
    const hour = new Date(times[i]).getHours();
    points.push({
      label: hourLabel(hour),
      temp: Math.round(temps[i] ?? 0),
      rain: Math.round(rain[i] ?? 0),
      hour,
    });
    if (points.length >= 8) break;
  }
  return points;
}

function pickDaily(data: OpenMeteoResponse): DailyPoint[] {
  const times = data.daily?.time ?? [];
  const out: DailyPoint[] = [];
  for (let i = 1; i < times.length && out.length < 5; i++) {
    const date = new Date(times[i] + "T12:00:00");
    const code = data.daily?.weather_code?.[i] ?? 0;
    out.push({
      day: WEEKDAYS[date.getDay()],
      hi: Math.round(data.daily?.temperature_2m_max?.[i] ?? 0),
      lo: Math.round(data.daily?.temperature_2m_min?.[i] ?? 0),
      cond: wmoLabel(code),
      code,
    });
  }
  return out;
}

export function fallbackWeather(location: LocationSetting = DEFAULT_LOCATION): WeatherPayload {
  return {
    ok: false,
    source: "fallback",
    location,
    current: {
      temp: 54,
      humidity: 48,
      windMph: 8,
      windDir: "S",
      code: 2,
      cond: "Partly cloudy",
      high: 61,
      low: 42,
    },
    hourly: [
      { label: "7a", temp: 44, rain: 4, hour: 7 },
      { label: "9a", temp: 48, rain: 6, hour: 9 },
      { label: "11a", temp: 53, rain: 8, hour: 11 },
      { label: "1p", temp: 58, rain: 10, hour: 13 },
      { label: "3p", temp: 61, rain: 12, hour: 15 },
      { label: "5p", temp: 57, rain: 10, hour: 17 },
      { label: "7p", temp: 51, rain: 8, hour: 19 },
      { label: "9p", temp: 47, rain: 6, hour: 21 },
    ],
    daily: [
      { day: "Mon", hi: 58, lo: 41, cond: "Sunny", code: 0 },
      { day: "Tue", hi: 63, lo: 45, cond: "Partly cloudy", code: 2 },
      { day: "Wed", hi: 55, lo: 38, cond: "Showers", code: 80 },
      { day: "Thu", hi: 49, lo: 36, cond: "Cloudy", code: 3 },
      { day: "Fri", hi: 52, lo: 34, cond: "Clear", code: 0 },
    ],
    sunrise: "07:20",
    sunset: "17:30",
    fetchedAt: new Date().toISOString(),
  };
}

export async function loadWeather(location: LocationSetting): Promise<WeatherPayload> {
  try {
    const data = await fetchOpenMeteo(location);
    const code = data.current?.weather_code ?? 0;
    const sunriseRaw = data.daily?.sunrise?.[0] ?? "";
    const sunsetRaw = data.daily?.sunset?.[0] ?? "";
    return {
      ok: true,
      source: "open-meteo",
      location,
      current: {
        temp: Math.round(data.current?.temperature_2m ?? 0),
        humidity: Math.round(data.current?.relative_humidity_2m ?? 0),
        windMph: Math.round(data.current?.wind_speed_10m ?? 0),
        windDir: compass(data.current?.wind_direction_10m ?? 0),
        code,
        cond: wmoLabel(code),
        high: Math.round(data.daily?.temperature_2m_max?.[0] ?? 0),
        low: Math.round(data.daily?.temperature_2m_min?.[0] ?? 0),
      },
      hourly: pickHourly(data),
      daily: pickDaily(data),
      sunrise: sunriseRaw.slice(11, 16) || "07:20",
      sunset: sunsetRaw.slice(11, 16) || "17:30",
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return fallbackWeather(location);
  }
}

export function weatherCallout(weather: WeatherPayload): string {
  const temps = [weather.current.temp, ...weather.hourly.map((h) => h.temp)];
  const min = Math.min(...temps);
  const maxRain = Math.max(0, ...weather.hourly.map((h) => h.rain));
  const windyHour = weather.hourly.find((h) => h.hour >= 14);
  const parts: string[] = [];
  if (weather.current.temp < 55 || min < 55) {
    parts.push("Chilly out there — wear a beanie.");
  } else if (weather.current.temp >= 90) {
    parts.push("Hot one today — keep a water bottle nearby.");
  } else if (weather.current.temp >= 75) {
    parts.push("Warm and easy — a good day to be outside.");
  } else {
    parts.push("Mild out there — a light layer should do.");
  }
  if (maxRain >= 45) parts.push("Rain chance climbs later — grab an umbrella.");
  else if (maxRain >= 25) parts.push("A few showers are possible.");
  if (weather.current.windMph >= 16 || (windyHour && weather.hourly.some((h) => h.temp > 0 && weather.current.windMph >= 12))) {
    parts.push("Breezy by " + (windyHour ? windyHour.label.replace("p", " PM").replace("a", " AM") : "afternoon") + ".");
  }
  return parts.join(" ");
}

export function parseCoord(value: string | null, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return n;
}
