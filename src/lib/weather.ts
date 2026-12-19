// Hourly outdoor temperatures for the NYC heat rule, from Open-Meteo (free, no key).
// Only a city-level point is sent (never the tenant's address). Replays use the hours recorded live.
import type { WeatherSource } from "./pipeline";
import type { WeatherHour } from "./replay";

const NYC = { lat: 40.7128, lon: -74.006, tz: "America/New_York", place: "New York City (city-level point, not your address)" };

async function fetchHours(url: string): Promise<WeatherHour[]> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const j = (await res.json()) as { hourly?: { time?: string[]; temperature_2m?: (number | null)[] } };
  const t = j.hourly?.time ?? [];
  const v = j.hourly?.temperature_2m ?? [];
  return t.flatMap((at, i) => (typeof v[i] === "number" ? [{ at, tempF: Math.round((v[i] as number) * 10) / 10 }] : []));
}

export class LiveWeather implements WeatherSource {
  readonly fetched: WeatherHour[] = [];
  async hours(at: string[]) {
    if (!at.length) return null;
    const days = at.map((a) => a.slice(0, 10)).sort();
    const q = `latitude=${NYC.lat}&longitude=${NYC.lon}&hourly=temperature_2m&temperature_unit=fahrenheit&timezone=${encodeURIComponent(NYC.tz)}`;
    let hours = await fetchHours(`https://archive-api.open-meteo.com/v1/archive?${q}&start_date=${days[0]}&end_date=${days[days.length - 1]}`).catch(() => [] as WeatherHour[]);
    const missing = at.some((a) => !hours.some((h) => h.at === a.slice(0, 13) + ":00"));
    if (missing) {
      // the archive lags a few days behind; the forecast API covers the recent past
      const recent = await fetchHours(`https://api.open-meteo.com/v1/forecast?${q}&past_days=92&forecast_days=1`).catch(() => [] as WeatherHour[]);
      const have = new Set(hours.map((h) => h.at));
      hours = [...hours, ...recent.filter((h) => !have.has(h.at))];
    }
    const wanted = hours.filter((h) => at.some((a) => a.slice(0, 13) + ":00" === h.at));
    this.fetched.push(...wanted);
    return wanted.length ? { hours: wanted, source: "Open-Meteo historical weather (open-meteo.com)", place: NYC.place } : null;
  }
}

export class RecordedWeather implements WeatherSource {
  constructor(private recorded: WeatherHour[] | null) {}
  async hours(at: string[]) {
    if (!this.recorded) return null;
    const wanted = this.recorded.filter((h) => at.some((a) => a.slice(0, 13) + ":00" === h.at));
    return wanted.length ? { hours: wanted, source: "Open-Meteo historical weather (recorded during the live run)", place: NYC.place } : null;
  }
}
