"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { BrandLink } from "@/components/layout/brand-link";
import { ArchWindow } from "@/components/ui/arch-window";

const NEXT_STEPS = [
  "Confirm your email address",
  "Add your mosque and its timetable",
  "Open the screen on your TV and send photos",
  "A site administrator approves it",
];

/** The green side of the sign-in pages: an arch onto the courtyard, and what is worth knowing here. */
export function AuthAside() {
  const registering = usePathname() === "/register";

  return (
    <aside className="emerald-panel sticky top-0 hidden h-dvh flex-col overflow-hidden px-10 py-6 text-foreground lg:flex xl:px-14">
      <div className="geometric-pattern-dark pointer-events-none absolute inset-0" aria-hidden="true" />
      <BrandLink on="dark" className="relative self-start" />

      <div className="relative flex min-h-0 flex-1 items-center justify-center py-6">
        <ArchWindow className="aspect-[41/50] h-full max-h-[34rem] max-w-full">
          <Image
            src="/images/mosque-courtyard.jpg"
            alt=""
            fill
            preload
            sizes="(min-width: 1024px) 1000px, 1px"
            className="object-cover"
          />
        </ArchWindow>
      </div>

      {registering ? (
        <div className="relative pb-2">
          <h2 className="text-xl font-semibold">After you create your account</h2>
          <ol className="mt-3 space-y-2">
            {NEXT_STEPS.map((step, i) => (
              <li key={step} className="flex gap-3 text-base leading-snug text-[#d5e0da]">
                <span className="w-4 shrink-0 font-semibold text-primary">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <figure className="relative pb-2 text-center">
          <blockquote>
            <p lang="ar" className="font-arabic text-2xl leading-[1.9] text-primary">
              إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا
            </p>
            <p className="mx-auto mt-2 max-w-[42ch] text-pretty text-base leading-relaxed text-[#d5e0da]">
              “Indeed, prayer has been decreed upon the believers a decree of specified times.”
            </p>
          </blockquote>
          <figcaption className="mt-2 text-sm text-muted-foreground">An-Nisa 4:103</figcaption>
        </figure>
      )}
    </aside>
  );
}
