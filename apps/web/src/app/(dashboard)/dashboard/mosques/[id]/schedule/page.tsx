"use client";

import { use, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import type { IqamahRule } from "@/lib/display-utils";
import {
  jumuahTimes,
  speakerSlot,
  speakerText,
  topicWithoutKhateeb,
  type SpeakerEdits,
  type SpeakerText,
} from "@/lib/jumuah";
import { saveSpeakers } from "@/lib/save-speakers";
import {
  addDaysToKey,
  formatDayKey,
  IQAMAH_PRAYERS,
  nextFridays,
  readChanges,
  readRota,
  usualIqama,
  type IqamahChange,
} from "@/lib/schedule-utils";
import { useAuthStore } from "@/store/auth";
import { timeLabel } from "@/components/display/kiosk-theme";
import { TodayAtMosque, useMosqueNow } from "@/components/mosque/mosque-now";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/ui/page-title";
import { Skeleton } from "@/components/ui/skeleton";

type Props = { params: Promise<{ id: string }> };

interface MosqueConfig {
  iqama?: Record<string, unknown>;
  jumua?: Record<string, unknown>;
  regional?: { timeFormat?: string };
}

const FIRST_FRIDAYS = 8;
const MAX_FRIDAYS = 52;
const fieldLabel = "mb-1.5 block text-sm font-medium text-foreground";
const selectClass =
  "h-11 w-full rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const prayerLabel = (key: string) => IQAMAH_PRAYERS.find((p) => p.key === key)?.label ?? key;

function describeRule(rule: unknown, is24h: boolean): string {
  if (typeof rule === "number") return rule === 0 ? "straight after the adhan" : `${rule} minutes after the adhan`;
  if (!rule || typeof rule !== "object") return "not set";
  const { mode, value } = rule as IqamahRule;
  if (mode === "none") return "no iqamah";
  if (mode === "fixed") return `at ${timeLabel(String(value), is24h)}`;
  return describeRule(Number(value ?? 0), is24h);
}

export default function SchedulePage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () =>
      (await api.get(`/mosques/${id}`)).data.data as { id: string; name: string; timezone?: string },
    enabled: !!accessToken,
  });

  const { data: config, isError } = useQuery({
    queryKey: ["mosque-config", id],
    queryFn: async () => ((await api.get(`/mosques/${id}/config`)).data.data ?? {}) as MosqueConfig,
    enabled: !!accessToken,
  });

  const { date: today } = useMosqueNow(mosque?.timezone);
  const is24h = config?.regional?.timeFormat === "24";

  return (
    <div className="max-w-5xl space-y-10">
      <PageTitle
        icon="hourglass"
        title="Planned changes"
        description="Set iqamah changes and Friday speakers ahead of time. Screens, phones and calendars switch over on the day."
        back={{ href: `/dashboard/mosques/${id}`, label: mosque?.name ?? "Mosque" }}
      />

      {isError ? (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-[15px] text-foreground">
          The mosque&apos;s settings could not be loaded. Refresh the page to try again.
        </p>
      ) : !config || !mosque ? (
        <div className="space-y-4">
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : (
        <>
          <IqamahChanges mosqueId={id} iqama={config.iqama ?? {}} today={today} is24h={is24h} />
          <FridayRota
            mosqueId={id}
            jumua={config.jumua ?? {}}
            today={today}
            timezone={mosque.timezone}
            is24h={is24h}
          />
        </>
      )}
    </div>
  );
}

interface SectionProps {
  mosqueId: string;
  today: string;
  is24h: boolean;
}

