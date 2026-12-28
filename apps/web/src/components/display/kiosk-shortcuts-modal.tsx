"use client";

import { X } from "lucide-react";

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
  surfaceLabel = "Mosque display",
  includeAudioShortcut = false,
}: KioskShortcutsModalProps) {
  if (!open) return null;

  const shortcuts = [
    { key: "F", desc: "Full screen" },
    { key: "T", desc: "Change theme" },
    ...(includeAudioShortcut ? [{ key: "M", desc: "Sound on or off" }] : []),
    { key: "Esc", desc: "Close" },
    { key: "?", desc: "Show this list" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Remote and keyboard shortcuts"
      className="fixed inset-0 z-[270] flex items-center justify-center bg-black/75 p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0a3b2c] p-6 text-[#f6f2e8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Remote and keyboard</h2>
            <p className="text-base text-white/75">{surfaceLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-white/10"
          >
            <X className="h-6 w-6" />
          </button>
        </div>
        <dl className="mt-4 divide-y divide-white/12">
          {shortcuts.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-4 py-3 text-lg">
              <dt>{s.desc}</dt>
              <dd>
                <kbd className="rounded-lg bg-[#ebc877] px-3 py-1 font-sans text-base font-semibold text-[#17130a]">{s.key}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
