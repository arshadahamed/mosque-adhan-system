"use client";

import { useEffect, useSyncExternalStore } from "react";

export type AppLocale = "en" | "ar" | "fr" | "de" | "tr" | "ta";

export const SUPPORTED_LOCALES: Array<{
  code: AppLocale;
  short: string;
  label: string;
  dir: "ltr" | "rtl";
}> = [
  { code: "en", short: "EN", label: "English", dir: "ltr" },
  { code: "ar", short: "AR", label: "العربية", dir: "rtl" },
  { code: "fr", short: "FR", label: "Français", dir: "ltr" },
  { code: "de", short: "DE", label: "Deutsch", dir: "ltr" },
  { code: "tr", short: "TR", label: "Türkçe", dir: "ltr" },
  { code: "ta", short: "TA", label: "தமிழ்", dir: "ltr" },
];

export function isRtlLocale(locale: AppLocale): boolean {
  return locale === "ar";
}

export interface UiDictionary {
  navHorology: string;
  navCapabilities: string;
  navTvStudio: string;
  navCommunity: string;
  navFindMosques: string;
  signIn: string;
  registerMosque: string;
  dashboard: string;
  profile: string;
  signOut: string;
  addMosque: string;
  fajr: string;
  shuruq: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  jumua: string;
  adhan: string;
  iqamah: string;
}

export const TRANSLATIONS: Record<AppLocale, UiDictionary> = {
  en: {
    navHorology: "Prayer Horology",
    navCapabilities: "Capabilities",
    navTvStudio: "Smart TV Studio",
    navCommunity: "Community",
    navFindMosques: "Find Mosques",
    signIn: "Sign in",
    registerMosque: "Register Mosque",
    dashboard: "Dashboard",
    profile: "Profile",
    signOut: "Sign out",
    addMosque: "Add Mosque",
    fajr: "Fajr",
    shuruq: "Shuruq",
    dhuhr: "Dhuhr",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Isha",
    jumua: "Jumu'ah",
    adhan: "Adhan",
    iqamah: "Iqamah",
  },
  ar: {
    navHorology: "مواقيت الصلاة",
    navCapabilities: "المزايا",
    navTvStudio: "شاشة المسجد الذكية",
    navCommunity: "المجتمع",
    navFindMosques: "دليل المساجد",
    signIn: "تسجيل الدخول",
    registerMosque: "سجل مسجدك",
    dashboard: "لوحة التحكم",
    profile: "الحساب",
    signOut: "خروج",
    addMosque: "إضافة مسجد",
    fajr: "الفجر",
    shuruq: "الشروق",
    dhuhr: "الظهر",
    asr: "العصر",
    maghrib: "المغرب",
    isha: "العشاء",
    jumua: "الجمعة",
    adhan: "الأذان",
    iqamah: "الإقامة",
  },
  fr: {
    navHorology: "Horaires",
    navCapabilities: "Fonctions",
    navTvStudio: "Écran TV",
    navCommunity: "Communauté",
    navFindMosques: "Trouver une Mosquée",
    signIn: "Connexion",
    registerMosque: "Inscrire une Mosquée",
    dashboard: "Tableau de bord",
    profile: "Profil",
    signOut: "Déconnexion",
    addMosque: "Ajouter Mosquée",
    fajr: "Fajr",
    shuruq: "Chourouk",
    dhuhr: "Dohr",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Icha",
    jumua: "Joumou'a",
    adhan: "Adhan",
    iqamah: "Iqama",
  },
  de: {
    navHorology: "Gebetszeiten",
    navCapabilities: "Funktionen",
    navTvStudio: "Smart-TV-Studio",
    navCommunity: "Gemeinde",
    navFindMosques: "Moscheen finden",
    signIn: "Anmelden",
    registerMosque: "Moschee registrieren",
    dashboard: "Dashboard",
    profile: "Profil",
    signOut: "Abmelden",
    addMosque: "Moschee hinzufügen",
    fajr: "Fadschr",
    shuruq: "Sonnenaufgang",
    dhuhr: "Dhuhr",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Ischa",
    jumua: "Dschumu'a",
    adhan: "Adhan",
    iqamah: "Iqama",
  },
  tr: {
    navHorology: "Namaz Vakitleri",
    navCapabilities: "Özellikler",
    navTvStudio: "Akıllı TV Stüdyo",
    navCommunity: "Topluluk",
    navFindMosques: "Cami Bul",
    signIn: "Giriş Yap",
    registerMosque: "Cami Kaydet",
    dashboard: "Panel",
    profile: "Profil",
    signOut: "Çıkış",
    addMosque: "Cami Ekle",
    fajr: "İmsak",
    shuruq: "Güneş",
    dhuhr: "Öğle",
    asr: "İkindi",
    maghrib: "Akşam",
    isha: "Yatsı",
    jumua: "Cuma",
    adhan: "Ezan",
    iqamah: "Kamet",
  },
  ta: {
    navHorology: "தொழுகை நேரங்கள்",
    navCapabilities: "அம்சங்கள்",
    navTvStudio: "டிவி திரை",
    navCommunity: "சமூகம்",
    navFindMosques: "பள்ளிவாசல்கள்",
    signIn: "உள்நுழைக",
    registerMosque: "பள்ளிவாசல் பதிவு",
    dashboard: "முகப்பு",
    profile: "சுயவிவரம்",
    signOut: "வெளியேறு",
    addMosque: "பள்ளிவாசல் சேர்",
    fajr: "ஃபஜ்ர்",
    shuruq: "சூரிய உதயம்",
    dhuhr: "லுஹர்",
    asr: "அஸர்",
    maghrib: "மக்ரிப்",
    isha: "இஷா",
    jumua: "ஜும்ஆ",
    adhan: "பாங்கு",
    iqamah: "இகாமத்",
  },
};

const LOCALE_KEY = "mawaqit:locale";
const localeListeners = new Set<() => void>();

function isAppLocale(val: string | null): val is AppLocale {
  return Boolean(val && SUPPORTED_LOCALES.some((l) => l.code === val));
}

function getClientLocale(): AppLocale {
  try {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    return isAppLocale(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

function getServerLocale(): AppLocale {
  return "en";
}

function subscribeLocale(cb: () => void) {
  localeListeners.add(cb);
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === LOCALE_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    localeListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setAppLocale(next: AppLocale): void {
  try {
    window.localStorage.setItem(LOCALE_KEY, next);
  } catch {
    // ignore storage restrictions
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    document.documentElement.dir = isRtlLocale(next) ? "rtl" : "ltr";
  }
  for (const fn of localeListeners) fn();
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribeLocale, getClientLocale, getServerLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtlLocale(locale) ? "rtl" : "ltr";
  }, [locale]);

  return {
    locale,
    dir: isRtlLocale(locale) ? ("rtl" as const) : ("ltr" as const),
    t: TRANSLATIONS[locale],
    setLocale: setAppLocale,
  };
}
