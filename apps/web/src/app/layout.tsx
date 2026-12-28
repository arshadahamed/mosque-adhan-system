import type { Metadata } from "next";
import { Outfit, Amiri, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";
import { Providers } from "@/lib/providers";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["latin", "arabic"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

const notoNaskhArabic = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Mawaqit — Smart Mosque Prayer & Display Platform", template: "%s | Mawaqit" },
  description:
    "Precision Islamic prayer times, smart 4K mosque TV displays, Iqamah countdowns, Hijri calendars, and multi-tenant mosque administration.",
  keywords: ["mosque", "prayer times", "adhan", "iqamah", "islamic", "masjid", "smart display"],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${outfit.variable} ${amiri.variable} ${notoNaskhArabic.variable} h-full`}
    >
      <body className="min-h-full bg-background text-foreground font-sans antialiased selection:bg-emerald-500/20 selection:text-emerald-600 dark:selection:text-emerald-300">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