function IqamahChanges({ mosqueId, iqama, today, is24h }: SectionProps & { iqama: Record<string, unknown> }) {
  const queryClient = useQueryClient();
  const tomorrow = addDaysToKey(today, 1);
  const [from, setFrom] = useState("");
  const [prayer, setPrayer] = useState<IqamahChange["prayer"]>("fajr");
  const [mode, setMode] = useState<IqamahChange["mode"]>("fixed");
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState("10");

  const changes = readChanges(iqama).filter((c) => c.from > today);
  const save = useMutation({
    mutationFn: async (next: IqamahChange[]) => {
      await api.put(`/mosques/${mosqueId}/iqamah-changes`, { changes: next });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mosque-widget-hub", mosqueId] });
      return queryClient.invalidateQueries({ queryKey: ["mosque-config", mosqueId] });
    },
  });

  const add = (event: FormEvent) => {
    event.preventDefault();
    const change: IqamahChange = { from, prayer, mode, value: mode === "fixed" ? time : Number(minutes) };
    const others = changes.filter((c) => !(c.from === from && c.prayer === prayer));
    save.mutate([...others, change], { onSuccess: () => setTime("") });
  };

  const before = usualIqama(iqama, from ? addDaysToKey(from, -1) : today)[prayer];

  return (
    <section aria-labelledby="iqamah-heading">
      <h2 id="iqamah-heading" className="text-lg font-semibold text-foreground">Iqamah changes</h2>
      <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
        Screens and the mobile page announce each change for the week before it starts, and followers get a
        notification when you add one.
      </p>

      {iqama.enabled === false && (
        <p role="note" className="mt-4 rounded-xl bg-accent/15 px-4 py-3 text-[15px] text-foreground">
          Iqamah times are switched off for this mosque, so these changes will not show until you turn them on in
          Adhan and iqamah.
        </p>
      )}

      <form onSubmit={add} className="sanctuary-card mt-4 rounded-2xl p-5">
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 xl:grid-cols-[1.1fr_1fr_1.4fr_1fr_auto]">
          <div>
            <label htmlFor="change-from" className={fieldLabel}>Starts on</label>
            <Input id="change-from" type="date" required min={tomorrow} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="change-prayer" className={fieldLabel}>Prayer</label>
            <select id="change-prayer" className={selectClass} value={prayer} onChange={(e) => setPrayer(e.target.value as IqamahChange["prayer"])}>
              {IQAMAH_PRAYERS.map((p) => (
                <option key={p.key} value={p.key}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="change-mode" className={fieldLabel}>Iqamah is</label>
            <select id="change-mode" className={selectClass} value={mode} onChange={(e) => setMode(e.target.value as IqamahChange["mode"])}>
              <option value="fixed">At a fixed time</option>
              <option value="delay">Minutes after the adhan</option>
            </select>
          </div>
          {mode === "fixed" ? (
            <div>
              <label htmlFor="change-time" className={fieldLabel}>Time</label>
              <Input id="change-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          ) : (
            <div>
              <label htmlFor="change-minutes" className={fieldLabel}>Minutes</label>
              <Input id="change-minutes" type="number" required min={0} max={180} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </div>
          )}
          <Button type="submit" disabled={save.isPending} className="sm:max-xl:justify-self-start">
            {save.isPending ? "Saving…" : "Add change"}
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {prayerLabel(prayer)} iqamah before this change: {describeRule(before, is24h)}.
        </p>
        {save.isError && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
            {apiErrorMessage(save.error, "The change could not be saved. Try again.")}
          </p>
        )}
      </form>

      {changes.length === 0 ? (
        <p className="mt-4 text-[15px] text-muted-foreground">No changes planned.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {changes.map((c) => (
            <li key={`${c.from}-${c.prayer}`} className="flex items-center gap-4 py-2">
              <p className="min-w-0 flex-1 text-[15px] text-foreground">
                <span className="font-semibold">{prayerLabel(c.prayer)}</span> {describeRule(c, is24h)}
                <span className="text-muted-foreground">, from {formatDayKey(c.from, { year: "numeric" })}</span>
              </p>
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(changes.filter((x) => x !== c))}
                aria-label={`Remove the ${prayerLabel(c.prayer)} change on ${formatDayKey(c.from)}`}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FridayRota({
  mosqueId,
  jumua,
  today,
  timezone,
  is24h,
}: SectionProps & { jumua: Record<string, unknown>; timezone?: string }) {
  const queryClient = useQueryClient();
  const [count, setCount] = useState(FIRST_FRIDAYS);
  const [edits, setEdits] = useState<SpeakerEdits>({});

  const saved = readRota(jumua);
  const times = jumuahTimes(jumua).map((t) => timeLabel(t, is24h));
  const sessions = Array.from({ length: Math.min(3, Math.max(1, times.length)) }, (_, i) => i + 1);
  const fridays = nextFridays(today, count);

  const edit = (date: string, session: number, change: Partial<SpeakerText>) => {
    save.reset();
    setEdits((all) => ({
      ...all,
      [speakerSlot(date, session)]: { ...speakerText(saved, all, date, session), ...change },
    }));
  };
  const topicOnly = topicWithoutKhateeb(edits) !== undefined;

  const save = useMutation({
    mutationFn: () => saveSpeakers(mosqueId, edits),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mosque-config", mosqueId] });
      setEdits({});
    },
  });

  return (
    <section aria-labelledby="friday-heading">
      <h2 id="friday-heading" className="text-lg font-semibold text-foreground">Friday speakers</h2>
      <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
        The coming Friday&apos;s khateeb and topic show on the screens, in large text on the Jumu&apos;ah screen, and
        on the mobile page. Leave a name empty if it is not decided yet.
      </p>
      <TodayAtMosque timezone={timezone} is24h={is24h} className="mt-3" />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="sanctuary-card mt-4 rounded-2xl"
      >
        <ul className="divide-y divide-border">
          {fridays.map((date) => (
            <li key={date} className="grid grid-cols-1 gap-3 p-5 md:grid-cols-[11rem_1fr]">
              <p className="text-[15px] font-semibold text-foreground md:pt-2.5">
                {date === today ? "Today" : formatDayKey(date, { weekday: undefined })}
              </p>
              <div className="space-y-3">
                {sessions.map((session) => {
                  const value = speakerText(saved, edits, date, session);
                  const which = sessions.length > 1 ? ` ${session}` : "";
                  const label = `${formatDayKey(date)}${times[session - 1] ? `, ${times[session - 1]}` : ""}`;
                  return (
                    <div key={session} className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[auto_1fr_1.4fr]">
                      {sessions.length > 1 && (
                        <span className="w-16 text-sm tabular-nums text-muted-foreground">{times[session - 1]}</span>
                      )}
                      <Input
                        value={value.khateeb}
                        maxLength={80}
                        placeholder={`Khateeb${which}`}
                        aria-label={`Khateeb for ${label}`}
                        onChange={(e) => edit(date, session, { khateeb: e.target.value })}
                        className={sessions.length > 1 ? undefined : "sm:col-span-2"}
                      />
                      <Input
                        value={value.topic}
                        maxLength={120}
                        placeholder="Topic (optional)"
                        aria-label={`Topic for ${label}`}
                        onChange={(e) => edit(date, session, { topic: e.target.value })}
                      />
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 border-t border-border p-5">
          <Button type="submit" disabled={save.isPending || topicOnly || Object.keys(edits).length === 0}>
            {save.isPending ? "Saving…" : "Save speakers"}
          </Button>
          {count < MAX_FRIDAYS && (
            <Button type="button" variant="outline" onClick={() => setCount((n) => Math.min(MAX_FRIDAYS, n + FIRST_FRIDAYS))}>
              Show more Fridays
            </Button>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {topicOnly
              ? "Add a khateeb for each topic before saving."
              : save.isSuccess
                ? "Saved. Screens are up to date."
                : ""}
          </p>
          {save.isError && (
            <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
              {apiErrorMessage(save.error, "The speakers could not be saved. Try again.")}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
