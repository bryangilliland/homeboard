"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { weatherCallout } from "@/lib/weather";
import type { LocationSetting, WeatherFace, WeatherPayload } from "@/lib/types";

const VIEWS: { id: WeatherFace; name: string; next: string }[] = [
  { id: 0, name: "Living Sky", next: "Tap for hourly" },
  { id: 1, name: "Hourly", next: "Tap for radar" },
  { id: 2, name: "Radar", next: "Tap for sky" },
];

function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const w = canvas.clientWidth || 280;
  const h = canvas.clientHeight || 160;
  const pw = Math.floor(w * 2);
  const ph = Math.floor(h * 2);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  return { w, h };
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number) {
  ctx.fillStyle = "rgba(255,255,255," + alpha + ")";
  ctx.beginPath();
  ctx.ellipse(x, y, s * 1.5, s * 0.62, 0, 0, Math.PI * 2);
  ctx.ellipse(x - s * 0.7, y + s * 0.08, s * 0.8, s * 0.48, 0, 0, Math.PI * 2);
  ctx.ellipse(x + s * 0.75, y + s * 0.05, s * 0.9, s * 0.5, 0, 0, Math.PI * 2);
  ctx.ellipse(x + s * 0.1, y - s * 0.38, s * 0.7, s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function parseHm(value: string, fallback: number): number {
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h)) return fallback;
  return h + (Number.isFinite(m) ? m / 60 : 0);
}

function lonToTile(lon: number, z: number) {
  return ((lon + 180) / 360) * 2 ** z;
}

