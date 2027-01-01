import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/fonts";
import { Providers } from "@/lib/providers";
import { pageTitles } from "@/lib/brand";
import { getBrand } from "@/lib/server-brand";

export async function generateMetadata(): Promise<Metadata> {
  const { name, favicon } = await getBrand();
  return {
    title: pageTitles(name),
    description:
      "Turn any TV into a prayer screen that runs itself, with adhan and iqamah times, announcements and Friday speakers. The same times reach every phone.",
    keywords: ["mosque", "prayer times", "adhan", "iqamah", "islamic", "masjid", "mosque TV screen"],
    icons: { icon: favicon ?? [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.svg", type: "image/svg+xml" }] },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full"
      style={fontVariables}
    >
      <body className="min-h-full bg-background text-foreground font-sans antialiased selection:bg-emerald-500/20 selection:text-emerald-600 dark:selection:text-emerald-300">
        <Providers brand={await getBrand()}>{children}</Providers>
      </body>
    </html>
  );
}
