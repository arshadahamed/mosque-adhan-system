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
  title: { default: "Mawaqit: prayer times for your mosque", template: "%s | Mawaqit" },
  description:
    "Turn any TV into a prayer screen that runs itself, with adhan and iqamah times, announcements and Friday speakers. The same times reach every phone.",
  keywords: ["mosque", "prayer times", "adhan", "iqamah", "islamic", "masjid", "mosque TV screen"],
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
