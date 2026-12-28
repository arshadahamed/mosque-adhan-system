"use client";

import { use, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Moon,
  Palette,
  Play,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Tv,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  addMinutes,
  applyAdhanOffset,
  resolveIqamahDetail,
  type RawIqamahValue,
} from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle, ToggleField } from "@/components/ui/toggle";
import { AccordionSection } from "@/components/ui/accordion";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { playSanctuaryChime } from "@/lib/sanctuary-chime";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

// ── Constants ─────────────────────────────────────────────────────────────────

const TIMEZONES = [
  "Africa/Abidjan",
  "Africa/Cairo",
  "Africa/Casablanca",
  "Africa/Nairobi",
  "Africa/Tunis",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Asia/Colombo",
  "Asia/Dhaka",
  "Asia/Dubai",
  "Asia/Jakarta",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Kuala_Lumpur",
  "Asia/Riyadh",
  "Asia/Singapore",
  "Asia/Tehran",
  "Asia/Tokyo",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/Istanbul",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Rome",
  "Pacific/Auckland",
  "UTC",
];

const DST_OPTIONS = [
  { value: "auto", label: "Auto (Depends on timezone)" },
  { value: "yes", label: "Yes (Always active)" },
  { value: "no", label: "No (Disabled)" },
];

const HIJRI_ADJUSTMENTS = [-2, -1, 0, 1, 2];

const CALC_SOURCES = [
  "Calendar (prayer times filled in for the whole year)",
  "Calculation (automatic calculation)",
  "Fixed (same times every day)",
];

const ATHAN_SOURCES = [
  "Default",
  "Mecca — Sheikh Ali Ahmed Molla",
  "Medina — Sheikh Ali Nufais",
  "Al-Azhar — Sheikh Fares Abbad",
  "Tunis — National Radio",
  "Cairo — Sheikh Mahmoud Ali Al-Banna",
  "None (silent)",
];

const IQAMA_SOUNDS = ["Samover", "Takbir", "Gentle Chime", "None (silent)"];

const PRAYERS_5 = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
const PRAYERS_6 = ["fajr", "shuruq", "dhuhr", "asr", "maghrib", "isha"] as const;
type Prayer5 = (typeof PRAYERS_5)[number];
type Prayer6 = (typeof PRAYERS_6)[number];

interface IqamahRuleState {
  mode: "delay" | "fixed" | "none";
  delayMins: number;
  fixedTime: string;
}

const THEMES = [
  { id: "default", label: "Andalusian Emerald", swatch: "from-[#061c15] via-[#0d3b2c] to-[#d4af55]" },
  { id: "green", label: "Emerald Sanctuary", swatch: "from-[#031d16] via-[#064e3b] to-[#10b981]" },
  { id: "blue", label: "Midnight Dome", swatch: "from-[#060f24] via-[#102a5c] to-[#38bdf8]" },
  { id: "gold", label: "Warm Mihrab", swatch: "from-[#1c1305] via-[#4d330c] to-[#f2c96b]" },
  { id: "dark", label: "Obsidian Night", swatch: "from-[#07090a] via-[#171c1b] to-[#10b981]" },
  { id: "minimal", label: "Nordic Slate", swatch: "from-[#09101c] via-[#18263b] to-[#38bdf8]" },
  { id: "classic", label: "Classic Gold", swatch: "from-[#141006] via-[#362409] to-[#eab308]" },
  { id: "light", label: "Daylight Ivory (Light)", swatch: "from-[#faf6ee] via-[#e9e0cc] to-[#0b6e4f]" },
];

const WALLPAPERS = [
  { id: "void", label: "Andalusian Void", bg: "linear-gradient(135deg,#071b14,#040907)" },
  { id: "green", label: "Forest Emerald", bg: "linear-gradient(135deg,#083d27,#03170e)" },
  { id: "blue", label: "Night Blue", bg: "linear-gradient(135deg,#0a1f40,#1a3a5c)" },
  { id: "dark-purple", label: "Deep Purple", bg: "linear-gradient(135deg,#1a0533,#3d0066)" },
  { id: "cosmic", label: "Cosmic", bg: "linear-gradient(135deg,#08081e,#22114a)" },
  { id: "teal", label: "Teal Lagoon", bg: "linear-gradient(135deg,#063b42,#0c6b75)" },
  { id: "charcoal", label: "Charcoal", bg: "linear-gradient(135deg,#181a1c,#2d3035)" },
  { id: "amber", label: "Amber Night", bg: "linear-gradient(135deg,#261202,#522907)" },
  { id: "dawn", label: "Fajr Dawn", bg: "linear-gradient(135deg,#140f24,#43203d)" },
  { id: "deep-sea", label: "Deep Sea", bg: "linear-gradient(135deg,#03152e,#083561)" },
  { id: "mosque", label: "Warm Stone", bg: "linear-gradient(135deg,#2c1810,#5c3a2a)" },
  { id: "night", label: "Night Sky", bg: "linear-gradient(135deg,#070a17,#141d42)" },
];

const PHOTO_WALLPAPERS = [
  { label: "None (Use Gradient)", url: "" },
  { label: "Prayer Hall TV Sanctuary", url: "/images/hero-mosque-display.jpg" },
  { label: "Andalusian Courtyard", url: "/images/mosque-courtyard.jpg" },
  { label: "Sunlit Stone Mihrab", url: "/images/auth-sanctuary.jpg" },
];

const SIMULATOR_MODES = [
  { id: "", label: "Normal Live Board", desc: "Regular live prayer times, clock & celestial arc" },
  { id: "adhan", label: "Test Adhan Screen", desc: "Full Adhan Calling overlay & Mu'adhin preset" },
  { id: "iqamah", label: "Test Iqamah Ring", desc: "60-tick glowing Iqamah countdown screen" },
  { id: "silence", label: "Test Silence Phone", desc: "Phone silence reminder at Iqamah time" },
  { id: "blackscreen", label: "Test Black Screen", desc: "Low-glare dark screen during congregation" },
  { id: "dhikr", label: "Test Post-Prayer Dhikr", desc: "Arabic & English invocations after Salah" },
  { id: "jumua", label: "Test Jumu'ah Screen", desc: "Friday Khutbah block / reminder screen" },
  { id: "ramadan", label: "Test Ramadan Mode", desc: "Ramadan Mubarak badge, Imsak, Iftar & Fasting duration" },
  { id: "eid", label: "Test Eid al-Fitr", desc: "Royal Emerald Eid al-Fitr Special Display" },
  { id: "eid-adha", label: "Test Eid al-Adha", desc: "Imperial Gold Eid al-Adha Special Display" },
  { id: "announcement", label: "Test Photo/Video Notice", desc: "Full-screen Photo/Video Announcement with clear details" },
] as const;

const EID_SCREEN_MODES = [
  {
    id: "auto" as const,
    label: "Auto on Eid Day",
    desc: "Activates automatically on 1 Shawwal & 10 Dhul Hijjah",
  },
  {
    id: "force_fitr" as const,
    label: "Force Eid al-Fitr",
    desc: "Show Eid al-Fitr screen on main TV immediately",
  },
  {
    id: "force_adha" as const,
    label: "Force Eid al-Adha",
    desc: "Show Eid al-Adha screen on main TV immediately",
  },
  {
    id: "off" as const,
    label: "Off (Manual Link Only)",
    desc: "Only open via dedicated /eid URL",
  },
];

type ConfigTab = "all" | "horology" | "athan-iqama" | "rituals" | "display";

type ConfigSectionMap = Record<string, Record<string, unknown>>;

interface WidgetPreview {
  mosque: { slug: string; name: string; timezone?: string };
  today: {
    fajr: string;
    shuruq: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  } | null;
}

function parseInitialIqamahRule(raw: unknown, defaultDelay: number): IqamahRuleState {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { mode: "delay", delayMins: raw, fixedTime: "13:00" };
  }
  if (raw && typeof raw === "object") {
    const obj = raw as { mode?: string; value?: number | string };
    if (obj.mode === "fixed" && typeof obj.value === "string") {
      return { mode: "fixed", delayMins: defaultDelay, fixedTime: obj.value || "13:00" };
    }
    if (obj.mode === "none") {
      return { mode: "none", delayMins: defaultDelay, fixedTime: "13:00" };
    }
    const num = typeof obj.value === "number" ? obj.value : Number(obj.value ?? defaultDelay);
    return {
      mode: "delay",
      delayMins: Number.isFinite(num) ? num : defaultDelay,
      fixedTime: "13:00",
    };
  }
  return { mode: "delay", delayMins: defaultDelay, fixedTime: "13:00" };
}

