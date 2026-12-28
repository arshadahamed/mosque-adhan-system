"use client";

import { useEffect, useRef, useState } from "react";

interface KioskHardwareOptions {
  onToggleFullscreen?: () => void;
  onCycleTheme?: () => void;
  onToggleSound?: () => void;
  onDismissOverlay?: () => void;
  idleHideMs?: number;
}

/**
 * Real-world mosque TV kiosk hardware ergonomics:
 * 1. Automatically hides the stray OS mouse cursor after 4s of pointer inactivity.
 * 2. Listens for keyboard / Android TV remote shortcuts:
 *    - `F`: Toggle Fullscreen
 *    - `T`: Cycle Display Theme
 *    - `M`: Toggle Sanctuary Chime Audio
 *    - `Escape`: Dismiss active media overlay
 */
export function useKioskHardwareControls({
  onToggleFullscreen,
  onCycleTheme,
  onToggleSound,
  onDismissOverlay,
  idleHideMs = 4000,
}: KioskHardwareOptions): {
  cursorHidden: boolean;
  showShortcutsHelp: boolean;
  setShowShortcutsHelp: React.Dispatch<React.SetStateAction<boolean>>;
  closeShortcutsHelp: () => void;
} {
  const [cursorHidden, setCursorHidden] = useState(false);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const callbacksRef = useRef({
    onToggleFullscreen,
    onCycleTheme,
    onToggleSound,
    onDismissOverlay,
  });

  useEffect(() => {
    callbacksRef.current = {
      onToggleFullscreen,
      onCycleTheme,
      onToggleSound,
      onDismissOverlay,
    };
  }, [onToggleFullscreen, onCycleTheme, onToggleSound, onDismissOverlay]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      setCursorHidden(true);
    }, idleHideMs);

    const resetIdle = () => {
      setCursorHidden(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setCursorHidden(true), idleHideMs);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      resetIdle();
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.key === "?" || key === "h") {
        e.preventDefault();
        setShowShortcutsHelp((v) => !v);
      } else if (key === "f") {
        e.preventDefault();
        callbacksRef.current.onToggleFullscreen?.();
      } else if (key === "t") {
        e.preventDefault();
        callbacksRef.current.onCycleTheme?.();
      } else if (key === "m") {
        e.preventDefault();
        callbacksRef.current.onToggleSound?.();
      } else if (e.key === "Escape") {
        setShowShortcutsHelp(false);
        callbacksRef.current.onDismissOverlay?.();
      }
    };

    window.addEventListener("mousemove", resetIdle, { passive: true });
    window.addEventListener("mousedown", resetIdle, { passive: true });
    window.addEventListener("touchstart", resetIdle, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("mousemove", resetIdle);
      window.removeEventListener("mousedown", resetIdle);
      window.removeEventListener("touchstart", resetIdle);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [idleHideMs]);

  return {
    cursorHidden,
    showShortcutsHelp,
    setShowShortcutsHelp,
    closeShortcutsHelp: () => setShowShortcutsHelp(false),
  };
}
