// Tijdzone-hulpjes. Alles wordt bewaard in UTC en getoond in Belgische tijd,
// los van de tijdzone van de server.
export const TZ = "Europe/Brussels";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function parts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second };
}

function offsetMs(d: Date) {
  const p = parts(d);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(d.getTime() / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-24T18:30" of "2026-12-24" (Belgische tijd) naar een tijdstip. */
export function fromLocal(value: string): Date {
  const iso = value.length === 10 ? `${value}T00:00` : value.slice(0, 16);
  const guess = new Date(`${iso}:00Z`);
  if (Number.isNaN(guess.getTime())) throw new Error("Ongeldige datum");
  let result = new Date(guess.getTime() - offsetMs(guess));
  const second = offsetMs(result);
  if (second !== offsetMs(guess)) result = new Date(guess.getTime() - second);
  return result;
}

/** Tijdstip naar "YYYY-MM-DD" in Belgische tijd. */
export function localDay(d: Date) {
  const p = parts(d);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** Tijdstip naar "YYYY-MM-DDTHH:mm" voor een datetime-local veld. */
export function toLocalInput(d: Date) {
  const p = parts(d);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

/** Dag optellen bij "YYYY-MM-DD". */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayLocal() {
  return localDay(new Date());
}

export const formatTime = (d: Date) =>
  new Intl.DateTimeFormat("nl-BE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);

export const formatDayLong = (day: string) =>
  new Intl.DateTimeFormat("nl-BE", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${day}T12:00:00Z`),
  );

export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat("nl-BE", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${month}-15T12:00:00Z`),
  );

/** Weekdag van "YYYY-MM-DD", maandag = 0. */
export const weekdayMon0 = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