function toSerializedIqamah(rule: IqamahRuleState): { mode: "delay" | "fixed" | "none"; value?: number | string } {
  if (rule.mode === "none") return { mode: "none" };
  if (rule.mode === "fixed") return { mode: "fixed", value: rule.fixedTime || "13:00" };
  return { mode: "delay", value: Math.max(0, Math.round(rule.delayMins)) };
}

// ── Page Wrapper ──────────────────────────────────────────────────────────────

export default function MosqueConfigPage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const [importGen, setImportGen] = useState(0);

  const { data: rawConfig, isLoading } = useQuery({
    queryKey: ["mosque-config", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/config`);
      return (res.data.data ?? {}) as ConfigSectionMap;
    },
    enabled: !!accessToken,
  });

  const { data: widgetPreview } = useQuery({
    queryKey: ["mosque-widget-config", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}/widget`);
      return res.data.data as WidgetPreview;
    },
    enabled: !!accessToken,
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground p-6">Loading sanctuary configuration…</p>;
  }

  return (
    <MosqueConfigStudio
      key={rawConfig ? `loaded-${importGen}` : "init"}
      id={id}
      rawConfig={rawConfig ?? {}}
      widgetPreview={widgetPreview ?? null}
      onConfigImported={() => setImportGen((g) => g + 1)}
    />
  );
}

// ── Main Enhanced Configuration Studio ────────────────────────────────────────

const IMPORTABLE_SECTIONS = [
  "regional",
  "calculation",
  "offsets",
  "athan",
  "iqama",
  "jumua",
  "durations",
  "content",
  "display",
  "eid",
] as const;