function latToTile(lat: number, z: number) {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

export default function WeatherCard({
  weather,
  location,
  compact,
}: {
  weather: WeatherPayload;
  location: LocationSetting;
  compact?: boolean;
}) {
  const [face, setFace] = useState<WeatherFace>(0);
  const skyRef = useRef<HTMLCanvasElement | null>(null);
  const hourRef = useRef<HTMLCanvasElement | null>(null);
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const weatherRef = useRef(weather);
  weatherRef.current = weather;

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const time = (now - start) / 1000;
      const data = weatherRef.current;
      const sky = skyRef.current;
      const hour = hourRef.current;
      if (sky) {
        const ctx = sky.getContext("2d");
        if (ctx) {
          const { w, h } = fitCanvas(sky, ctx);
          const clock = new Date();
          const hod = clock.getHours() + clock.getMinutes() / 60;
          const g = ctx.createLinearGradient(0, 0, 0, h);
          if (hod < 6.5 || hod >= 19.5) {
            g.addColorStop(0, "#1C2740");
            g.addColorStop(0.7, "#31415C");
            g.addColorStop(1, "#4A5870");
          } else if (hod < 10) {
            g.addColorStop(0, "#6EA6D4");
            g.addColorStop(0.48, "#F0C48C");
            g.addColorStop(1, "#F7D7A4");
          } else if (hod < 16.2) {
            g.addColorStop(0, "#5E9FCF");
            g.addColorStop(0.62, "#A9D0EA");
            g.addColorStop(1, "#E7F1F6");
          } else {
            g.addColorStop(0, "#4E629C");
            g.addColorStop(0.55, "#E39A62");
            g.addColorStop(1, "#F2C48A");
          }
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          const rise = parseHm(data.sunrise, 7.3);
          const set = parseHm(data.sunset, 17.45);
          const progress = Math.min(1, Math.max(0, (hod - rise) / Math.max(0.2, set - rise)));
          const cx = w * 0.72;
          const cy = h * 0.98;
          const radius = Math.min(w * 0.42, h * 0.78);
          ctx.strokeStyle = "rgba(255,248,232,0.55)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          const ang = Math.PI + progress * Math.PI;
          const sx = cx + Math.cos(ang) * radius;
          const sy = cy + Math.sin(ang) * radius;
          const glow = ctx.createRadialGradient(sx, sy, 1, sx, sy, 26);
          glow.addColorStop(0, "rgba(255,236,176,0.98)");
          glow.addColorStop(0.35, "rgba(255,206,120,0.55)");
          glow.addColorStop(1, "rgba(255,196,110,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, sy, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFE7A8";
          ctx.beginPath();
          ctx.arc(sx, sy, 6, 0, Math.PI * 2);
          ctx.fill();
          drawCloud(ctx, ((time * 10) % (w + 180)) - 90, h * 0.28, Math.max(16, h * 0.09), 0.42);
          drawCloud(ctx, ((time * 6 + 160) % (w + 200)) - 100, h * 0.46, Math.max(20, h * 0.11), 0.28);
          drawCloud(ctx, ((time * 8 + 80) % (w + 160)) - 70, h * 0.18, Math.max(14, h * 0.07), 0.34);
        }
      }
      if (hour) {
        const ctx = hour.getContext("2d");
        if (ctx) {
          const { w, h } = fitCanvas(hour, ctx);
          const bg = ctx.createLinearGradient(0, 0, w, h);
          bg.addColorStop(0, "#F7F1E6");
          bg.addColorStop(1, "#E7EEF2");
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          const hourly = data.hourly.length ? data.hourly : [{ label: "Now", temp: data.current.temp, rain: 0, hour: 12 }];
          const left = 28;
          const right = w - 18;
          const top = 62;
          const bottom = h - 42;
          const temps = hourly.map((p) => p.temp);
          const minT = Math.min(...temps) - 3;
          const maxT = Math.max(...temps) + 3;
          const span = Math.max(1, hourly.length - 1);
          const xAt = (i: number) => left + (i / span) * (right - left);
          const yTemp = (v: number) => bottom - ((v - minT) / Math.max(1, maxT - minT)) * (bottom - top);
          const yRain = (v: number) => bottom - (v / 100) * (bottom - top) * 0.7;
          ctx.strokeStyle = "rgba(70,58,46,0.10)";
          ctx.lineWidth = 1;
          for (let i = 0; i < 3; i++) {
            const y = top + ((bottom - top) * i) / 2;
            ctx.beginPath();
            ctx.moveTo(left, y);
            ctx.lineTo(right, y);
            ctx.stroke();
          }
          ctx.beginPath();
          hourly.forEach((p, i) => {
            const x = xAt(i);
            const y = yRain(p.rain);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.lineTo(xAt(hourly.length - 1), bottom);
          ctx.lineTo(xAt(0), bottom);
          ctx.closePath();
          ctx.fillStyle = "rgba(74,132,168,0.18)";
          ctx.fill();
          ctx.beginPath();
          hourly.forEach((p, i) => {
            const x = xAt(i);
            const y = yTemp(p.temp) + Math.sin(time * 1.2 + i * 0.7) * 0.8;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.strokeStyle = "#C46A3A";
          ctx.lineWidth = 2.4;
          ctx.stroke();
          hourly.forEach((p, i) => {
            const x = xAt(i);
            const y = yTemp(p.temp);
            ctx.fillStyle = "#FFF8F0";
            ctx.beginPath();
            ctx.arc(x, y, 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#B8613A";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.fillStyle = "#5C534C";
            ctx.font = "600 10px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(p.label, x, h - 28);
            if (i === 0 || i === Math.floor(hourly.length / 2) || i === hourly.length - 1) {
              ctx.fillStyle = "#3E3832";
              ctx.font = "700 10px sans-serif";
              ctx.fillText(p.temp + "°", Math.min(w - 16, Math.max(16, x)), y - 8);
            }
          });
          ctx.textAlign = "left";
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const fallback = (time: number) => {
      const { w, h } = fitCanvas(canvas, ctx);
      ctx.fillStyle = "#243140";
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.46;
      const cy = h * 0.54;
      const maxR = Math.min(w, h) * 0.46;
      ctx.strokeStyle = "rgba(186,206,214,0.16)";
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (maxR * i) / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      const drift = (time * 0.035) % 0.55;
      const cells = [
        { x: -0.42 + drift, y: 0.18 - drift * 0.7, r: 0.22, c: "rgba(86,176,104,0.55)" },
        { x: -0.18 + drift, y: 0.02 - drift * 0.65, r: 0.16, c: "rgba(214,196,72,0.55)" },
        { x: 0.02 + drift, y: -0.12 - drift * 0.55, r: 0.12, c: "rgba(214,138,62,0.5)" },
      ];
      cells.forEach((cell) => {
        const x = cx + cell.x * maxR;
        const y = cy + cell.y * maxR;
        const grd = ctx.createRadialGradient(x, y, 2, x, y, cell.r * maxR);
        grd.addColorStop(0, cell.c);
        grd.addColorStop(1, "rgba(36,49,64,0)");
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(x, y, cell.r * maxR, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = "#F4EFE6";
      ctx.font = "700 11px sans-serif";
      ctx.fillText(location.name.split(",")[0], cx - 28, cy + 16);
    };

    const run = async () => {
      try {
        const meta = (await fetch("/api/radar").then((r) => r.json())) as {
          ok: boolean;
          host: string;
          frames: { time: number; path: string }[];
        };
        if (!meta.ok || !meta.frames.length) throw new Error("no radar");
        const z = 7;
        const frames = meta.frames;
        const tiles: { base: HTMLImageElement[]; radar: HTMLImageElement[][] } = { base: [], radar: [] };
        const cx = lonToTile(location.longitude, z);
        const cy = latToTile(location.latitude, z);
        const originX = Math.floor(cx) - 1;
        const originY = Math.floor(cy) - 1;
        const coords: [number, number][] = [];
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) coords.push([originX + x, originY + y]);
        tiles.base = await Promise.all(
          coords.map(([x, y]) => loadImage("https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png")),
        );
        tiles.radar = await Promise.all(
          frames.map((frame) =>
            Promise.all(
              coords.map(([x, y]) =>
                loadImage(meta.host + frame.path + "/256/" + z + "/" + x + "/" + y + "/2/1_1.png").catch(() => new Image()),
              ),
            ),
          ),
        );
        if (cancelled) return;
        let frameIndex = 0;
        const paint = () => {
          if (cancelled) return;
          const { w, h } = fitCanvas(canvas, ctx);
          ctx.fillStyle = "#d9e2ea";
          ctx.fillRect(0, 0, w, h);
          const tile = Math.max(w, h) / 2.15;
          const px = (cx - originX) * tile;
          const py = (cy - originY) * tile;
          const ox = w / 2 - px;
          const oy = h / 2 - py;
          coords.forEach((_, i) => {
            const x = ox + (i % 3) * tile;
            const y = oy + Math.floor(i / 3) * tile;
            if (tiles.base[i]) ctx.drawImage(tiles.base[i], x, y, tile, tile);
            const radar = tiles.radar[frameIndex]?.[i];
            if (radar && radar.width) {
              ctx.globalAlpha = 0.78;
              ctx.drawImage(radar, x, y, tile, tile);
              ctx.globalAlpha = 1;
            }
          });
          ctx.fillStyle = "rgba(18,24,32,0.55)";
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1d2430";
          ctx.font = "700 11px sans-serif";
          ctx.fillText(location.name.split(",")[0], w / 2 + 8, h / 2 + 4);
          frameIndex = (frameIndex + 1) % frames.length;
          timer = window.setTimeout(paint, 650);
        };
        paint();
      } catch {
        const start = performance.now();
        const loop = (now: number) => {
          if (cancelled) return;
          fallback((now - start) / 1000);
          rafFallback = requestAnimationFrame(loop);
        };
        let rafFallback = requestAnimationFrame(loop);
        timer = rafFallback;
      }
    };
    run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [location.latitude, location.longitude, location.name]);

  const cycle = () => setFace((f) => ((f + 1) % 3) as WeatherFace);
  const view = VIEWS[face];
  const night = (() => {
    const hod = new Date().getHours() + new Date().getMinutes() / 60;
    return hod < 6.5 || hod >= 19.5;
  })();
  const skyInk = night ? "#F6F1E8" : "#2A241C";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={"Weather, " + view.name + ". Tap to change view."}
      onClick={cycle}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cycle();
        }
      }}
      className={"hb-weather " + (compact ? "compact" : "tall")}
    >
      <div className="hb-weather-track" style={{ transform: "translateX(-" + face * (100 / 3) + "%)" }}>
        <div className="hb-weather-face">
          <canvas ref={skyRef} />
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: compact ? "10px 12px 28px" : "12px 14px 30px",
              color: skyInk,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              pointerEvents: "none",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  {location.name}
                  {weather.source === "fallback" ? " · offline" : ""}
                </div>
                <div style={{ fontSize: compact ? 40 : 48, fontWeight: 720, lineHeight: 0.95, marginTop: 2 }}>
                  {weather.current.temp}°
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{weather.current.cond}</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  H {weather.current.high}° · L {weather.current.low}°
                </div>
              </div>
            </div>
            <div>
              <div style={{ display: "flex", gap: 12, fontSize: 12, fontWeight: 650 }}>
                <span>Humidity {weather.current.humidity}%</span>
                <span>
                  Wind {weather.current.windMph} mph {weather.current.windDir}
                </span>
              </div>
              {!compact ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginTop: 6 }}>
                  {weather.daily.map((f) => (
                    <div
                      key={f.day}
                      style={{ textAlign: "center", background: "rgba(255,252,246,0.55)", borderRadius: 8, padding: "3px 2px", color: "#2A241C" }}
                    >
                      <div style={{ fontSize: 10, fontWeight: 700 }}>{f.day}</div>
                      <div style={{ fontSize: 11, fontWeight: 650 }}>
                        {f.hi}°/{f.lo}°
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <div className="hb-weather-face">
          <canvas ref={hourRef} />
          <div style={{ position: "absolute", left: 10, right: 10, top: 8, pointerEvents: "none" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6A625A" }}>Hourly · {location.name}</div>
            <div
              style={{
                marginTop: 4,
                display: "inline-block",
                background: "rgba(255,252,246,0.88)",
                color: "#2C2824",
                borderRadius: 10,
                padding: compact ? "4px 8px" : "6px 10px",
                fontSize: compact ? 12 : 13,
                fontWeight: 700,
                lineHeight: 1.25,
              }}
            >
              {weatherCallout(weather)}
            </div>
          </div>
          <div style={{ position: "absolute", right: 10, top: 52, fontSize: 10, fontWeight: 700, color: "#4A738C", pointerEvents: "none" }}>
            Rain chance
          </div>
        </div>
        <div className="hb-weather-face">
          <canvas ref={radarRef} />
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              background: "rgba(18,24,32,0.72)",
              color: "#F6F1E8",
              borderRadius: 999,
              padding: "3px 8px",
              fontSize: 11,
              fontWeight: 700,
              pointerEvents: "none",
            }}
          >
            Doppler · Loop
          </div>
          <div
            style={{
              position: "absolute",
              right: 8,
              top: 8,
              display: "flex",
              alignItems: "center",
              gap: 4,
              background: "rgba(18,24,32,0.62)",
              borderRadius: 999,
              padding: "3px 7px",
              pointerEvents: "none",
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: 2, background: "#56B068" }} />
            <span style={{ width: 8, height: 8, borderRadius: 2, background: "#D6C448" }} />
            <span style={{ width: 8, height: 8, borderRadius: 2, background: "#D68A3E" }} />
            <span style={{ color: "#F6F1E8", fontSize: 10, fontWeight: 650 }}>Light–heavy</span>
          </div>
          <div
            style={{
              position: "absolute",
              left: 8,
              bottom: 26,
              color: "#F6F1E8",
              fontSize: 9,
              fontWeight: 650,
              background: "rgba(18,24,32,0.5)",
              borderRadius: 8,
              padding: "2px 6px",
              pointerEvents: "none",
            }}
          >
            Radar by RainViewer · Map © OpenStreetMap
          </div>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 10,
          right: 10,
          bottom: 6,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          pointerEvents: "none",
        }}
      >
        <div style={{ display: "flex", gap: 5, pointerEvents: "auto" }}>
          {VIEWS.map((v) => (
            <button
              key={v.name}
              type="button"
              aria-label={"Show " + v.name}
              onClick={(e: MouseEvent<HTMLButtonElement>) => {
                e.stopPropagation();
                setFace(v.id);
              }}
              style={{
                width: face === v.id ? 16 : 7,
                height: 7,
                borderRadius: 999,
                border: "none",
                padding: 0,
                cursor: "pointer",
                background:
                  face === v.id
                    ? face === 2
                      ? "#F2C48A"
                      : "#B8613A"
                    : face === 2
                      ? "rgba(255,255,255,0.45)"
                      : "rgba(44,40,36,0.28)",
              }}
            />
          ))}
        </div>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: face === 2 ? "#F6F1E8" : "#2C2824",
            background: face === 2 ? "rgba(18,24,32,0.55)" : "rgba(255,252,246,0.62)",
            borderRadius: 999,
            padding: "2px 8px",
          }}
        >
          {view.name} · {view.next}
        </div>
      </div>
    </div>
  );
}
