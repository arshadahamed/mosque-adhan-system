import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShieldCheck, Tv, Clock, ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground relative overflow-hidden">
      <div
        className="absolute inset-0 geometric-pattern-subtle opacity-55 pointer-events-none"
        aria-hidden="true"
      />

      <Navbar />

      <div className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8 lg:py-12 flex items-center">
        <div className="grid w-full lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Architectural Sanctuary Showcase (Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 relative rounded-3xl overflow-hidden border border-border shadow-2xl min-h-[620px] flex-col justify-between p-8 text-white">
            <Image
              src="/images/auth-sanctuary.jpg"
              alt="Sunlit carved stone Islamic mihrab arch with emerald zellij tilework"
              fill
              priority
              sizes="42vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/30 to-black/90" />

            {/* Top Sanctuary Header */}
            <div className="relative z-10 flex items-center justify-between">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-black/45 pr-4 pl-1.5 py-1 backdrop-blur-md">
                <Lottie3DIcon name="mosque" size={34} pedestal={false} />
                <span className="text-xs font-bold tracking-wider uppercase text-amber-200">
                  Sanctuary Portal
                </span>
              </div>

              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 backdrop-blur-md transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
            </div>

            {/* Bottom Quranic Callout & Trust Pillars */}
            <div className="relative z-10 space-y-5">
              <div className="rounded-2xl border border-white/15 bg-black/55 p-6 backdrop-blur-xl space-y-3">
                <p
                  className="font-arabic text-xl leading-loose text-amber-200"
                  style={{ direction: "rtl" }}
                >
                  إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا
                </p>
                <p className="text-xs italic text-white/80 leading-relaxed">
                  &ldquo;Indeed, prayer has been decreed upon the believers a decree of specified
                  times.&rdquo;
                </p>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                  Surah An-Nisa · 4:103
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-[11px] font-semibold">
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>TOTP 2FA</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                  <Clock className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span>Hijri Sync</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-md">
                  <Tv className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>4K Kiosk</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form Container */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="w-full max-w-lg mx-auto">
              <Suspense
                fallback={
                  <div className="sanctuary-card rounded-3xl p-10 text-center text-sm text-muted-foreground">
                    Loading authentication portal…
                  </div>
                }
              >
                {children}
              </Suspense>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
