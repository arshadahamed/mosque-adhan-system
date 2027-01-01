"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Code2, Globe, LogOut, ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/store/auth";
import { api } from "@/lib/api";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const ROLES: Record<string, string> = { SUPER_ADMIN: "Super admin", MOSQUE_ADMIN: "Mosque admin", STAFF: "Staff" };

const LINKS = [
  { label: "Account and security", href: "/dashboard/profile", icon: ShieldCheck },
  { label: "Public site", href: "/", icon: Globe },
  { label: "API reference", href: "/api-docs", icon: Code2 },
];

/** Who is signed in, and everything that is about them rather than about a mosque. */
export function AccountMenu() {
  const { user, clear } = useAuthStore();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const logOut = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Signing out here still works without an answer.
    }
    clear();
    router.push("/login");
  };

  const row =
    "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-foreground transition-colors hover:bg-muted hover:text-primary";

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Your account"
        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        {(user?.email ?? "?").slice(0, 2).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-card p-2 shadow-xl">
          <div className="px-3 pb-2 pt-1.5">
            <p className="truncate text-[15px] font-semibold text-foreground">{user?.email}</p>
            <p className="text-sm text-muted-foreground">{ROLES[user?.role ?? ""] ?? "Member"}</p>
          </div>
          <div className="border-t border-border pt-2">
            {LINKS.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className={row}>
                <Icon size={18} aria-hidden="true" /> {label}
              </Link>
            ))}
          </div>
          <div className="my-2 flex items-center gap-2 border-y border-border px-3 py-2">
            <LocaleSwitcher />
            <ThemeToggle className="h-10 w-10 border-transparent bg-transparent shadow-none [--color-amber-300:var(--gold-ink)] [--color-amber-600:var(--gold-ink)] sm:hidden" />
          </div>
          <button type="button" onClick={logOut} className={row}>
            <LogOut size={18} aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
