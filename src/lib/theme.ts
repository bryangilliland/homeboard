import type { Theme } from "./types";

export const SWATCHES: { name: string; hex: string }[] = [
  { name: "Light Grey", hex: "#E2E6EC" },
  { name: "Soft Sage", hex: "#D5E5DA" },
  { name: "Powder Blue", hex: "#D3E2F0" },
  { name: "Warm Sand", hex: "#EAE0CF" },
  { name: "Soft Blush", hex: "#ECD9D2" },
  { name: "Evening Slate", hex: "#2C3645" },
];

export const DEFAULT_BG = "#E2E6EC";

export function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [226, 230, 236];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(hex: string): number {
  const rgb = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function makeTheme(bg: string): Theme {
  const dark = luminance(bg) < 0.42;
  if (dark) {
    return {
      bg,
      dark,
      ink: "#F6F1E8",
      muted: "#D5CBBE",
      surface: "rgba(255,255,255,0.10)",
      surfaceStrong: "rgba(36,44,56,0.92)",
      line: "rgba(255,255,255,0.18)",
      accent: "#E0A06A",
      accentInk: "#2A2118",
      chip: "rgba(255,255,255,0.12)",
      circle: "rgba(255,255,255,0.10)",
      circleInk: "#F6F1E8",
    };
  }
  return {
    bg,
    dark,
    ink: "#2C2824",
    muted: "#6A625A",
    surface: "rgba(255,255,255,0.78)",
    surfaceStrong: "#FFFcf7",
    line: "rgba(70,58,46,0.14)",
    accent: "#B8613A",
    accentInk: "#FFF8F2",
    chip: "rgba(255,255,255,0.7)",
    circle: "rgba(255,255,255,0.85)",
    circleInk: "#2C2824",
  };
}

export function normalizeHex(value: string): string {
  const v = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return (
      "#" +
      v
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("")
        .toUpperCase()
    );
  }
  return DEFAULT_BG;
}
