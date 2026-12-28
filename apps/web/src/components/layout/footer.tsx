"use client";

import Link from "next/link";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

const FOOTER_COLUMNS = [
  {
    heading: "Platform",
    links: [
      { label: "Find a Mosque", href: "/mosques" },
      { label: "Smart TV Preview", href: "/#display-preview" },
      { label: "Prayer Horology", href: "/#prayer-times" },
      { label: "System Capabilities", href: "/#features" },
    ],
  },
  {
    heading: "Administration",
    links: [
      { label: "Mosque Admin Sign In", href: "/login" },
      { label: "Register Your Mosque", href: "/register" },
      { label: "Admin Dashboard", href: "/dashboard" },
      { label: "Password Recovery", href: "/forgot-password" },
    ],
  },
  {
    heading: "Sanctuary Standards",
    links: [
      { label: "Hijri & Regional Sync", href: "/#features" },
      { label: "CSV Timetable Import", href: "/#features" },
      { label: "OpenAPI 3.1 Reference", href: "/api-docs" },
      { label: "2FA TOTP Security", href: "/login" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-border bg-surface text-foreground transition-colors">
      <div className="absolute inset-0 geometric-pattern-subtle opacity-60 pointer-events-none" aria-hidden="true" />
      <div className="gold-divider" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 mb-12">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-3">
              <Lottie3DIcon name="mosque" size={46} />
              <div>
                <span className="block text-base font-black tracking-[0.18em] uppercase text-foreground">
                  Mawaqit
                </span>
                <span className="block text-xs text-muted-foreground">
                  Smart Mosque Horology &amp; Sanctuary Display System
                </span>
              </div>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Engineered for prayer halls, community centers, and congregations worldwide—combining
              timezone-accurate Adhan schedules, serene 4K TV displays, and multi-tenant mosque administration.
            </p>
            <p
              className="font-arabic text-base text-[var(--islamic-gold)]"
              style={{ direction: "rtl" }}
            >
              إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا
            </p>
          </div>

          {/* Link Columns */}
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="lg:col-span-2 first-of-type:lg:col-span-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--islamic-gold)] mb-4">
                {col.heading}
              </h3>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="gold-divider mb-6" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>
            © {new Date().getFullYear()} Mawaqit Platform — Islamic Prayer Times &amp; Mosque Display Architecture.
          </p>
          <p className="font-arabic text-sm text-[var(--islamic-gold)]">
            جَزَاكُمُ اللَّهُ خَيْرًا
          </p>
        </div>
      </div>
    </footer>
  );
}
