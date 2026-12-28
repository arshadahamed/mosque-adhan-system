"use client";

import { Keyboard, X } from "lucide-react";

export function getKioskCacheKey(mosqueId: string): string {
  return `mawaqit:kiosk-cache:${mosqueId}`;
}

export function readKioskWidgetCache<T>(mosqueId: string, initial: T | null): T | null {
  if (initial) return initial;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getKioskCacheKey(mosqueId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeKioskWidgetCache<T>(mosqueId: string, payload: T | null | undefined): void {
  if (!payload || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getKioskCacheKey(mosqueId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors on locked-down TV browsers
  }
}

interface KioskShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  surfaceLabel?: string;
  includeAudioShortcut?: boolean;
}

export function KioskShortcutsModal({
  open,
  onClose,
  surfaceLabel = "Smart Mosque TV Kiosk",
  includeAudioShortcut = false,
}: KioskShortcutsModalProps) {
  if (!open) return null;

  const shortcuts = [
    { key: "F", desc: "Toggle true fullscreen mode" },
    { key: "T", desc: "Cycle Dark & Light sanctuary themes" },
    ...(includeAudioShortcut
      ? [{ key: "M", desc: "Toggle Adhan & Iqamah synthesized audio chime" }]
      : []),
    { key: "Esc", desc: "Dismiss active media notice or close this guide" },
    { key: "? / H", desc: "Show or hide TV remote & keyboard shortcuts" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TV Keyboard and Remote Shortcuts"
      className="fixed inset-0 z-[270] flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-amber-400/35 bg-[#061812]/95 text-[#f6f3eb] p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
                TV Remote &amp; Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-white/60">{surfaceLabel} · Offline Cache Enabled</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts guide"
            className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-white/75 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {shortcuts.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs"
            >
              <span className="text-white/85">{s.desc}</span>
              <kbd className="rounded-lg border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 font-mono text-[11px] font-black text-amber-300 shrink-0">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
