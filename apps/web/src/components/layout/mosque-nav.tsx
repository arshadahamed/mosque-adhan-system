"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlarmClock,
  Calendar,
  CalendarClock,
  House,
  Image as ImageIcon,
  Megaphone,
  Pencil,
  Timer,
  Tv,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MosquePage {
  /** What follows `/dashboard/mosques/:id` in the address. */
  path: string;
  label: string;
  icon: LucideIcon;
}

export const MOSQUE_HOME: MosquePage = { path: "", label: "Mosque home", icon: House };

export const MOSQUE_PAGES: { title: string; pages: MosquePage[] }[] = [
  {
    title: "Prayer times",
    pages: [
      { path: "/config", label: "Adhan and iqamah", icon: Timer },
      { path: "/prayer-times", label: "Prayer timetable", icon: AlarmClock },
      { path: "/schedule", label: "Planned changes", icon: CalendarClock },
    ],
  },
  {
    title: "On the screens",
    pages: [
      { path: "/display", label: "Live display", icon: Tv },
      { path: "/announcements", label: "Announcements", icon: Megaphone },
      { path: "/events", label: "Events", icon: Calendar },
      { path: "/gallery", label: "Gallery and QR", icon: ImageIcon },
    ],
  },
  {
    title: "This mosque",
    pages: [
      { path: "/edit", label: "Mosque details", icon: Pencil },
      { path: "/staff", label: "Staff", icon: Users },
    ],
  },
];

/** Every page of one mosque, in groups. */
export function MosqueNav({
  mosqueId,
  withHome,
  onNavigate,
  className,
}: {
  mosqueId: string;
  withHome?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const base = `/dashboard/mosques/${mosqueId}`;

  const row = ({ path, label, icon: Icon }: MosquePage) => {
    const here = pathname === base + path;
    return (
      <li key={path}>
        <Link
          href={base + path}
          onClick={onNavigate}
          aria-current={here ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors lg:min-h-10",
            here
              ? "bg-primary font-semibold text-primary-foreground"
              : "font-medium text-foreground hover:bg-muted hover:text-primary"
          )}
        >
          <Icon size={18} className="shrink-0" aria-hidden="true" />
          {label}
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="Mosque settings" className={className}>
      {withHome && <ul>{row(MOSQUE_HOME)}</ul>}
      {MOSQUE_PAGES.map(({ title, pages }) => (
        <div key={title}>
          <h2 className="px-3 pb-1 text-sm font-medium text-muted-foreground">{title}</h2>
          <ul>{pages.map(row)}</ul>
        </div>
      ))}
    </nav>
  );
}
