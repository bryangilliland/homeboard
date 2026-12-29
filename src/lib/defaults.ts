import type { CalEvent, Headline, LocationSetting, Photo, YoutubePreset } from "./types";

export const DEFAULT_LOCATION: LocationSetting = {
  query: "Fort Worth, TX",
  name: "Fort Worth, TX",
  latitude: 32.7555,
  longitude: -97.3308,
  timezone: "America/Chicago",
};

export const DEFAULT_PHOTOS: Photo[] = [
  {
    src: "/photos/hill-country-wildflowers.jpg",
    alt: "Texas Hill Country meadow of bluebonnets and Indian paintbrush at golden-hour sunset",
    caption: "Hill Country wildflowers",
    when: "Golden-hour sunset",
  },
  {
    src: "/photos/mountain-lake-sunrise.jpg",
    alt: "Still mountain lake reflecting snowy peaks at sunrise",
    caption: "Mountain lake",
    when: "Sunrise",
  },
  {
    src: "/photos/porch-coffee-morning.jpg",
    alt: "Wooden porch with a steaming coffee mug, rocking chair, and morning light",
    caption: "Porch coffee",
    when: "Morning light",
  },
  {
    src: "/photos/coastal-beach-sunset.jpg",
    alt: "Coastal beach with gentle waves and an orange sunset",
    caption: "Coastal beach",
    when: "Warm sunset",
  },
];

export const SAMPLE_HEADLINES: Headline[] = [
  { topic: "Markets", text: "S&P 500 opens higher as Treasury yields ease" },
  { topic: "Tech", text: "Chipmakers lead early gains on steady demand" },
  { topic: "Local", text: "Fort Worth weekend traffic lighter than usual" },
  { topic: "Markets", text: "Index futures firm into the morning session" },
  { topic: "Tech", text: "Cloud names steady ahead of year-end positioning" },
  { topic: "Local", text: "Clear and mild across North Texas this afternoon" },
  { topic: "Markets", text: "Energy slips while financials edge up" },
  { topic: "Local", text: "Holiday lights route draws evening crowds downtown" },
  { topic: "Tech", text: "Software shares mixed after a quiet news morning" },
];

export const YOUTUBE_PRESETS: YoutubePreset[] = [
  {
    id: "schwab",
    name: "Schwab Network",
    channelId: "UCqoSrYgusd8ZddtMoWhjHYA",
    fallbackVideoId: "Sj1NLE3MRI8",
  },
  {
    id: "bloomberg",
    name: "Bloomberg",
    channelId: "UCIALMKvObZNtJ6AmdCLP7Lg",
    fallbackVideoId: "xqeGoMpb-7k",
  },
  {
    id: "yahoo",
    name: "Yahoo Finance",
    channelId: "UCEAZeUIeJs0IjQiqTCdVSIg",
    fallbackVideoId: "KQp-e_XQnDE",
  },
];

export const CAT_COLOR: Record<CalEvent["category"], string> = {
  Family: "#C46A3A",
  Trading: "#2F6F8F",
  Home: "#5E7D5A",
  Errand: "#8A6A3D",
};

export function sampleEvents(todayIso: string): CalEvent[] {
  const year = Number(todayIso.slice(0, 4));
  const month = todayIso.slice(5, 7);
  const stamp = (day: string, time: string, title: string, category: CalEvent["category"], place: string, id: string): CalEvent => ({
    id,
    date: `${year}-${month}-${day}`,
    time,
    title,
    category,
    place,
    source: "sample",
  });
  return [
    stamp("03", "9:00 AM", "Dentist checkup", "Errand", "West 7th", "s1"),
    stamp("05", "8:30 AM", "Farmers market", "Family", "Clearfork", "s2"),
    stamp("08", "8:15 AM", "Premarket options review", "Trading", "Home office", "s3"),
    stamp("12", "6:30 PM", "Family dinner", "Family", "Home", "s4"),
    stamp("16", "10:00 AM", "Grocery run", "Errand", "Hulen", "s5"),
    stamp("18", "7:00 PM", "Holiday lights walk", "Family", "Sundance Square", "s6"),
    stamp("19", "11:00 AM", "Photo frame picks", "Home", "Living room", "s7"),
    stamp("22", "8:20 AM", "Watch the open", "Trading", "Desk", "s8"),
    stamp("24", "5:00 PM", "Christmas Eve dinner", "Family", "Home", "s9"),
    stamp("25", "10:00 AM", "Christmas morning", "Family", "Home", "s10"),
    {
      id: "s11",
      date: todayIso,
      time: "9:30 AM",
      title: "Slow Sunday coffee",
      category: "Family",
      place: "Porch",
      source: "sample",
    },
    {
      id: "s12",
      date: todayIso,
      time: "3:00 PM",
      title: "Week-ahead market notes",
      category: "Trading",
      place: "Home office",
      source: "sample",
    },
    stamp("29", "2:00 PM", "Year-end portfolio check", "Trading", "Desk", "s13"),
    stamp("31", "8:00 PM", "New Year's Eve at home", "Family", "Living room", "s14"),
  ];
}

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const CALENDAR_COLORS = ["#2F6F8F", "#C46A3A", "#5E7D5A", "#8A5A9E", "#B8892E", "#B04A6A", "#3E7C7C", "#6B6F3A"];

export const US_HOLIDAYS_URL =
  "https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics";