function MosqueConfigStudio({
  id,
  rawConfig,
  widgetPreview,
  onConfigImported,
}: {
  id: string;
  rawConfig: ConfigSectionMap;
  widgetPreview: WidgetPreview | null;
  onConfigImported: () => void;
}) {
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const importFileRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ConfigTab>("all");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");

  // Interactive Live Verifier Simulator state
  const [showSimulator, setShowSimulator] = useState(false);
  const [simMode, setSimMode] = useState<string>("");
  const [simReloadKey, setSimReloadKey] = useState(0);

  // Copy Schedule from Another Mosque state
  const [sourceMosqueId, setSourceMosqueId] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");

  const { data: otherMosques } = useQuery({
    queryKey: ["mosques-copy-config"],
    queryFn: async () => {
      const res = await api.get("/mosques?limit=100");
      return (res.data.data as { id: string; name: string; city?: string }[]).filter(
        (m) => m.id !== id
      );
    },
    enabled: !!accessToken,
  });

  const cfg = (section: string) => (rawConfig[section] ?? {}) as Record<string, unknown>;
  const r = cfg("regional");
  const c = cfg("calculation");
  const off = cfg("offsets");
  const a = cfg("athan");
  const iq = cfg("iqama");
  const j = cfg("jumua");
  const d = cfg("durations");
  const ct = cfg("content");
  const dp = cfg("display");
  const e = cfg("eid");

  // ── 1. Regional ─────────────────────────────────────────────────────────────
  const [timezone, setTimezone] = useState<string>(
    (r.timezone as string) ?? widgetPreview?.mosque.timezone ?? "UTC"
  );
  const [dst, setDst] = useState<string>((r.dst as string) ?? "auto");
  const [hijriAdjust, setHijriAdjust] = useState<number>(Number(r.hijriAdjust ?? 0));
  const [timeFormat, setTimeFormat] = useState<"24" | "12">(
    r.timeFormat === "24" ? "24" : "12"
  );
  const [tempUnit, setTempUnit] = useState<"C" | "F">(r.tempUnit === "F" ? "F" : "C");

  // ── 2. Calculation & Adhan Manual Offsets (±min) ────────────────────────────
  const [calcSource, setCalcSource] = useState<string>((c.source as string) ?? CALC_SOURCES[0]);
  const [offsets, setOffsets] = useState<Record<Prayer6, number>>({
    fajr: Number(off.fajr ?? 0),
    shuruq: Number(off.shuruq ?? 0),
    dhuhr: Number(off.dhuhr ?? 0),
    asr: Number(off.asr ?? 0),
    maghrib: Number(off.maghrib ?? 0),
    isha: Number(off.isha ?? 0),
  });

  // ── 3. Al-Athan ─────────────────────────────────────────────────────────────
  const [athanSource, setAthanSource] = useState<string>((a.source as string) ?? ATHAN_SOURCES[0]);
  const [athanDuration, setAthanDuration] = useState<number>(Number(a.duration ?? 3));
  const [preAdhanMins, setPreAdhanMins] = useState<number>(Number(a.preAdhanMins ?? 10));
  const [athanEnabled, setAthanEnabled] = useState<Record<Prayer5, boolean>>({
    fajr: a.fajrEnabled !== false,
    dhuhr: a.dhuhrEnabled !== false,
    asr: a.asrEnabled !== false,
    maghrib: a.maghribEnabled !== false,
    isha: a.ishaEnabled !== false,
  });

  // ── 4. Iqamah (Delay OR Fixed Time OR Disabled per Prayer!) ─────────────────
  const [iqamaEnabled, setIqamaEnabled] = useState<boolean>(iq.enabled !== false);
  const [iqamaSound, setIqamaSound] = useState<string>((iq.sound as string) ?? IQAMA_SOUNDS[0]);
  const [iqamaCountdown, setIqamaCountdown] = useState<boolean>(iq.countdown !== false);
  const [iqamaDisplaySecs, setIqamaDisplaySecs] = useState<number>(Number(iq.displaySecs ?? 15));
  const [iqamaAlways24h, setIqamaAlways24h] = useState<boolean>(Boolean(iq.always24h ?? false));
  const [iqamaRules, setIqamaRules] = useState<Record<Prayer5, IqamahRuleState>>({
    fajr: parseInitialIqamahRule(iq.fajr, 20),
    dhuhr: parseInitialIqamahRule(iq.dhuhr, 15),
    asr: parseInitialIqamahRule(iq.asr, 15),
    maghrib: parseInitialIqamahRule(iq.maghrib, 5),
    isha: parseInitialIqamahRule(iq.isha, 15),
  });
  const [iqamaLight, setIqamaLight] = useState<Record<Prayer5, number>>({
    fajr: Number(iq.lightFajr ?? 0),
    dhuhr: Number(iq.lightDhuhr ?? 0),
    asr: Number(iq.lightAsr ?? 0),
    maghrib: Number(iq.lightMaghrib ?? 0),
    isha: Number(iq.lightIsha ?? 0),
  });

  // ── 5. Jumu'ah ──────────────────────────────────────────────────────────────
  const [jumuaEnabled, setJumuaEnabled] = useState<boolean>(j.enabled !== false);
  const [jumuaTime1, setJumuaTime1] = useState<string>((j.time1 as string) ?? "12:30");
  const [jumuaTime2, setJumuaTime2] = useState<string>((j.time2 as string) ?? "");
  const [jumuaTime3, setJumuaTime3] = useState<string>((j.time3 as string) ?? "");
  const [jumuaSummerTime, setJumuaSummerTime] = useState<boolean>(Boolean(j.summerTime ?? false));
  const [jumuaReminder, setJumuaReminder] = useState<boolean>(Boolean(j.reminder ?? true));
  const [jumuaBlockScreen, setJumuaBlockScreen] = useState<boolean>(j.blockScreen !== false);
  const [jumuaDuration, setJumuaDuration] = useState<number>(Number(j.duration ?? 35));

  // ── 6. Black Screen & Estimated Prayer Durations (healthy non-zero defaults) ─
  const [dispBlackScreen, setDispBlackScreen] = useState<boolean>(dp.blackScreen !== false);
  const [durations, setDurations] = useState<Record<Prayer5, number>>({
    fajr: Number(d.fajr ?? 15),
    dhuhr: Number(d.dhuhr ?? 12),
    asr: Number(d.asr ?? 12),
    maghrib: Number(d.maghrib ?? 10),
    isha: Number(d.isha ?? 15),
  });

  // ── 7. Invocations, Post-Prayer Dhikr & Hadiths ─────────────────────────────
  const [closeAfterAthan, setCloseAfterAthan] = useState<boolean>(ct.closeAfterAthan !== false);
  const [invocationsAfterSunnah, setInvocationsAfterSunnah] = useState<boolean>(
    ct.invocationsAfterSunnah !== false
  );
  const [dhikrDurationMins, setDhikrDurationMins] = useState<number>(
    Number(ct.dhikrDurationMins ?? 5)
  );
  const [randomHadith, setRandomHadith] = useState<boolean>(ct.randomHadith !== false);

  // ── 8. Display & Themes ─────────────────────────────────────────────────────
  const [dispCityName, setDispCityName] = useState<boolean>(dp.cityName !== false);
  const [dispLogo, setDispLogo] = useState<boolean>(dp.logo !== false);
  const [dispFooter, setDispFooter] = useState<boolean>(dp.footer !== false);
  const [dispPrayersOnScreen, setDispPrayersOnScreen] = useState<boolean>(
    dp.prayersOnScreen !== false
  );
  const [dispSallahInyabi, setDispSallahInyabi] = useState<boolean>(
    Boolean(dp.sallahInyabi ?? false)
  );
  const [dispHijriDate, setDispHijriDate] = useState<boolean>(dp.hijriDate !== false);
  const [dispTemperature, setDispTemperature] = useState<boolean>(dp.temperature !== false);
  const [selectedTheme, setSelectedTheme] = useState<string>((dp.theme as string) ?? "default");
  const [selectedWallpaper, setSelectedWallpaper] = useState<string>(
    (dp.wallpaper as string) ?? "void"
  );
  const [bgImageUrl, setBgImageUrl] = useState<string>((dp.bgImageUrl as string) ?? "");
  const [bgColor, setBgColor] = useState<string>((dp.bgColor as string) ?? "");

  // ── 9. Eid Special Display & Ramadan ────────────────────────────────────────
  const [eidScreenMode, setEidScreenMode] = useState<"auto" | "force_fitr" | "force_adha" | "off">(
    e.screenMode === "force_fitr" || e.screenMode === "force_adha" || e.screenMode === "off"
      ? e.screenMode
      : "auto"
  );
  const [eidTime1, setEidTime1] = useState<string>((e.time1 as string) ?? "");
  const [eidTime2, setEidTime2] = useState<string>((e.time2 as string) ?? "");
  const [eidTime3, setEidTime3] = useState<string>((e.time3 as string) ?? "");
  const [eidImam1, setEidImam1] = useState<string>((e.imam1 as string) ?? "");
  const [eidImam2, setEidImam2] = useState<string>((e.imam2 as string) ?? "");
  const [eidImam3, setEidImam3] = useState<string>((e.imam3 as string) ?? "");
  const [eidLocation1, setEidLocation1] = useState<string>((e.location1 as string) ?? "");
  const [eidLocation2, setEidLocation2] = useState<string>((e.location2 as string) ?? "");
  const [eidLocation3, setEidLocation3] = useState<string>((e.location3 as string) ?? "");
  const [fitranaAmount, setFitranaAmount] = useState<string>((e.fitranaAmount as string) ?? "");
  const [qurbaniNote, setQurbaniNote] = useState<string>((e.qurbaniNote as string) ?? "");
  const [eidVenueNote, setEidVenueNote] = useState<string>((e.venueNote as string) ?? "");
  const [imsak, setImsak] = useState<number>(Number(e.imsak ?? 10));
  const [taraweehTime, setTaraweehTime] = useState<string>((e.taraweehTime as string) ?? "");

  // ── Copy Schedule Mutation ──────────────────────────────────────────────────
  const copyScheduleMutation = useMutation({
    mutationFn: async () => {
      const year = new Date().getFullYear();
      const res = await api.post(`/mosques/${id}/prayer-times/copy`, {
        sourceMosqueId,
        year,
      });
      return res.data.data as { dayCount: number; year: number };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["mosque-widget-config", id] });
      setCopyFeedback(`Copied ${res.dayCount} daily prayer schedules for ${res.year}!`);
      setTimeout(() => setCopyFeedback(""), 5000);
    },
    onError: () => {
      setCopyFeedback("Could not copy schedule — ensure the source mosque has a timetable for this year.");
    },
  });

  // ── Save ALL 10 Configuration Sections & Push Live to Kiosks ────────────────
  const patchSection = async (section: string, body: Record<string, unknown>) => {
    await api.patch(`/mosques/${id}/config/${section}`, body);
  };

  const handleSave = async () => {
    setSaveStatus("saving");
    setSaveError("");
    try {
      const jumuaTimesArr = [jumuaTime1, jumuaTime2, jumuaTime3].filter((t) => Boolean(t?.trim()));

      await Promise.all([
        patchSection("regional", { timezone, dst, hijriAdjust, timeFormat, tempUnit }),
        patchSection("calculation", { source: calcSource }),
        patchSection("offsets", offsets),
        patchSection("athan", {
          source: athanSource,
          duration: athanDuration,
          preAdhanMins,
          fajrEnabled: athanEnabled.fajr,
          dhuhrEnabled: athanEnabled.dhuhr,
          asrEnabled: athanEnabled.asr,
          maghribEnabled: athanEnabled.maghrib,
          ishaEnabled: athanEnabled.isha,
        }),
        patchSection("iqama", {
          enabled: iqamaEnabled,
          sound: iqamaSound,
          countdown: iqamaCountdown,
          displaySecs: iqamaDisplaySecs,
          always24h: iqamaAlways24h,
          fajr: toSerializedIqamah(iqamaRules.fajr),
          dhuhr: toSerializedIqamah(iqamaRules.dhuhr),
          asr: toSerializedIqamah(iqamaRules.asr),
          maghrib: toSerializedIqamah(iqamaRules.maghrib),
          isha: toSerializedIqamah(iqamaRules.isha),
          lightFajr: iqamaLight.fajr,
          lightDhuhr: iqamaLight.dhuhr,
          lightAsr: iqamaLight.asr,
          lightMaghrib: iqamaLight.maghrib,
          lightIsha: iqamaLight.isha,
        }),
        patchSection("jumua", {
          enabled: jumuaEnabled,
          time1: jumuaTime1,
          time2: jumuaTime2,
          time3: jumuaTime3,
          times: jumuaTimesArr,
          summerTime: jumuaSummerTime,
          reminder: jumuaReminder,
          blockScreen: jumuaBlockScreen,
          duration: jumuaDuration,
        }),
        patchSection("durations", durations),
        patchSection("content", {
          ...ct,
          closeAfterAthan,
          invocationsAfterSunnah,
          dhikrDurationMins,
          randomHadith,
        }),
        patchSection("display", {
          cityName: dispCityName,
          logo: dispLogo,
          footer: dispFooter,
          prayersOnScreen: dispPrayersOnScreen,
          sallahInyabi: dispSallahInyabi,
          blackScreen: dispBlackScreen,
          hijriDate: dispHijriDate,
          temperature: dispTemperature,
          theme: selectedTheme,
          wallpaper: selectedWallpaper,
          bgImageUrl,
          bgColor,
        }),
        patchSection("eid", {
          screenMode: eidScreenMode,
          time1: eidTime1,
          time2: eidTime2,
          time3: eidTime3,
          imam1: eidImam1,
          imam2: eidImam2,
          imam3: eidImam3,
          location1: eidLocation1,
          location2: eidLocation2,
          location3: eidLocation3,
          fitranaAmount,
          qurbaniNote,
          venueNote: eidVenueNote,
          imsak,
          taraweehTime,
        }),
      ]);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mosque-config", id] }),
        queryClient.invalidateQueries({ queryKey: ["mosque", id] }),
        queryClient.invalidateQueries({ queryKey: ["mosque-widget-hub", id] }),
        queryClient.invalidateQueries({ queryKey: ["mosque-widget-config", id] }),
      ]);

      setSimReloadKey((k) => k + 1);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3500);
    } catch (err: unknown) {
      setSaveStatus("error");
      const msg =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
          ?.error?.message === "string"
          ? (err as { response: { data: { error: { message: string } } } }).response.data.error
              .message
          : "Save failed. Please try again.";
      setSaveError(msg);
    }
  };

  // ── Live Computed Impact Matrix (Verifies Adhan, Offsets, Iqamah & Black Screen) ─
  const baseToday = widgetPreview?.today ?? {
    fajr: "05:05",
    shuruq: "06:22",
    dhuhr: "12:15",
    asr: "15:35",
    maghrib: "18:18",
    isha: "19:35",
  };
  const hasRealSchedule = Boolean(widgetPreview?.today);

  const computedPreviewRows = PRAYERS_5.map((p) => {
    const baseAdhan = baseToday[p];
    const effectiveAdhan = applyAdhanOffset(baseAdhan, offsets[p]);
    const serialized = toSerializedIqamah(iqamaRules[p]) as RawIqamahValue;
    const iqDetail = resolveIqamahDetail(effectiveAdhan, iqamaEnabled, serialized);
    const durMins = durations[p];
    const blackStart = iqDetail.iqamaTime;
    const blackEnd = durMins > 0 ? addMinutes(blackStart, durMins) : null;
    return {
      key: p,
      baseAdhan,
      offset: offsets[p],
      effectiveAdhan,
      athanActive: athanEnabled[p] && athanDuration > 0,
      iqamaTime: iqDetail.hasIqamah ? iqDetail.iqamaTime : "—",
      iqamaTag: iqDetail.iqamaTag || (iqamaEnabled ? "OFF" : "DISABLED"),
      blackWindow:
        dispBlackScreen && blackEnd ? `${blackStart} → ${blackEnd} (${durMins}m)` : "Disabled",
      blackZeroWarning: dispBlackScreen && durMins === 0,
    };
  });

  const anyZeroDurationWarning = dispBlackScreen && PRAYERS_5.some((p) => durations[p] === 0);
  const eidSessionsCount = [eidTime1, eidTime2, eidTime3].filter((t) => Boolean(t?.trim())).length;
  const slug = widgetPreview?.mosque.slug;
  const simIframeUrl = slug
    ? `/mosques/${slug}${simMode ? `?simulate=${simMode}` : ""}`
    : "";

  const applyIqamahPreset = (preset: "standard" | "fast-maghrib" | "fixed-dhuhr") => {
    setIqamaEnabled(true);
    if (preset === "standard") {
      setIqamaRules({
        fajr: { mode: "delay", delayMins: 20, fixedTime: "05:30" },
        dhuhr: { mode: "delay", delayMins: 15, fixedTime: "13:00" },
        asr: { mode: "delay", delayMins: 15, fixedTime: "16:00" },
        maghrib: { mode: "delay", delayMins: 10, fixedTime: "18:30" },
        isha: { mode: "delay", delayMins: 15, fixedTime: "20:00" },
      });
    } else if (preset === "fast-maghrib") {
      setIqamaRules({
        fajr: { mode: "delay", delayMins: 25, fixedTime: "05:30" },
        dhuhr: { mode: "delay", delayMins: 15, fixedTime: "13:00" },
        asr: { mode: "delay", delayMins: 15, fixedTime: "16:00" },
        maghrib: { mode: "delay", delayMins: 5, fixedTime: "18:25" },
        isha: { mode: "delay", delayMins: 15, fixedTime: "20:00" },
      });
    } else {
      setIqamaRules({
        fajr: { mode: "delay", delayMins: 20, fixedTime: "05:30" },
        dhuhr: { mode: "fixed", delayMins: 15, fixedTime: "13:15" },
        asr: { mode: "delay", delayMins: 15, fixedTime: "16:00" },
        maghrib: { mode: "delay", delayMins: 5, fixedTime: "18:25" },
        isha: { mode: "fixed", delayMins: 15, fixedTime: "20:00" },
      });
    }
  };

  const showSection = (group: ConfigTab) => activeTab === "all" || activeTab === group;

  const handleExportJson = () => {
    const jumuaTimesArr = [jumuaTime1, jumuaTime2, jumuaTime3].filter((t) => Boolean(t?.trim()));
    const snapshot = {
      exportedAt: new Date().toISOString(),
      mosque: widgetPreview?.mosque.name ?? id,
      sections: {
        regional: { timezone, dst, hijriAdjust, timeFormat, tempUnit },
        calculation: { source: calcSource },
        offsets,
        athan: {
          source: athanSource,
          duration: athanDuration,
          preAdhanMins,
          fajrEnabled: athanEnabled.fajr,
          dhuhrEnabled: athanEnabled.dhuhr,
          asrEnabled: athanEnabled.asr,
          maghribEnabled: athanEnabled.maghrib,
          ishaEnabled: athanEnabled.isha,
        },
        iqama: {
          enabled: iqamaEnabled,
          sound: iqamaSound,
          countdown: iqamaCountdown,
          displaySecs: iqamaDisplaySecs,
          always24h: iqamaAlways24h,
          fajr: toSerializedIqamah(iqamaRules.fajr),
          dhuhr: toSerializedIqamah(iqamaRules.dhuhr),
          asr: toSerializedIqamah(iqamaRules.asr),
          maghrib: toSerializedIqamah(iqamaRules.maghrib),
          isha: toSerializedIqamah(iqamaRules.isha),
          lightFajr: iqamaLight.fajr,
          lightDhuhr: iqamaLight.dhuhr,
          lightAsr: iqamaLight.asr,
          lightMaghrib: iqamaLight.maghrib,
          lightIsha: iqamaLight.isha,
        },
        jumua: {
          enabled: jumuaEnabled,
          time1: jumuaTime1,
          time2: jumuaTime2,
          time3: jumuaTime3,
          times: jumuaTimesArr,
          summerTime: jumuaSummerTime,
          reminder: jumuaReminder,
          blockScreen: jumuaBlockScreen,
          duration: jumuaDuration,
        },
        durations,
        content: {
          ...ct,
          closeAfterAthan,
          invocationsAfterSunnah,
          dhikrDurationMins,
          randomHadith,
        },
        display: {
          cityName: dispCityName,
          logo: dispLogo,
          footer: dispFooter,
          prayersOnScreen: dispPrayersOnScreen,
          sallahInyabi: dispSallahInyabi,
          blackScreen: dispBlackScreen,
          hijriDate: dispHijriDate,
          temperature: dispTemperature,
          theme: selectedTheme,
          wallpaper: selectedWallpaper,
          bgImageUrl,
          bgColor,
        },
        eid: {
          screenMode: eidScreenMode,
          time1: eidTime1,
          time2: eidTime2,
          time3: eidTime3,
          imam1: eidImam1,
          imam2: eidImam2,
          imam3: eidImam3,
          location1: eidLocation1,
          location2: eidLocation2,
          location3: eidLocation3,
          fitranaAmount,
          qurbaniNote,
          venueNote: eidVenueNote,
          imsak,
          taraweehTime,
        },
      },
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug ?? "mosque"}-kiosk-config.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    setSaveStatus("saving");
    setSaveError("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const sectionsObj =
        parsed && typeof parsed.sections === "object" && parsed.sections !== null
          ? (parsed.sections as Record<string, unknown>)
          : parsed;

      const patches: Promise<void>[] = [];
      for (const sec of IMPORTABLE_SECTIONS) {
        const val = sectionsObj[sec];
        if (val && typeof val === "object" && !Array.isArray(val)) {
          patches.push(patchSection(sec, val as Record<string, unknown>));
        }
      }
      if (patches.length === 0) {
        throw new Error("No valid mosque configuration sections found in JSON file.");
      }
      await Promise.all(patches);
      await queryClient.refetchQueries({ queryKey: ["mosque-config", id] });
      await queryClient.invalidateQueries({ queryKey: ["mosque-widget-config", id] });
      onConfigImported();
    } catch (err) {
      setSaveStatus("error");
      setSaveError(err instanceof Error ? err.message : "Invalid configuration JSON file.");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl pb-24">
      {/* ═══ TOP COMMAND HEADER ═══════════════════════════════════════════════ */}
      <div className="sanctuary-card rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Hub
          </Link>
          <Lottie3DIcon name="clock" size={50} />
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Prayer Times &amp; Kiosk Configuration
            </h1>
            <p className="text-xs text-muted-foreground">
              {widgetPreview?.mosque.name ?? "Sanctuary"} · Configure Adhan offsets, Delay/Fixed
              Iqamah, Black Screen, Dhikr, Jumu&apos;ah &amp; live TV themes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              if (f) handleImportJson(f);
              ev.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportJson}
            title="Download full mosque kiosk configuration backup as JSON"
            className="gap-1.5"
          >
            <Download size={14} /> Export JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saveStatus === "saving"}
            onClick={() => importFileRef.current?.click()}
            title="Import a saved mosque configuration JSON file"
            className="gap-1.5"
          >
            <Upload size={14} /> Import JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowSimulator((v) => !v)}
            className="gap-1.5"
          >
            <Eye size={14} />
            {showSimulator ? "Hide Live Simulator" : "Test & Verify Screens"}
          </Button>
          {slug && (
            <a
              href={`/mosques/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              Open Live TV <ArrowUpRight size={14} />
            </a>
          )}
          <Button
            type="button"
            size="sm"
            disabled={saveStatus === "saving"}
            onClick={handleSave}
            className="gap-1.5"
          >
            <Save size={14} />
            {saveStatus === "saving" ? "Saving & Syncing…" : "Save & Sync TVs"}
          </Button>
        </div>
      </div>

      {saveStatus === "saved" && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 size={15} />
          Configuration saved and pushed live to connected mosque displays via SSE!
        </div>
      )}
      {saveStatus === "error" && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-600 dark:text-red-400">
          {saveError}
        </div>
      )}

      {/* ═══ LIVE FEATURE HEALTH & DIAGNOSTIC VERIFIER ════════════════════════ */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {[
          {
            label: "Adhan Calling",
            ok: athanDuration > 0 && PRAYERS_5.some((p) => athanEnabled[p]),
            val: `${athanDuration}m · ${PRAYERS_5.filter((p) => athanEnabled[p]).length}/5 on`,
            sim: "adhan",
          },
          {
            label: "Iqamah Engine",
            ok: iqamaEnabled,
            val: iqamaEnabled
              ? `${iqamaCountdown ? "Ring On" : "No Ring"} · ${iqamaDisplaySecs}s`
              : "Disabled",
            sim: "iqamah",
          },
          {
            label: "Silence Signal",
            ok: iqamaDisplaySecs >= 5,
            val: `${iqamaDisplaySecs}s at Iqamah`,
            sim: "silence",
          },
          {
            label: "Black Screen",
            ok: dispBlackScreen && !anyZeroDurationWarning,
            warn: anyZeroDurationWarning,
            val: dispBlackScreen
              ? anyZeroDurationWarning
                ? "0m duration set!"
                : `Active (${durations.fajr}/${durations.dhuhr}/${durations.maghrib}m)`
              : "Disabled",
            sim: "blackscreen",
          },
          {
            label: "Post-Salah Dhikr",
            ok: invocationsAfterSunnah,
            val: invocationsAfterSunnah ? `Active (${dhikrDurationMins}m)` : "Off",
            sim: "dhikr",
          },
          {
            label: "Jumu'ah Screen",
            ok: jumuaEnabled && Boolean(jumuaTime1),
            val: jumuaEnabled ? `${jumuaTime1 || "Dhuhr"} · ${jumuaBlockScreen ? "Block" : "Banner"}` : "Off",
            sim: "jumua",
          },
          {
            label: "Eid Special",
            ok: eidScreenMode !== "off",
            val:
              eidScreenMode === "force_fitr"
                ? "Live: Eid al-Fitr"
                : eidScreenMode === "force_adha"
                  ? "Live: Eid al-Adha"
                  : eidScreenMode === "off"
                    ? "Link Only"
                    : eidSessionsCount > 0
                      ? `Auto · ${eidSessionsCount} Jama'ah`
                      : "Auto on Eid",
            sim: eidScreenMode === "force_adha" ? "eid-adha" : "eid",
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setSimMode(item.sim);
              setShowSimulator(true);
            }}
            className={cn(
              "sanctuary-card rounded-2xl p-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer",
              item.warn
                ? "border-amber-500/50 bg-amber-500/8"
                : item.ok
                  ? "border-emerald-500/25"
                  : "opacity-75"
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-foreground truncate">{item.label}</span>
              {item.warn ? (
                <AlertTriangle size={13} className="text-amber-500 shrink-0" />
              ) : item.ok ? (
                <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-muted-foreground shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">{item.val}</p>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-primary mt-1.5">
              <Play size={9} /> Preview
            </span>
          </button>
        ))}
      </div>

      {/* ═══ INTERACTIVE SCREEN SIMULATOR (TEST ADHAN, IQAMAH, BLACK SCREEN!) ═ */}
      {showSimulator && (
        <div className="sanctuary-card rounded-3xl p-5 border-primary/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Tv size={18} className="text-primary" />
              <div>
                <h2 className="text-sm font-black text-foreground">
                  Interactive Kiosk Feature Verifier
                </h2>
                <p className="text-xs text-muted-foreground">
                  Click any state below to verify how Adhan Calling, Iqamah Countdown, Silence
                  Phone, Black Screen, Dhikr &amp; Jumu&apos;ah render on your live display. (Click
                  &ldquo;Save &amp; Sync TVs&rdquo; to apply new edits to the preview.)
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSimReloadKey((k) => k + 1)}
              className="gap-1.5"
            >
              <RefreshCw size={13} /> Refresh
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SIMULATOR_MODES.map((m) => (
              <button
                key={m.id || "normal"}
                type="button"
                onClick={() => setSimMode(m.id)}
                title={m.desc}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                  simMode === m.id
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-surface text-muted-foreground border-border hover:text-foreground"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {simIframeUrl ? (
            <div className="relative w-full aspect-video max-h-[460px] rounded-2xl overflow-hidden border border-border bg-black shadow-2xl">
              <iframe
                key={`${simIframeUrl}-${simReloadKey}`}
                src={simIframeUrl}
                title="Kiosk State Simulator"
                className="w-[142.85%] h-[142.85%] origin-top-left scale-[0.70] border-0"
              />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Loading mosque display preview…</p>
          )}
        </div>
      )}

      {/* ═══ LIVE COMPUTED SCHEDULE IMPACT MATRIX ═════════════════════════════ */}
      <div className="sanctuary-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border bg-surface/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-[var(--islamic-gold)]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-foreground">
              Live Schedule Impact Preview {hasRealSchedule ? "(Today's Timetable)" : "(Sample Day)"}
            </h2>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Updates instantaneously as you adjust offsets, Iqamah rules, or Black Screen durations
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5">Prayer</th>
                <th className="px-4 py-2.5">Base Adhan</th>
                <th className="px-4 py-2.5">Offset</th>
                <th className="px-4 py-2.5">Live Adhan</th>
                <th className="px-4 py-2.5">Adhan Screen</th>
                <th className="px-4 py-2.5">Live Iqamah</th>
                <th className="px-4 py-2.5">Black Screen Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {computedPreviewRows.map((row) => (
                <tr key={row.key} className="hover:bg-muted/30">
                  <td className="px-4 py-2.5 font-bold capitalize text-foreground">{row.key}</td>
                  <td className="px-4 py-2.5 font-mono text-muted-foreground">{row.baseAdhan}</td>
                  <td className="px-4 py-2.5 font-mono">
                    <span
                      className={cn(
                        "font-bold",
                        row.offset === 0
                          ? "text-muted-foreground"
                          : row.offset > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {row.offset > 0 ? `+${row.offset}m` : `${row.offset}m`}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-[var(--islamic-gold)]">
                    {row.effectiveAdhan}
                  </td>
                  <td className="px-4 py-2.5">
                    {row.athanActive ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 font-bold">
                        {athanDuration}m On
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Muted</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-primary">
                    {row.iqamaTime}{" "}
                    <span className="font-sans text-[10px] font-semibold text-muted-foreground">
                      ({row.iqamaTag})
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono">
                    {row.blackZeroWarning ? (
                      <span className="text-amber-600 dark:text-amber-400 font-sans font-bold">
                        ⚠ 0 min (won&apos;t activate)
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{row.blackWindow}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ═══ CATEGORY NAVIGATION TABS ═════════════════════════════════════════ */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {(
          [
            { id: "all", label: "All Settings", icon: Sliders },
            { id: "horology", label: "Regional & Adhan Offsets", icon: Clock },
            { id: "athan-iqama", label: "Al-Athan & Iqamah", icon: Volume2 },
            { id: "rituals", label: "Black Screen, Jumu'ah & Dhikr", icon: Moon },
            { id: "display", label: "Display, Themes & Wallpapers", icon: Palette },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted"
              )}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ═══ HOROLOGY & OFFSETS SECTIONS ══════════════════════════════════════ */}
      {showSection("horology") && (
        <div className="space-y-3">
          <AccordionSection title="1. Regional Settings & Clock Format" defaultOpen>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Time Zone *
                </label>
                <select
                  value={timezone}
                  onChange={(ev) => setTimezone(ev.target.value)}
                  className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz}>{tz}</option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Automatically synchronizes your mosque&apos;s wall-clock timezone across all TVs.
                </p>
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Daylight Saving Time (DST)
                </label>
                <select
                  value={dst}
                  onChange={(ev) => setDst(ev.target.value)}
                  className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                >
                  {DST_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Hijri Calendar Offset (Days)
                </label>
                <select
                  value={hijriAdjust}
                  onChange={(ev) => setHijriAdjust(Number(ev.target.value))}
                  className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                >
                  {HIJRI_ADJUSTMENTS.map((v) => (
                    <option key={v} value={v}>
                      {v > 0 ? `+${v} day${v === 1 ? "" : "s"}` : `${v} day${v === -1 ? "" : "s"}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Clock Format
                  </p>
                  <div className="flex gap-2 mt-2">
                    {(["12", "24"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTimeFormat(f)}
                        className={cn(
                          "px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer",
                          timeFormat === f
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-surface text-muted-foreground border-border"
                        )}
                      >
                        {f}-Hour
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Weather Unit
                  </p>
                  <div className="flex gap-2 mt-2">
                    {(["C", "F"] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setTempUnit(u)}
                        className={cn(
                          "px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer",
                          tempUnit === u
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-surface text-muted-foreground border-border"
                        )}
                      >
                        °{u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="2. Manual Adhan Safety Offsets (± Minutes per Prayer)" defaultOpen>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Fine-tune displayed Adhan times by −30 to +30 minutes without rewriting your annual
                  timetable (commonly used for +2m Maghrib precaution or local horizon variance).
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setOffsets({ fajr: 0, shuruq: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 })
                  }
                >
                  Reset All to 0
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {PRAYERS_6.map((p) => (
                  <div
                    key={p}
                    className="rounded-xl border border-border bg-surface/60 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold capitalize text-foreground">{p}</label>
                      <span className="text-[11px] font-mono text-[var(--islamic-gold)] font-bold">
                        {applyAdhanOffset(baseToday[p], offsets[p])}
                      </span>
                    </div>
                    <Input
                      type="number"
                      min={-30}
                      max={30}
                      value={offsets[p]}
                      onChange={(ev) =>
                        setOffsets((prev) => ({
                          ...prev,
                          [p]: Math.max(-30, Math.min(30, Number(ev.target.value) || 0)),
                        }))
                      }
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="3. Timetable Source & Copy From Another Mosque">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Calculation Source
                </label>
                <select
                  value={calcSource}
                  onChange={(ev) => setCalcSource(ev.target.value)}
                  className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                >
                  {CALC_SOURCES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-border bg-surface/70 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <Copy size={15} className="text-primary" />
                    Copy Full-Year Timetable From Another Mosque
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={sourceMosqueId}
                      onChange={(ev) => setSourceMosqueId(ev.target.value)}
                      className="flex-1 h-10 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-xs text-foreground"
                    >
                      <option value="">Choose source mosque…</option>
                      {(otherMosques ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.city ? `(${m.city})` : ""}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!sourceMosqueId || copyScheduleMutation.isPending}
                      onClick={() => copyScheduleMutation.mutate()}
                    >
                      {copyScheduleMutation.isPending ? "Copying…" : "Copy"}
                    </Button>
                  </div>
                  {copyFeedback && (
                    <p className="text-xs font-semibold text-primary">{copyFeedback}</p>
                  )}
                </div>

                <div className="rounded-2xl border border-border bg-surface/70 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <Wand2 size={15} className="text-[var(--islamic-gold)]" />
                      Astronomical 365-Day Generator &amp; CSV Editor
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Generate a full-year schedule (MWL, ISNA, Karachi, Makkah, Egypt, UOIF), shift
                      months for DST, or import/export CSV files.
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/mosques/${id}/prayer-times`}
                    className={cn(buttonVariants({ size: "sm" }), "w-fit")}
                  >
                    Open Timetable Manager →
                  </Link>
                </div>
              </div>
            </div>
          </AccordionSection>
        </div>
      )}

      {/* ═══ AL-ATHAN & IQAMAH SECTIONS ═══════════════════════════════════════ */}
      {showSection("athan-iqama") && (
        <div className="space-y-3">
          <AccordionSection title="4. Al-Athan Calling Overlay & Pre-Adhan Alert" defaultOpen>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Mu&apos;adhin / Athan Preset
                  </label>
                  <select
                    value={athanSource}
                    onChange={(ev) => setAthanSource(ev.target.value)}
                    className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                  >
                    {ATHAN_SOURCES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Adhan Screen Duration (min)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={athanDuration}
                    onChange={(ev) => setAthanDuration(Number(ev.target.value))}
                    className="mt-1 h-11"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Set 0 to jump straight to Iqamah countdown.
                  </p>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Pre-Adhan Beacon (min before)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={45}
                    value={preAdhanMins}
                    onChange={(ev) => setPreAdhanMins(Number(ev.target.value))}
                    className="mt-1 h-11"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Amber &ldquo;Adhan Approaching&rdquo; highlight window.
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Enable Adhan Overlay by Prayer
                </p>
                <div className="flex gap-2 flex-wrap">
                  {PRAYERS_5.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setAthanEnabled((prev) => ({ ...prev, [p]: !prev[p] }))
                      }
                      className={cn(
                        "px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border",
                        athanEnabled[p]
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35"
                          : "bg-red-500/10 text-red-500 border-red-500/25"
                      )}
                    >
                      {athanEnabled[p] ? "● " : "○ "}
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="5. Iqamah Schedule (Delay / Fixed Time), Countdown Ring & Silence Signal" defaultOpen>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ToggleField
                  label="Enable Iqamah Display & Countdown"
                  description="Shows Iqamah times on prayer cards, runs the 60-tick countdown ring, and triggers the Silence Phone alert."
                  checked={iqamaEnabled}
                  onChange={setIqamaEnabled}
                />
                {iqamaEnabled && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => applyIqamahPreset("standard")}
                    >
                      Preset: Standard (+15m)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => applyIqamahPreset("fast-maghrib")}
                    >
                      Preset: Maghrib +5m
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => applyIqamahPreset("fixed-dhuhr")}
                    >
                      Preset: Fixed Dhuhr &amp; Isha
                    </Button>
                  </div>
                )}
              </div>

              {iqamaEnabled && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Iqamah Chime / Sound
                        </label>
                        {iqamaSound !== "None (silent)" && (
                          <button
                            type="button"
                            onClick={() => playSanctuaryChime(iqamaSound)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                          >
                            <Volume2 size={12} /> Test Chime
                          </button>
                        )}
                      </div>
                      <select
                        value={iqamaSound}
                        onChange={(ev) => setIqamaSound(ev.target.value)}
                        className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
                      >
                        {IQAMA_SOUNDS.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Silence Phone Signal (secs) *
                      </label>
                      <Input
                        type="number"
                        min={5}
                        max={120}
                        value={iqamaDisplaySecs}
                        onChange={(ev) => setIqamaDisplaySecs(Number(ev.target.value))}
                        className="mt-1 h-11"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1">
                        How long &ldquo;Please Silence Your Phone&rdquo; displays at Iqamah time.
                      </p>
                    </div>
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center gap-2.5">
                        <YesNoToggle value={iqamaCountdown} onChange={setIqamaCountdown} />
                        <span className="text-xs font-semibold text-foreground">
                          Fullscreen Iqamah Countdown Ring
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <YesNoToggle value={iqamaAlways24h} onChange={setIqamaAlways24h} />
                        <span className="text-xs font-semibold text-foreground">
                          Always show Iqamah in 24-hour format
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Per-Prayer Mode: Delay (+min) vs Fixed Time (HH:MM) vs Off */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2.5">
                      Per-Prayer Iqamah Timing (Delay After Adhan OR Fixed Clock Time)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {PRAYERS_5.map((p) => {
                        const rule = iqamaRules[p];
                        const effAdhan = applyAdhanOffset(baseToday[p], offsets[p]);
                        const preview = resolveIqamahDetail(
                          effAdhan,
                          true,
                          toSerializedIqamah(rule) as RawIqamahValue
                        );
                        return (
                          <div
                            key={p}
                            className="rounded-2xl border border-border bg-surface/70 p-3 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black capitalize text-foreground">
                                {p}
                              </span>
                              <span className="text-xs font-mono font-bold text-primary">
                                {preview.hasIqamah ? preview.iqamaTime : "Off"}
                              </span>
                            </div>

                            <select
                              value={rule.mode}
                              onChange={(ev) =>
                                setIqamaRules((prev) => ({
                                  ...prev,
                                  [p]: {
                                    ...prev[p],
                                    mode: ev.target.value as "delay" | "fixed" | "none",
                                  },
                                }))
                              }
                              className="w-full h-9 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground"
                            >
                              <option value="delay">+ Delay (mins)</option>
                              <option value="fixed">Fixed Time</option>
                              <option value="none">Disabled</option>
                            </select>

                            {rule.mode === "delay" && (
                              <Input
                                type="number"
                                min={0}
                                max={120}
                                value={rule.delayMins}
                                onChange={(ev) =>
                                  setIqamaRules((prev) => ({
                                    ...prev,
                                    [p]: { ...prev[p], delayMins: Number(ev.target.value) || 0 },
                                  }))
                                }
                                className="h-9 text-xs font-mono"
                              />
                            )}
                            {rule.mode === "fixed" && (
                              <Input
                                type="time"
                                value={rule.fixedTime}
                                onChange={(ev) =>
                                  setIqamaRules((prev) => ({
                                    ...prev,
                                    [p]: { ...prev[p], fixedTime: ev.target.value },
                                  }))
                                }
                                className="h-9 text-xs font-mono"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Iqama Light Duration */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Iqamah Light Relay Duration After Adhan (Minutes, Optional)
                    </p>
                    <div className="grid grid-cols-5 gap-2.5">
                      {PRAYERS_5.map((p) => (
                        <div key={p}>
                          <label className="text-[11px] font-semibold capitalize text-muted-foreground">
                            {p}
                          </label>
                          <Input
                            type="number"
                            min={0}
                            max={60}
                            value={iqamaLight[p]}
                            onChange={(ev) =>
                              setIqamaLight((prev) => ({
                                ...prev,
                                [p]: Number(ev.target.value) || 0,
                              }))
                            }
                            className="mt-1 h-9 text-xs font-mono"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </AccordionSection>
        </div>
      )}

      {/* ═══ BLACK SCREEN, JUMU'AH, DHIKR & EID SECTIONS ══════════════════════ */}
      {showSection("rituals") && (
        <div className="space-y-3">
          <AccordionSection title="6. Black Screen During Prayer & Estimated Salah Durations" defaultOpen>
            <div className="space-y-4">
              <ToggleField
                label="Activate Ultra-Low-Glare Black Screen During Prayer"
                description="Automatically dims the mosque TV to a respectful sanctuary dark screen immediately after the Silence Phone signal, for the duration configured below."
                checked={dispBlackScreen}
                onChange={setDispBlackScreen}
              />

              {anyZeroDurationWarning && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                  <AlertTriangle size={15} />
                  One or more prayers have a duration of 0 minutes — the Black Screen will skip those
                  prayers until you enter a positive duration.
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {PRAYERS_5.map((p) => (
                  <div
                    key={p}
                    className="rounded-xl border border-border bg-surface/60 p-3 space-y-1.5"
                  >
                    <label className="text-xs font-bold capitalize text-foreground flex items-center justify-between">
                      <span>{p}</span>
                      <span className="text-[10px] text-muted-foreground">mins</span>
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={durations[p]}
                      onChange={(ev) =>
                        setDurations((prev) => ({
                          ...prev,
                          [p]: Math.max(0, Number(ev.target.value) || 0),
                        }))
                      }
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          </AccordionSection>

          <AccordionSection title="7. Jumu'ah (Friday Prayer & Khutbah Screen)">
            <div className="space-y-4">
              <ToggleField
                label="Enable Jumu'ah Display & Friday Automation"
                description="Shows Friday Jumu'ah times on the kiosk and activates Pre-Jumu'ah reminder & Khutbah block screens on Fridays."
                checked={jumuaEnabled}
                onChange={setJumuaEnabled}
              />

              {jumuaEnabled && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        1st Jumu&apos;ah Time
                      </label>
                      <Input
                        type="time"
                        className="mt-1 h-11 font-mono"
                        value={jumuaTime1}
                        onChange={(ev) => setJumuaTime1(ev.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        2nd Jumu&apos;ah Time (Optional)
                      </label>
                      <Input
                        type="time"
                        className="mt-1 h-11 font-mono"
                        value={jumuaTime2}
                        onChange={(ev) => setJumuaTime2(ev.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        3rd Jumu&apos;ah Time (Optional)
                      </label>
                      <Input
                        type="time"
                        className="mt-1 h-11 font-mono"
                        value={jumuaTime3}
                        onChange={(ev) => setJumuaTime3(ev.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ToggleField
                      label="Pre-Jumu'ah Countdown Reminder (20m prior)"
                      description="Displays an inviting Friday Khutbah reminder screen 20 minutes before Jumu'ah."
                      checked={jumuaReminder}
                      onChange={setJumuaReminder}
                    />
                    <ToggleField
                      label="Khutbah Block Screen During Jumu'ah"
                      description="Dims screen cleanly during the Friday sermon and prayer."
                      checked={jumuaBlockScreen}
                      onChange={setJumuaBlockScreen}
                    />
                    <ToggleField
                      label="Apply Summer Time Adjustment"
                      description="Applies summer Jumu'ah policy when Dhuhr moves past 12:05."
                      checked={jumuaSummerTime}
                      onChange={setJumuaSummerTime}
                    />
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Jumu&apos;ah Khutbah + Prayer Duration (mins)
                      </label>
                      <Input
                        type="number"
                        min={5}
                        max={120}
                        className="mt-1 h-10 w-32 font-mono"
                        value={jumuaDuration}
                        onChange={(ev) => setJumuaDuration(Number(ev.target.value))}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </AccordionSection>

          <AccordionSection title="8. Post-Prayer Invocations (Dhikr) & Hadiths">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ToggleField
                  label="Show Post-Prayer Dhikr After Black Screen"
                  description="Displays authentic Arabic & English Adhkar (Astaghfirullah, Tasbih 33×) immediately when congregation finishes."
                  checked={invocationsAfterSunnah}
                  onChange={setInvocationsAfterSunnah}
                />
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Post-Prayer Dhikr Display Duration (mins)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    value={dhikrDurationMins}
                    onChange={(ev) => setDhikrDurationMins(Number(ev.target.value))}
                    className="mt-1 h-10 w-32 font-mono"
                  />
                </div>
                <ToggleField
                  label="Pause Announcements Approaching Adhan"
                  description="Closes notice cards automatically during the Pre-Adhan and Adhan window."
                  checked={closeAfterAthan}
                  onChange={setCloseAfterAthan}
                />
                <ToggleField
                  label="Rotate Quranic Reflections & Hadiths"
                  description="Includes curated spiritual verses & hadiths in the rotating Community Hub."
                  checked={randomHadith}
                  onChange={setRandomHadith}
                />
              </div>
            </div>
          </AccordionSection>

          <AccordionSection
            title="9. Special Eid Day Display, Multi-Jama'ah Sessions & Ramadan Imsak"
            defaultOpen={eidScreenMode === "force_fitr" || eidScreenMode === "force_adha"}
          >
            <div className="space-y-5">
              {/* Eid Special Screen Activation Mode & Quick Preview Actions */}
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/6 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-foreground flex items-center gap-1.5">
                      <Sparkles size={14} className="text-[var(--islamic-gold)]" />
                      Royal Andalusian Eid Special Screen Mode
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Automatically switches your main TV display on 1 Shawwal (Eid al-Fitr) &amp;
                      10 Dhul Hijjah (Eid al-Adha), or force it live right now.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSimMode("eid");
                        setShowSimulator(true);
                      }}
                      className="gap-1 text-xs"
                    >
                      <Play size={12} /> Preview Fitr
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSimMode("eid-adha");
                        setShowSimulator(true);
                      }}
                      className="gap-1 text-xs"
                    >
                      <Play size={12} /> Preview Adha
                    </Button>
                    {slug && (
                      <a
                        href={`/mosques/${slug}/eid`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          buttonVariants({ size: "sm" }),
                          "gap-1 text-xs"
                        )}
                      >
                        Open Eid Screen <ArrowUpRight size={13} />
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {EID_SCREEN_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEidScreenMode(m.id)}
                      className={cn(
                        "rounded-xl border p-2.5 text-left transition-all cursor-pointer",
                        eidScreenMode === m.id
                          ? "border-primary bg-primary/10 ring-2 ring-primary/25"
                          : "border-border bg-card hover:border-primary/40"
                      )}
                    >
                      <p className="text-xs font-bold text-foreground">{m.label}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                        {m.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Session Eid Jama'ah Configuration (1st, 2nd, 3rd) */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Eid Jama&apos;ah Congregations (Up to 3 Sessions)
                </p>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {[
                    {
                      title: "1st Eid Jama'ah",
                      time: eidTime1,
                      setTime: setEidTime1,
                      imam: eidImam1,
                      setImam: setEidImam1,
                      loc: eidLocation1,
                      setLoc: setEidLocation1,
                    },
                    {
                      title: "2nd Eid Jama'ah (Optional)",
                      time: eidTime2,
                      setTime: setEidTime2,
                      imam: eidImam2,
                      setImam: setEidImam2,
                      loc: eidLocation2,
                      setLoc: setEidLocation2,
                    },
                    {
                      title: "3rd Eid Jama'ah (Optional)",
                      time: eidTime3,
                      setTime: setEidTime3,
                      imam: eidImam3,
                      setImam: setEidImam3,
                      loc: eidLocation3,
                      setLoc: setEidLocation3,
                    },
                  ].map((slot) => (
                    <div
                      key={slot.title}
                      className="rounded-2xl border border-border bg-surface/60 p-3.5 space-y-2.5"
                    >
                      <p className="text-xs font-black text-foreground">{slot.title}</p>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Prayer Time
                        </label>
                        <Input
                          type="time"
                          className="mt-1 h-10 font-mono"
                          value={slot.time}
                          onChange={(ev) => slot.setTime(ev.target.value)}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Imam / Khateeb
                        </label>
                        <Input
                          type="text"
                          className="mt-1 h-9 text-xs"
                          placeholder="e.g. Shaykh Yusuf Al-Mansur"
                          value={slot.imam}
                          onChange={(ev) => slot.setImam(ev.target.value)}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          Hall / Location
                        </label>
                        <Input
                          type="text"
                          className="mt-1 h-9 text-xs"
                          placeholder="e.g. Main Sanctuary / Courtyard"
                          value={slot.loc}
                          onChange={(ev) => slot.setLoc(ev.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Eid Day Guidance: Zakat al-Fitr, Qurbani & Venue/Parking Note */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Zakat al-Fitr / Fitrana (Eid al-Fitr)
                  </label>
                  <Input
                    type="text"
                    className="mt-1 h-10 text-xs"
                    placeholder="e.g. $15 per person before Eid Salah"
                    value={fitranaAmount}
                    onChange={(ev) => setFitranaAmount(ev.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Qurbani / Udhiyah Notice (Eid al-Adha)
                  </label>
                  <Input
                    type="text"
                    className="mt-1 h-10 text-xs"
                    placeholder="e.g. Distribution starts 11:30 AM at East Wing"
                    value={qurbaniNote}
                    onChange={(ev) => setQurbaniNote(ev.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Parking &amp; Venue Information
                  </label>
                  <Input
                    type="text"
                    className="mt-1 h-10 text-xs"
                    placeholder="e.g. Overflow parking Lot B · Sisters East Gate"
                    value={eidVenueNote}
                    onChange={(ev) => setEidVenueNote(ev.target.value)}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Imsak Precaution (Minutes Before Fajr)
                  </label>
                  <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                    Displays Imsak time in the Sacred Times grid &amp; Ramadan mode (set 0 to disable).
                  </p>
                  <Input
                    type="number"
                    min={0}
                    max={60}
                    className="h-10 w-32 font-mono"
                    value={imsak}
                    onChange={(ev) => setImsak(Number(ev.target.value))}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Ramadan Taraweeh Start Time (HH:MM)
                  </label>
                  <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                    Displayed on the 4K kiosk Ramadan Observatory Deck &amp; Mobile Companion.
                  </p>
                  <Input
                    type="time"
                    className="h-10 w-40 font-mono"
                    value={taraweehTime}
                    onChange={(ev) => setTaraweehTime(ev.target.value)}
                  />
                </div>
              </div>
            </div>
          </AccordionSection>
        </div>
      )}

      {/* ═══ DISPLAY, THEMES & WALLPAPERS SECTION ═════════════════════════════ */}
      {showSection("display") && (
        <AccordionSection title="10. Kiosk Screen Layout, Adaptive Themes & Wallpapers" defaultOpen>
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
              <ToggleField
                label="Display City Name"
                description="Shows the mosque city next to the sanctuary title."
                checked={dispCityName}
                onChange={setDispCityName}
              />
              <ToggleField
                label="Display Mosque Logo / Emblem"
                description="Uses your uploaded logo or animated 3D mosque icon."
                checked={dispLogo}
                onChange={setDispLogo}
              />
              <ToggleField
                label="Display Glass Ticker & QR Footer"
                description="Shows continuous scrolling flash ticker and mobile/donation QR."
                checked={dispFooter}
                onChange={setDispFooter}
              />
              <ToggleField
                label="Display 5-Prayer Horology Dock"
                description="Shows all 5 daily Adhan & Iqamah prayer cards along the bottom."
                checked={dispPrayersOnScreen}
                onChange={setDispPrayersOnScreen}
              />
              <ToggleField
                label="Display Hijri Islamic Calendar"
                description="Shows bilingual English & Arabic Umm al-Qura Hijri date."
                checked={dispHijriDate}
                onChange={setDispHijriDate}
              />
              <ToggleField
                label="Display Live Weather & Humidity"
                description="Streams live local temperature, feels-like & humidity."
                checked={dispTemperature}
                onChange={setDispTemperature}
              />
              <ToggleField
                label="Display Sallah & Sunnah Note"
                checked={dispSallahInyabi}
                onChange={setDispSallahInyabi}
              />
            </div>

            {/* All 8 Adaptive Kiosk Themes (Dark & Daylight Ivory Light Mode!) */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Kiosk Color Palette (Supports Dark &amp; Daylight Light Mode)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTheme(t.id)}
                    className={cn(
                      "rounded-2xl p-2.5 border text-left transition-all cursor-pointer",
                      selectedTheme === t.id
                        ? "border-primary ring-2 ring-primary/30 bg-primary/8"
                        : "border-border bg-surface hover:border-primary/40"
                    )}
                  >
                    <div className={cn("h-8 rounded-xl bg-gradient-to-r mb-2", t.swatch)} />
                    <p className="text-xs font-bold text-foreground truncate">{t.label}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Gradient Wallpapers */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Ambient Gradient Wallpaper
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {WALLPAPERS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWallpaper(w.id)}
                    className={cn(
                      "relative h-14 rounded-xl overflow-hidden border-2 transition-all cursor-pointer",
                      selectedWallpaper === w.id
                        ? "border-primary ring-2 ring-primary/40"
                        : "border-border"
                    )}
                    style={{ background: w.bg }}
                  >
                    <span className="absolute bottom-1 inset-x-1 text-center text-[10px] text-white/90 font-bold truncate">
                      {w.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Built-in Photorealistic Wallpapers + Custom Image / Solid Color */}
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Photorealistic Sanctuary Backdrop (Overrides Gradient)
                </p>
                <div className="flex flex-wrap gap-2">
                  {PHOTO_WALLPAPERS.map((wp) => (
                    <button
                      key={wp.label}
                      type="button"
                      onClick={() => setBgImageUrl(wp.url)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                        bgImageUrl === wp.url
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-surface text-muted-foreground border-border hover:text-foreground"
                      )}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Custom Background Image URL
                  </label>
                  <Input
                    type="text"
                    className="mt-1"
                    placeholder="https://example.com/mosque-bg.jpg or /images/mosque-courtyard.jpg"
                    value={bgImageUrl}
                    onChange={(ev) => setBgImageUrl(ev.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Solid Background Color Override
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="color"
                      value={bgColor || "#061510"}
                      onChange={(ev) => setBgColor(ev.target.value)}
                      className="h-11 w-14 rounded-xl border border-border cursor-pointer p-1 bg-card"
                    />
                    <Input
                      type="text"
                      className="w-36 font-mono"
                      placeholder="#061510"
                      value={bgColor}
                      onChange={(ev) => setBgColor(ev.target.value)}
                    />
                    {bgColor && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => setBgColor("")}>
                        Clear
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </AccordionSection>
      )}

      {/* ═══ STICKY FLOATING SAVE FOOTER ══════════════════════════════════════ */}
      <div className="sticky bottom-4 z-30 sanctuary-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-primary/30 shadow-2xl">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <BookOpen size={14} className="text-primary" />
          <span>Changes push instantly to all connected mosque TVs via SSE on save.</span>
        </div>
        <div className="flex items-center gap-2.5">
          {saveStatus === "saved" && (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Saved &amp; Synced ✓
            </span>
          )}
          {saveStatus === "error" && (
            <span className="text-xs font-bold text-red-500">{saveError}</span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saveStatus === "saving"}
            onClick={() => window.location.reload()}
          >
            Reset
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saveStatus === "saving"}
            onClick={handleSave}
            className="gap-1.5"
          >
            <Save size={14} />
            {saveStatus === "saving" ? "Saving…" : "Save Configuration"}
          </Button>
        </div>
      </div>
    </div>
  );
}
