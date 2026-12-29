"use client";

import { use, useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ChevronDown,
  Clock,
  Copy,
  Download,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { api, apiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { TimetableNotices } from "@/components/mosque/timetable-notices";
import { dayKey, effectiveIqama } from "@/lib/schedule-utils";
import { computeIqamah, type RawIqamahValue } from "@/lib/display-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");

const timeSchema = z.object({
  fajr: hhmm,
  shuruq: hhmm,
  dhuhr: hhmm,
  asr: hhmm,
  maghrib: hhmm,
  isha: hhmm,
});

type TimeForm = z.infer<typeof timeSchema>;

interface PrayerDayRow {
  day: number;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

interface MosqueSummary {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  config?: {
    iqama?: Record<string, RawIqamahValue>;
    regional?: { hijriAdjust?: number };
  };
}

interface YearRecord {
  year: number;
  source?: string;
  method?: string | null;
}

const MONTHS = [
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
const PRAYERS = ["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"] as const;

const CALC_METHODS = [
  { id: "MWL", label: "Muslim World League (MWL) — 18° / 17°" },
  { id: "ISNA", label: "Islamic Society of North America (ISNA) — 15° / 15°" },
  { id: "KARACHI", label: "Univ. of Islamic Sciences, Karachi — 18° / 18°" },
  { id: "MAKKAH", label: "Umm al-Qura University, Makkah — 18.5° / +90m" },
  { id: "EGYPT", label: "Egyptian General Authority of Survey — 19.5° / 17.5°" },
  { id: "UOIF", label: "Union des Organisations Islamiques de France (UOIF) — 12° / 12°" },
] as const;

type CalcMethod = (typeof CALC_METHODS)[number]["id"];

function parsePrayerCsv(text: string): PrayerDayRow[] {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
  if (!lines.length) throw new Error("CSV file is empty.");

  const sep = lines[0].includes(";") ? ";" : ",";
  const firstCols = lines[0].split(sep).map((c) => c.trim().toLowerCase());
  const isHeader = isNaN(Number(firstCols[0]));
  const dataLines = isHeader ? lines.slice(1) : lines;

  if (!dataLines.length) throw new Error("No data rows found after header.");

  const days: PrayerDayRow[] = [];
  const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;

  for (let i = 0; i < dataLines.length; i++) {
    const cols = dataLines[i].split(sep).map((c) => c.trim());
    if (cols.every((c) => !c)) continue;
    if (cols.length < 7) {
      throw new Error(`Row ${i + (isHeader ? 2 : 1)}: expected 7 columns, got ${cols.length}.`);
    }
    const day = parseInt(cols[0], 10);
    if (isNaN(day) || day < 1 || day > 31) {
      throw new Error(`Row ${i + (isHeader ? 2 : 1)}: invalid day "${cols[0]}".`);
    }
    const [fajr, shuruq, dhuhr, asr, maghrib, isha] = cols.slice(1, 7);
    for (const [field, val] of [
      ["Fajr", fajr],
      ["Shuruk", shuruq],
      ["Duhr", dhuhr],
      ["Asr", asr],
      ["Maghrib", maghrib],
      ["Isha", isha],
    ] as const) {
      if (!timeRe.test(val)) {
        throw new Error(`Row ${i + (isHeader ? 2 : 1)}, ${field}: "${val}" is not HH:MM.`);
      }
    }
    days.push({ day, fajr, shuruq, dhuhr, asr, maghrib, isha });
  }

  if (!days.length) throw new Error("No valid rows found.");
  return days;
}

function downloadTemplate(month: number, year: number) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const rows = ["Day,Fajr,Shuruk,Duhr,Asr,Maghrib,Isha"];
  for (let d = 1; d <= daysInMonth; d++) {
    rows.push(`${String(d).padStart(2, "0")},,,,,,`);
  }
  const csv = rows.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${String(month).padStart(2, "0")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function downloadExportCsv(mosqueId: string, year: number, month?: number) {
  const qs = month ? `?month=${month}` : "";
  const res = await api.get(`/mosques/${mosqueId}/prayer-times/${year}/export${qs}`, {
    responseType: "blob",
  });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = month
    ? `prayer-times-${year}-${String(month).padStart(2, "0")}.csv`
    : `prayer-times-${year}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function MonthTable({
  mosqueId,
  year,
  month,
  accessToken,
  showIqamah,
  iqamaCfg,
  hijriAdjust,
}: {
  mosqueId: string;
  year: number;
  month: number;
  accessToken: string | null;
  showIqamah: boolean;
  iqamaCfg?: Record<string, RawIqamahValue>;
  hijriAdjust: number;
}) {
  const [open, setOpen] = useState(month === new Date().getMonth() + 1);
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [newDayNum, setNewDayNum] = useState(1);
  const [apiError, setApiError] = useState("");
  const [csvInfo, setCsvInfo] = useState(false);
  const [csvError, setCsvError] = useState("");
  const [csvSuccess, setCsvSuccess] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [showShifter, setShowShifter] = useState(false);
  const [shiftMinutes, setShiftMinutes] = useState(5);
  const [shiftPrayers, setShiftPrayers] = useState<(typeof PRAYERS)[number][]>([...PRAYERS]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const qKey = ["prayer-times", mosqueId, year, month];

  const { data, isLoading } = useQuery({
    queryKey: qKey,
    queryFn: async () => {
      const res = await api.get(`/mosques/${mosqueId}/prayer-times/${year}/${month}`);
      return (res.data.data?.days ?? []) as PrayerDayRow[];
    },
    enabled: !!accessToken && open,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<TimeForm>({
    resolver: zodResolver(timeSchema),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ day, body }: { day: number; body: TimeForm }) => {
      await api.patch(`/mosques/${mosqueId}/prayer-times/${year}/${month}/${day}`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      queryClient.invalidateQueries({ queryKey: ["prayer-years", mosqueId] });
      queryClient.invalidateQueries({ queryKey: ["timetable-check", mosqueId] });
      setEditingDay(null);
      setApiError("");
    },
    onError: (e: unknown) => setApiError(apiErrorMessage(e, "Failed to update day.")),
  });

  const csvMutation = useMutation({
    mutationFn: async (days: PrayerDayRow[]) => {
      await api.patch(`/mosques/${mosqueId}/prayer-times/${year}/${month}`, { days });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      queryClient.invalidateQueries({ queryKey: ["prayer-years", mosqueId] });
      queryClient.invalidateQueries({ queryKey: ["timetable-check", mosqueId] });
      setCsvError("");
      setCsvSuccess(`${MONTHS[month - 1]} imported successfully.`);
      setCsvInfo(false);
      setTimeout(() => setCsvSuccess(""), 4000);
    },
    onError: (e: unknown) => setCsvError(apiErrorMessage(e, "Upload failed.")),
  });

  const shiftMutation = useMutation({
    mutationFn: async () => {
      await api.patch(`/mosques/${mosqueId}/prayer-times/${year}/${month}/shift`, {
        minutes: shiftMinutes,
        prayers: shiftPrayers,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setShowShifter(false);
      setCsvSuccess(
        `Shifted ${shiftPrayers.length} prayer(s) by ${shiftMinutes > 0 ? `+${shiftMinutes}` : shiftMinutes} min.`
      );
      setTimeout(() => setCsvSuccess(""), 4000);
    },
    onError: (e: unknown) => setApiError(apiErrorMessage(e, "Shift failed.")),
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      await api.delete(`/mosques/${mosqueId}/prayer-times/${year}/${month}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qKey });
      setConfirmClear(false);
    },
    onError: (e: unknown) => setApiError(apiErrorMessage(e, "Failed to clear month.")),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const days = parsePrayerCsv(ev.target?.result as string);
        csvMutation.mutate(days);
      } catch (err: unknown) {
        setCsvError(err instanceof Error ? err.message : "Invalid CSV file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const openEdit = (day: PrayerDayRow) => {
    setEditingDay(day.day);
    setNewDayNum(day.day);
    reset({
      fajr: day.fajr ?? "",
      shuruq: day.shuruq ?? "",
      dhuhr: day.dhuhr ?? "",
      asr: day.asr ?? "",
      maghrib: day.maghrib ?? "",
      isha: day.isha ?? "",
    });
  };

  const openAddDay = () => {
    const nextDay = Math.min((data?.length ?? 0) + 1, new Date(year, month, 0).getDate());
    const templateRow = data?.[data.length - 1];
    setEditingDay(nextDay);
    setNewDayNum(nextDay);
    reset({
      fajr: templateRow?.fajr ?? "05:00",
      shuruq: templateRow?.shuruq ?? "06:20",
      dhuhr: templateRow?.dhuhr ?? "12:15",
      asr: templateRow?.asr ?? "15:35",
      maghrib: templateRow?.maghrib ?? "18:10",
      isha: templateRow?.isha ?? "19:30",
    });
  };

  const toggleShiftPrayer = (p: (typeof PRAYERS)[number]) => {
    setShiftPrayers((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const today = new Date().getDate();
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  const daysInMonth = new Date(year, month, 0).getDate();

  return (
    <div className="sanctuary-card rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-3.5 text-left text-sm font-semibold bg-surface hover:bg-muted text-foreground transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span>{MONTHS[month - 1]}</span>
          {open && data && (
            <span className="text-[13px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {data.length} / {daysInMonth} days
            </span>
          )}
        </div>
        <ChevronDown
          size={16}
          className={cn(
            "text-muted-foreground transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="bg-card border-t border-border">
          <div className="p-3.5 flex flex-wrap gap-2 border-b border-border items-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
            <Button type="button" size="sm" onClick={openAddDay} className="gap-1">
              <Plus size={14} /> Add / Edit Day
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={csvMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              {csvMutation.isPending ? "Importing…" : "Import CSV"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => downloadExportCsv(mosqueId, year, month)}
              className="gap-1"
            >
              <Download size={13} /> Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowShifter(!showShifter)}
              className="gap-1"
            >
              <Clock size={13} /> ± Shift Month
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setCsvInfo(!csvInfo);
                setCsvError("");
              }}
            >
              CSV Format
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-red-500 hover:text-red-500"
              onClick={() => setConfirmClear(true)}
            >
              Empty Month
            </Button>
            {csvSuccess && (
              <span className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold">
                {csvSuccess}
              </span>
            )}
            {csvError && <span className="text-sm text-red-500">{csvError}</span>}
          </div>

          {showShifter && (
            <div className="m-3.5 p-4 rounded-xl border border-primary/25 bg-primary/6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  Bulk Shift {MONTHS[month - 1]} Times (DST / Safety Margin)
                </p>
                <div className="flex items-center gap-1.5">
                  {[-60, -5, -1, 1, 5, 60].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setShiftMinutes(preset)}
                      className={cn(
                        "px-2 py-1 rounded-lg text-[13px] font-semibold border cursor-pointer",
                        shiftMinutes === preset
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {preset > 0 ? `+${preset}m` : `${preset}m`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-28">
                  <Input
                    type="number"
                    min={-120}
                    max={120}
                    value={shiftMinutes}
                    onChange={(e) => setShiftMinutes(Number(e.target.value))}
                    className="h-9 text-sm tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRAYERS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleShiftPrayer(p)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-sm font-semibold capitalize border cursor-pointer",
                        shiftPrayers.includes(p)
                          ? "bg-primary/15 text-primary border-primary/30"
                          : "bg-surface text-muted-foreground border-border"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={!shiftPrayers.length || shiftMutation.isPending}
                  onClick={() => shiftMutation.mutate()}
                >
                  {shiftMutation.isPending ? "Shifting…" : "Apply Shift"}
                </Button>
              </div>
            </div>
          )}

          {csvInfo && (
            <div className="m-3.5 p-4 bg-surface border border-border rounded-xl text-sm text-foreground space-y-2">
              <p className="font-semibold">
                CSV values may be separated by a comma or semicolon:
              </p>
              <pre className="bg-card border border-border rounded-lg p-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {`Day,Fajr,Shuruk,Duhr,Asr,Maghrib,Isha\n01,05:12,06:34,12:15,15:35,18:22,19:42\n02,05:12,06:34,12:16,15:35,18:23,19:43`}
              </pre>
              <div className="flex flex-wrap gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => downloadTemplate(month, year)}
                  className="text-primary underline font-semibold cursor-pointer"
                >
                  Download blank CSV template for {MONTHS[month - 1]}
                </button>
                <a
                  href="/csv-prayer-times-template.zip"
                  download="csv-prayer-times-template.zip"
                  className="text-primary underline font-semibold"
                >
                  Download all 12 months templates (ZIP)
                </a>
              </div>
            </div>
          )}

          {confirmClear && (
            <div className="mx-3.5 my-2.5 p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-sm flex flex-wrap items-center gap-3">
              <span className="text-foreground">
                Delete all prayer times for {MONTHS[month - 1]} {year}?
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => clearMutation.mutate()}
                disabled={clearMutation.isPending}
              >
                {clearMutation.isPending ? "Clearing…" : "Yes, Empty"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </div>
          )}

          {editingDay !== null && (
            <div className="p-4 bg-primary/8 border-b border-border">
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <p className="text-sm font-semibold text-foreground">
                  {MONTHS[month - 1]} — Day
                </p>
                <input
                  type="number"
                  min={1}
                  max={daysInMonth}
                  value={newDayNum}
                  onChange={(e) => setNewDayNum(Math.min(daysInMonth, Math.max(1, Number(e.target.value))))}
                  className="w-18 h-8 rounded-lg border border-border bg-card px-2 text-sm tabular-nums font-semibold text-foreground"
                />
              </div>
              <form
                onSubmit={handleSubmit((d) => updateMutation.mutate({ day: newDayNum, body: d }))}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  {PRAYERS.map((p) => (
                    <div key={p} className="space-y-1">
                      <label className="text-sm font-semibold capitalize text-foreground">
                        {p}
                      </label>
                      <Input
                        placeholder="HH:MM"
                        className="text-sm h-9 tabular-nums"
                        {...register(p)}
                      />
                    </div>
                  ))}
                </div>
                {apiError && <p className="text-sm text-red-500">{apiError}</p>}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={isSubmitting}>
                    Save Day {newDayNum}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingDay(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </div>
          )}

          {isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Loading…</p>
          ) : !data?.length ? (
            <p className="p-4 text-sm text-muted-foreground">
              No prayer schedule for {MONTHS[month - 1]} {year}. Use &ldquo;Generate year&rdquo; above, import CSV, or click &ldquo;+ Add / Edit Day&rdquo;.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface/70 text-left">
                    <th className="px-3.5 py-2.5 text-sm font-semibold text-muted-foreground">
                      Day
                    </th>
                    {PRAYERS.map((p) => (
                      <th
                        key={p}
                        className="px-3.5 py-2.5 text-sm font-semibold text-muted-foreground capitalize"
                      >
                        {p}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((day) => {
                    const isToday =
                      year === currentYear && month === currentMonth && day.day === today;
                    const iqama = effectiveIqama(iqamaCfg, dayKey({ year, month, day: day.day }), hijriAdjust);
                    return (
                      <tr
                        key={day.day}
                        className={cn(
                          "border-t border-border hover:bg-muted/40 cursor-pointer transition-colors",
                          isToday && "bg-amber-500/10 font-semibold",
                          editingDay === day.day && "bg-primary/10"
                        )}
                        onClick={() => openEdit(day)}
                      >
                        <td
                          className={cn(
                            "px-3.5 py-2",
                            isToday ? "text-[var(--gold-ink)] font-semibold" : "text-foreground"
                          )}
                        >
                          {day.day}
                        </td>
                        {PRAYERS.map((p) => {
                          const adhan = day[p];
                          const iqCfg = p !== "shuruq" ? iqama[p] : undefined;
                          const iqVal =
                            showIqamah && adhan && p !== "shuruq" && iqama.enabled !== false
                              ? computeIqamah(adhan, iqCfg)
                              : null;
                          return (
                            <td
                              key={p}
                              className={cn(
                                "px-3.5 py-2 tabular-nums text-sm",
                                isToday ? "text-[var(--gold-ink)]" : "text-muted-foreground"
                              )}
                            >
                              <div>{adhan ?? "—"}</div>
                              {iqVal && (
                                <div className="text-[13px] font-sans text-primary font-semibold">
                                  Iq {iqVal}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function PrayerTimesPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [showGenerator, setShowGenerator] = useState(false);
  const [showCopy, setShowCopy] = useState(false);
  const [showFixing, setShowFixing] = useState(false);
  const [showIqamah, setShowIqamah] = useState(true);
  const [pickedMethod, setCalcMethod] = useState<CalcMethod | null>(null);
  const [juristic, setJuristic] = useState<"SHAFI" | "HANAFI">("SHAFI");
  const [sourceMosqueId, setSourceMosqueId] = useState("");
  const [fixScopeMonth, setFixScopeMonth] = useState<string>("all");
  const [fajrMin, setFajrMin] = useState("");
  const [fajrMax, setFajrMax] = useState("");
  const [ishaMin, setIshaMin] = useState("");
  const [ishaMax, setIshaMax] = useState("");
  const [fajrBeforeShuruq, setFajrBeforeShuruq] = useState("");
  const [dhuhrBeforeAsr, setDhuhrBeforeAsr] = useState("");
  const [ishaAfterMaghrib, setIshaAfterMaghrib] = useState("");
  const [bannerMsg, setBannerMsg] = useState("");
  const [bannerErr, setBannerErr] = useState("");

  const { data: mosque } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as MosqueSummary;
    },
    enabled: !!accessToken,
  });

  const { data: platform } = useQuery({
    queryKey: ["platform-global-settings"],
    queryFn: async () => (await api.get("/settings")).data.data as { defaultCalcMethod?: CalcMethod },
    enabled: !!accessToken,
    staleTime: 60_000,
  });
  const calcMethod = pickedMethod ?? platform?.defaultCalcMethod ?? "MWL";

  const { data: yearsList } = useQuery({
    queryKey: ["prayer-years", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/prayer-times/years`);
      return res.data.data as YearRecord[];
    },
    enabled: !!accessToken,
  });

  const { data: allMosques } = useQuery({
    queryKey: ["mosques-for-copy"],
    queryFn: async () => {
      const res = await api.get("/mosques?limit=100");
      return (res.data.data as { id: string; name: string; city?: string }[]).filter(
        (m) => m.id !== id
      );
    },
    enabled: !!accessToken && showCopy,
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/mosques/${id}/prayer-times/generate`, {
        year,
        method: calcMethod,
        juristic,
      });
      return res.data.data as { daysCount: number; method: string };
    },
    onSuccess: (d) => {
      queryClient.invalidateQueries({ queryKey: ["prayer-times", id, year] });
      queryClient.invalidateQueries({ queryKey: ["prayer-years", id] });
      queryClient.invalidateQueries({ queryKey: ["timetable-check", id] });
      setShowGenerator(false);
      setBannerErr("");
      setBannerMsg(
        `Generated ${d.daysCount} daily prayer schedules for ${year} using ${d.method} (${juristic}) and pushed to live TVs!`
      );
      setTimeout(() => setBannerMsg(""), 6000);
    },
    onError: (e: unknown) => setBannerErr(apiErrorMessage(e, "Failed to generate schedule.")),
  });

  const copyMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/mosques/${id}/prayer-times/copy`, {
        sourceMosqueId,
        year,
      });
      return res.data.data as { copiedDays: number };
    },
    onSuccess: (d) => {
      queryClient.invalidateQueries({ queryKey: ["prayer-times", id, year] });
      queryClient.invalidateQueries({ queryKey: ["prayer-years", id] });
      queryClient.invalidateQueries({ queryKey: ["timetable-check", id] });
      setShowCopy(false);
      setBannerErr("");
      setBannerMsg(`Copied ${d.copiedDays} daily prayer rows for ${year} successfully!`);
      setTimeout(() => setBannerMsg(""), 5000);
    },
    onError: (e: unknown) => setBannerErr(apiErrorMessage(e, "Failed to copy schedule.")),
  });

  const fixingMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        year,
        ...(fixScopeMonth !== "all" ? { month: Number(fixScopeMonth) } : {}),
        rules: {
          clamps: {
            ...(fajrMin || fajrMax ? { fajr: { min: fajrMin || undefined, max: fajrMax || undefined } } : {}),
            ...(ishaMin || ishaMax ? { isha: { min: ishaMin || undefined, max: ishaMax || undefined } } : {}),
          },
          fajrBeforeShuruqMins: fajrBeforeShuruq ? Number(fajrBeforeShuruq) : null,
          dhuhrBeforeAsrMins: dhuhrBeforeAsr ? Number(dhuhrBeforeAsr) : null,
          ishaAfterMaghribMins: ishaAfterMaghrib ? Number(ishaAfterMaghrib) : null,
        },
      };
      const res = await api.patch(`/mosques/${id}/prayer-times/fixing`, payload);
      return res.data.data as { updatedDays: number; month: number | null };
    },
    onSuccess: (d) => {
      queryClient.invalidateQueries({ queryKey: ["prayer-times", id, year] });
      setShowFixing(false);
      setBannerErr("");
      setBannerMsg(
        `Applied fixing & clamp rules across ${d.updatedDays} prayer day(s) in ${
          d.month ? MONTHS[d.month - 1] : year
        } and pushed to live TVs!`
      );
      setTimeout(() => setBannerMsg(""), 6000);
    },
    onError: (e: unknown) => setBannerErr(apiErrorMessage(e, "Failed to apply fixing rules.")),
  });

  const yearChoices = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2];
  const savedYearSet = new Set((yearsList ?? []).map((y) => y.year));

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header & Year Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle
          icon="alarm"
          title={`Prayer timetable ${year}`}
          description="Generate, import or edit the adhan times for each day."
          back={{ href: `/dashboard/mosques/${id}`, label: mosque?.name ?? "Mosque" }}
        />

        <div className="flex items-center gap-1.5 rounded-xl bg-surface p-1 border border-border">
          {yearChoices.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setYear(y)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5",
                year === y
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {y}
              {savedYearSet.has(y) && (
                <span
                  className={cn(
                    "w-1.5 h-1.5 rounded-full",
                    year === y ? "bg-primary-foreground" : "bg-emerald-500"
                  )}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      <TimetableNotices mosqueId={id} />

      {/* Power Toolbar */}
      <div className="sanctuary-card rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setShowGenerator(!showGenerator);
            setShowCopy(false);
            setShowFixing(false);
          }}
          className="gap-1.5"
        >
          <Wand2 size={14} /> Generate year
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setShowFixing(!showFixing);
            setShowGenerator(false);
            setShowCopy(false);
          }}
          className="gap-1.5"
        >
          <SlidersHorizontal size={14} /> Adjust times
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setShowCopy(!showCopy);
            setShowGenerator(false);
            setShowFixing(false);
          }}
          className="gap-1.5"
        >
          <Copy size={14} /> Copy from a mosque
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => downloadExportCsv(id, year)}
          className="gap-1.5"
        >
          <Download size={14} /> Export {year} CSV
        </Button>

        <button
          type="button"
          onClick={() => setShowIqamah((v) => !v)}
          className={cn(
            "ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer",
            showIqamah
              ? "bg-primary/12 text-primary border-primary/25"
              : "bg-surface text-muted-foreground border-border"
          )}
        >
          <Sparkles size={13} />
          Iqamah Preview: {showIqamah ? "On" : "Off"}
        </button>
      </div>

      {bannerMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
          {bannerMsg}
        </div>
      )}
      {bannerErr && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-400">
          {bannerErr}
        </div>
      )}

      {/* Astronomical 365-Day Generator Panel */}
      {showGenerator && (
        <div className="sanctuary-card rounded-2xl p-5 border-primary/30 space-y-4">
          <div className="flex items-center gap-2">
            <Wand2 size={17} className="text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              Generate {year} from the mosque&apos;s location
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Computes daily Fajr, Shuruq, Dhuhr, Asr, Maghrib &amp; Isha using your mosque&apos;s
            coordinates and automatic per-day DST timezone offsets (
            <strong className="text-foreground">{mosque?.timezone ?? "UTC"}</strong>). Replaces any
            existing {year} rows.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="text-sm font-semibold text-muted-foreground">
                Calculation Convention
              </label>
              <select
                value={calcMethod}
                onChange={(e) => setCalcMethod(e.target.value as CalcMethod)}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                {CALC_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold text-muted-foreground">Asr Juristic School</label>
              <select
                value={juristic}
                onChange={(e) => setJuristic(e.target.value as "SHAFI" | "HANAFI")}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="SHAFI">Standard (Shafi / Maliki / Hanbali)</option>
                <option value="HANAFI">Hanafi (2x shadow)</option>
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="gap-1.5"
            >
              <Sparkles size={14} />
              {generateMutation.isPending ? "Calculating 365 days…" : `Generate Full ${year} Timetable`}
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowGenerator(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Fixing & High-Latitude Clamp Rules Studio (SRS FR-3.6) */}
      {showFixing && (
        <div className="sanctuary-card rounded-2xl p-5 border-primary/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-[var(--gold-ink)]" />
              <h2 className="text-sm font-semibold text-foreground">
                Fixing Times, Floor/Ceiling Clamps &amp; Relative Offsets ({year})
              </h2>
            </div>
            <select
              value={fixScopeMonth}
              onChange={(e) => setFixScopeMonth(e.target.value)}
              aria-label="Scope for fixing rules"
              className="h-9 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm font-semibold text-foreground"
            >
              <option value="all">Apply to Full Year ({year})</option>
              {MONTHS.map((mName, idx) => (
                <option key={mName} value={String(idx + 1)}>
                  Only {mName} {year}
                </option>
              ))}
            </select>
          </div>

          <p className="text-sm text-muted-foreground">
            Clamp Fajr or Isha to seasonal floor/ceiling times, or anchor them relative to Shuruq /
            Maghrib for high-latitude summer nights.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Fajr Not Earlier Than
              </label>
              <Input
                type="time"
                value={fajrMin}
                onChange={(e) => setFajrMin(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Fajr Not Later Than
              </label>
              <Input
                type="time"
                value={fajrMax}
                onChange={(e) => setFajrMax(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Isha Not Earlier Than
              </label>
              <Input
                type="time"
                value={ishaMin}
                onChange={(e) => setIshaMin(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Isha Not Later Than
              </label>
              <Input
                type="time"
                value={ishaMax}
                onChange={(e) => setIshaMax(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Fajr X Min Before Shuruq
              </label>
              <Input
                type="number"
                min={0}
                max={240}
                placeholder="e.g. 90"
                value={fajrBeforeShuruq}
                onChange={(e) => setFajrBeforeShuruq(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Dhuhr X Min Before Asr
              </label>
              <Input
                type="number"
                min={0}
                max={360}
                placeholder="Optional"
                value={dhuhrBeforeAsr}
                onChange={(e) => setDhuhrBeforeAsr(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-muted-foreground">
                Isha X Min After Maghrib
              </label>
              <Input
                type="number"
                min={0}
                max={240}
                placeholder="e.g. 90"
                value={ishaAfterMaghrib}
                onChange={(e) => setIshaAfterMaghrib(e.target.value)}
                className="mt-1 h-10 tabular-nums"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              disabled={fixingMutation.isPending}
              onClick={() => fixingMutation.mutate()}
              className="gap-1.5"
            >
              <SlidersHorizontal size={14} />
              {fixingMutation.isPending ? "Applying rules…" : "Save & Apply Fixing Rules"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowFixing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Copy Schedule From Another Mosque */}
      {showCopy && (
        <div className="sanctuary-card rounded-2xl p-5 border-primary/30 space-y-4">
          <div className="flex items-center gap-2">
            <Copy size={17} className="text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              Copy {year} Timetable From Another Mosque
            </h2>
          </div>

          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[240px]">
              <label className="text-sm font-semibold text-muted-foreground">Source Mosque</label>
              <select
                value={sourceMosqueId}
                onChange={(e) => setSourceMosqueId(e.target.value)}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="">Select a mosque…</option>
                {(allMosques ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.city ? `(${m.city})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              disabled={!sourceMosqueId || copyMutation.isPending}
              onClick={() => copyMutation.mutate()}
            >
              {copyMutation.isPending ? "Copying…" : "Copy Timetable"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowCopy(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* 12 Month Accordions */}
      <div className="space-y-2.5">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
          <MonthTable
            key={`${year}-${month}`}
            mosqueId={id}
            year={year}
            month={month}
            accessToken={accessToken}
            showIqamah={showIqamah}
            iqamaCfg={mosque?.config?.iqama}
            hijriAdjust={Number(mosque?.config?.regional?.hijriAdjust) || 0}
          />
        ))}
      </div>
    </div>
  );
}
