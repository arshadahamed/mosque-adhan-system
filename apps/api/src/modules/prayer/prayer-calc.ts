/**
 * Pure astronomical Islamic prayer time calculator (solar declination & equation of time).
 * Supports major global calculation conventions and automatic per-day IANA DST offsets.
 */

export type CalculationMethodId =
  | "MWL"
  | "ISNA"
  | "KARACHI"
  | "MAKKAH"
  | "EGYPT"
  | "UOIF";

export type JuristicMethod = "SHAFI" | "HANAFI";

export interface MethodParams {
  id: CalculationMethodId;
  name: string;
  fajrAngle: number;
  ishaAngle?: number;
  ishaMinutesAfterMaghrib?: number;
}

export const CALCULATION_METHODS: Record<CalculationMethodId, MethodParams> = {
  MWL: {
    id: "MWL",
    name: "Muslim World League",
    fajrAngle: 18,
    ishaAngle: 17,
  },
  ISNA: {
    id: "ISNA",
    name: "Islamic Society of North America (ISNA)",
    fajrAngle: 15,
    ishaAngle: 15,
  },
  KARACHI: {
    id: "KARACHI",
    name: "University of Islamic Sciences, Karachi",
    fajrAngle: 18,
    ishaAngle: 18,
  },
  MAKKAH: {
    id: "MAKKAH",
    name: "Umm Al-Qura University, Makkah",
    fajrAngle: 18.5,
    ishaMinutesAfterMaghrib: 90,
  },
  EGYPT: {
    id: "EGYPT",
    name: "Egyptian General Authority of Survey",
    fajrAngle: 19.5,
    ishaAngle: 17.5,
  },
  UOIF: {
    id: "UOIF",
    name: "Union des Organisations Islamiques de France (UOIF)",
    fajrAngle: 12,
    ishaAngle: 12,
  },
};

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function dsin(d: number) {
  return Math.sin(d * DEG);
}
function dcos(d: number) {
  return Math.cos(d * DEG);
}
function dtan(d: number) {
  return Math.tan(d * DEG);
}
function darcsin(x: number) {
  return Math.asin(Math.max(-1, Math.min(1, x))) * RAD;
}
function darccos(x: number) {
  return Math.acos(Math.max(-1, Math.min(1, x))) * RAD;
}
function darctan2(y: number, x: number) {
  return Math.atan2(y, x) * RAD;
}
function darccot(x: number) {
  return Math.atan(1 / x) * RAD;
}

function fixAngle(a: number) {
  return a - 360 * Math.floor(a / 360);
}

function fixHour(h: number) {
  return h - 24 * Math.floor(h / 24);
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = darcsin(dsin(e) * dsin(L));
  return { decl, eqt };
}

function getTimezoneOffsetHours(year: number, month: number, day: number, timezone: string): number {
  try {
    const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(utcNoon);
    const get = (t: string) => parseInt(parts.find((p) => p.type === t)?.value ?? "0", 10);
    const localMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
    return (localMs - utcNoon.getTime()) / 3_600_000;
  } catch {
    return 0;
  }
}

function formatHourMinute(hours: number): string {
  const normalized = fixHour(hours + 0.5 / 60); // round to nearest minute
  const hh = Math.floor(normalized);
  const mm = Math.floor((normalized - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export interface CalculatedDay {
  month: number;
  day: number;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export function calculateDayPrayerTimes(opts: {
  year: number;
  month: number;
  day: number;
  latitude: number;
  longitude: number;
  timezone: string;
  method: CalculationMethodId;
  juristic: JuristicMethod;
}): CalculatedDay {
  const { year, month, day, latitude, longitude, timezone, method, juristic } = opts;
  const params = CALCULATION_METHODS[method] ?? CALCULATION_METHODS.MWL;
  const tzOffset = getTimezoneOffsetHours(year, month, day, timezone);
  const jd = julianDate(year, month, day) - longitude / (15 * 24);

  const { decl, eqt } = sunPosition(jd + 0.5);
  const dhuhr = fixHour(12 - eqt) + tzOffset - longitude / 15;

  const sunAngleTime = (angle: number, direction: "ccw" | "cw"): number => {
    const cosVal =
      (-dsin(angle) - dsin(decl) * dsin(latitude)) /
      (dcos(decl) * dcos(latitude));
    // Clamp gracefully for extreme high-latitude summer nights
    const safeCos = Math.max(-0.995, Math.min(0.995, cosVal));
    const t = darccos(safeCos) / 15;
    return dhuhr + (direction === "ccw" ? -t : t);
  };

  const asrFactor = juristic === "HANAFI" ? 2 : 1;
  const asrAngle = -darccot(asrFactor + dtan(Math.abs(latitude - decl)));

  const fajr = sunAngleTime(params.fajrAngle, "ccw");
  const shuruq = sunAngleTime(0.833, "ccw");
  const asr = sunAngleTime(asrAngle, "cw");
  const maghrib = sunAngleTime(0.833, "cw");
  const isha =
    params.ishaMinutesAfterMaghrib !== undefined
      ? maghrib + params.ishaMinutesAfterMaghrib / 60
      : sunAngleTime(params.ishaAngle ?? 17, "cw");

  return {
    month,
    day,
    fajr: formatHourMinute(fajr),
    shuruq: formatHourMinute(shuruq),
    dhuhr: formatHourMinute(dhuhr),
    asr: formatHourMinute(asr),
    maghrib: formatHourMinute(maghrib),
    isha: formatHourMinute(isha),
  };
}

export function generateYearPrayerSchedule(opts: {
  year: number;
  latitude: number;
  longitude: number;
  timezone: string;
  method: CalculationMethodId;
  juristic: JuristicMethod;
}): CalculatedDay[] {
  const isLeap = (opts.year % 4 === 0 && opts.year % 100 !== 0) || opts.year % 400 === 0;
  const monthDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const results: CalculatedDay[] = [];

  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= monthDays[m - 1]; d++) {
      results.push(
        calculateDayPrayerTimes({
          ...opts,
          month: m,
          day: d,
        })
      );
    }
  }
  return results;
}
