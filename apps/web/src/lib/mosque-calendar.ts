import { applyAdhanOffset, resolveIqamahDetail, timeToSeconds, type RawIqamahValue } from "./display-utils";
import { jumuahTimes } from "./jumuah";
import {
  dayKey,
  effectiveIqama,
  IQAMAH_PRAYERS,
  isFridayKey,
  readRota,
  type ScheduleDay,
} from "./schedule-utils";

/** Builds the calendar feed (RFC 5545) that phones subscribe to. */

export interface CalendarWidget {
  generatedAt?: string;
  mosque: {
    id: string;
    name: string;
    address?: string | null;
    city?: string | null;
    timezone: string;
    config?: {
      regional?: { timeFormat?: string; hijriAdjust?: number };
      offsets?: Record<string, number | undefined>;
      iqama?: Record<string, unknown>;
      jumua?: Record<string, unknown>;
    } | null;
  };
  days?: ScheduleDay[];
  upcomingEvents?: {
    id: string;
    title: string;
    description?: string | null;
    location?: string | null;
    startsAt: string;
    endsAt?: string | null;
  }[];
}

const MINUTE = 60_000;

function offsetAt(utc: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(utc);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - utc;
}

/** The moment a mosque's wall clock shows this date and time. */
export function wallTimeToUtc(date: string, hhmm: string, timezone: string): number {
  const wall = Date.parse(`${date}T${hhmm}:00Z`);
  const guess = wall - offsetAt(wall, timezone);
  return wall - offsetAt(guess, timezone);
}

const stamp = (utc: number) => new Date(utc).toISOString().replace(/[-:]|\.\d{3}/g, "");

const escapeText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Lines may hold 75 bytes at most, and an Arabic letter takes two. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 74) {
      lines.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  return [...lines, current].join("\r\n ");
}

function clock(hhmm: string, is24h: boolean): string {
  if (is24h) return hhmm;
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export function buildMosqueCalendar(widget: CalendarWidget): string {
  const { mosque } = widget;
  const { timezone } = mosque;
  const config = mosque.config ?? {};
  const is24h = config.regional?.timeFormat === "24";
  const place = [mosque.name, mosque.address, mosque.city].filter(Boolean).join(", ");
  const generated = stamp(widget.generatedAt ? Date.parse(widget.generatedAt) : Date.now());
  const rota = config.jumua?.enabled === false ? [] : readRota(config.jumua);
  const listedTimes = jumuahTimes(config.jumua);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mawaqit//Prayer times//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(`${mosque.name} prayer times`)}`,
    `X-WR-TIMEZONE:${timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];

  const add = (event: {
    uid: string;
    start: number;
    end: number;
    title: string;
    notes?: string;
    location?: string;
    busy?: boolean;
  }) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}@${mosque.id}`,
      `DTSTAMP:${generated}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(event.end)}`,
      `SUMMARY:${escapeText(event.title)}`,
      `LOCATION:${escapeText(event.location ?? place)}`,
      ...(event.notes ? [`DESCRIPTION:${escapeText(event.notes)}`] : []),
      // Five prayers a day should not make someone look busy to colleagues.
      `TRANSP:${event.busy ? "OPAQUE" : "TRANSPARENT"}`,
      "END:VEVENT"
    );
  };

  for (const day of widget.days ?? []) {
    const date = dayKey(day);
    const iqama = effectiveIqama(config.iqama, date, Number(config.regional?.hijriAdjust) || 0);
    const speakers = rota.filter((r) => r.date === date);
    // Without a Jumu'ah time the screens use Dhuhr, so a listed speaker appears at Dhuhr here too.
    const fallback = speakers.length > 0 ? [applyAdhanOffset(day.dhuhr, config.offsets?.dhuhr)] : [];
    const fridayTimes = isFridayKey(date) ? (listedTimes.length > 0 ? listedTimes : fallback) : [];
    const showJumua = fridayTimes.length > 0;

    for (const { key, label } of IQAMAH_PRAYERS) {
      if (key === "dhuhr" && showJumua) continue;
      const adhan = applyAdhanOffset(day[key], config.offsets?.[key]);
      const iq = resolveIqamahDetail(adhan, iqama.enabled !== false, iqama[key] as RawIqamahValue);
      const start = wallTimeToUtc(date, adhan, timezone);
      const later = iq.hasIqamah && timeToSeconds(iq.iqamaTime) > timeToSeconds(adhan);
      add({
        uid: `${date}-${key}`,
        start,
        end: later ? wallTimeToUtc(date, iq.iqamaTime, timezone) : start + 15 * MINUTE,
        title: iq.hasIqamah ? `${label}, iqamah ${clock(iq.iqamaTime, is24h)}` : label,
        notes: [
          `Adhan ${clock(adhan, is24h)}`,
          day.estimatedFromYear && `Based on the ${day.estimatedFromYear} timetable until the new one is published`,
        ]
          .filter(Boolean)
          .join("\n"),
      });
    }

    if (!showJumua) continue;
    fridayTimes.forEach((time, i) => {
      const speaker = speakers.find((r) => r.session === i + 1);
      const start = wallTimeToUtc(date, time, timezone);
      add({
        uid: `${date}-jumua-${i + 1}`,
        start,
        end: start + 45 * MINUTE,
        title: speaker ? `Jumu'ah, ${speaker.khateeb}` : "Jumu'ah",
        notes: speaker?.topic,
      });
    });
  }

  for (const event of widget.upcomingEvents ?? []) {
    const start = Date.parse(event.startsAt);
    if (!Number.isFinite(start)) continue;
    const end = event.endsAt ? Date.parse(event.endsAt) : NaN;
    add({
      uid: `event-${event.id}`,
      start,
      end: end > start ? end : start + 60 * MINUTE,
      title: event.title,
      notes: event.description ?? undefined,
      location: event.location ? `${event.location}, ${mosque.name}` : undefined,
      busy: true,
    });
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
