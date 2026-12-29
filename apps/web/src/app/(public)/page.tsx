import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import Form from "next/form";
import { ArrowRight, Search } from "lucide-react";
import { HallScreen } from "@/components/home/hall-screen";
import { PrayerMoments } from "@/components/home/prayer-moments";
import { ArchWindow } from "@/components/ui/arch-window";
import { buttonVariants } from "@/components/ui/button";
import { IconNiche } from "@/components/ui/page-title";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { getServerApiBase } from "@/lib/server-api";
import { cn } from "@/lib/utils";

interface ListedMosque {
  id: string;
  slug: string;
  name: string;
  city: string;
  countryCode: string;
}

const FEATURES: Array<{
  icon: Lottie3DIconName;
  title: string;
  items: Array<{ name: string; text: string }>;
}> = [
  {
    icon: "display",
    title: "In the prayer hall",
    items: [
      { name: "A screen for every wall", text: "Wide, upright and classic layouts, and a special one for Eid." },
      { name: "Announcements", text: "Photos, videos and short messages between prayers." },
      { name: "Works through a lost connection", text: "The board keeps showing saved times until the internet is back." },
    ],
  },
  {
    icon: "calendar",
    title: "In the office",
    items: [
      { name: "The whole year at once", text: "Fill the timetable from your location, or upload your own file." },
      { name: "Changes planned ahead", text: "Set next month's iqamah today. It switches over on the date you choose." },
      { name: "Friday speakers", text: "Plan who gives each khutbah and show it on the screen." },
    ],
  },
  {
    icon: "phone",
    title: "On every phone",
    items: [
      { name: "One page to open", text: "People scan the code in the hall and see today's times." },
      { name: "Times in their calendar", text: "Anyone can add your prayer times to their phone's calendar." },
      { name: "Your own website", text: "Place a small prayer-time box on the site you already have." },
    ],
  },
];

const STEPS = [
  { title: "Create your account", text: "An email address and a password are enough." },
  { title: "Add your mosque", text: "Enter its name and address, then set up the year's timetable." },
  { title: "Open the screen on your TV", text: "Any TV or computer with a web browser will do. Leave it on and it runs itself." },
  { title: "Send three photos", text: "Your mosque from outside, the hall inside, and the TV with your screen on it. A site administrator then approves it for the public." },
];

async function getListedMosques(): Promise<ListedMosque[]> {
  try {
    const res = await fetch(`${getServerApiBase()}/mosques?status=ONLINE&limit=4`, { next: { revalidate: 60 } });
    if (!res.ok) return [];
    return ((await res.json()) as { data?: ListedMosque[] }).data ?? [];
  } catch {
    return [];
  }
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
function placeOf(m: ListedMosque): string {
  let country = m.countryCode;
  try {
    country = countryNames.of(m.countryCode) ?? m.countryCode;
  } catch {
    // Not a valid region code: show it as stored.
  }
  return [m.city, country].filter(Boolean).join(", ");
}

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";

function SectionTitle({ children, text }: { children: ReactNode; text: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
        {children}
      </h2>
      <p className="mt-3 max-w-[60ch] text-pretty text-lg leading-relaxed text-muted-foreground">{text}</p>
    </div>
  );
}

export default async function HomePage() {
  const mosques = await getListedMosques();

  // Written in English only, so it reads left to right in every language.
  return (
    <div lang="en" dir="ltr">
      <section className="emerald-panel relative overflow-hidden text-foreground">
        <div className="geometric-pattern-dark pointer-events-none absolute inset-0" aria-hidden="true" />
        <div
          className={cn(
            wrap,
            "relative grid items-center gap-12 pb-14 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-14 lg:py-16"
          )}
        >
          <div>
            <h1 className="text-balance text-[2.6rem] font-semibold leading-[1.06] tracking-tight sm:text-6xl">
              Prayer times the whole hall can read
            </h1>
            <p className="mt-5 max-w-[52ch] text-pretty text-lg leading-relaxed text-muted-foreground">
              Mawaqit turns any TV into a prayer screen that runs itself: the adhan, the wait for iqamah, and a dark,
              quiet screen while you pray. The same times reach every phone.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className={cn(buttonVariants({ size: "lg" }))}>
                Add your mosque
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/mosques"
                className={cn(buttonVariants({ size: "lg", variant: "outline" }), "border-white/35 bg-transparent")}
              >
                Find a mosque
              </Link>
            </div>
          </div>

          <figure className="mx-auto w-full max-w-[29rem]">
            <ArchWindow className="animate-fadeIn aspect-[41/50] w-full">
              {/* The photo is placed so its blank wall sits behind the live screen. */}
              <div className="absolute" style={{ width: "240%", height: "110.7%", left: "-70%", top: "-5.9%" }}>
                <Image
                  src="/images/hero-mosque-display.jpg"
                  alt=""
                  fill
                  preload
                  sizes="(max-width: 520px) 230vw, 1120px"
                  className="object-cover"
                />
              </div>
              <div className="absolute left-1/4 top-[17%] aspect-[9/16] w-1/2 sm:left-[26.5%] sm:top-[17.5%] sm:w-[47%] rounded-md bg-[#17120c] p-[1.1%] shadow-[0_18px_34px_-6px_rgba(38,24,6,0.65),0_2px_6px_rgba(38,24,6,0.5)]">
                <HallScreen />
              </div>
            </ArchWindow>
            <figcaption className="mt-4 text-center text-sm text-muted-foreground">
              A live screen with example prayer times
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="screens" className="scroll-mt-16 py-16 sm:py-24">
        <div className={wrap}>
          <SectionTitle text="Nobody needs to touch the remote. The screen follows the prayer by itself, then goes back to the board. Pick a moment to see it.">
            One Maghrib, minute by minute
          </SectionTitle>
          <div className="mt-10">
            <PrayerMoments />
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-16 border-y border-border bg-surface py-16 sm:py-24">
        <div className={wrap}>
          <SectionTitle text="Change a time once and every screen and phone follows.">
            One place for your mosque&apos;s times
          </SectionTitle>
          <div className="mt-12 grid gap-12 lg:grid-cols-3 lg:gap-10">
            {FEATURES.map((group) => (
              <div key={group.title} className="group">
                <div className="flex items-end gap-4">
                  <IconNiche icon={group.icon} size={44} />
                  <h3 className="pb-1 text-xl font-semibold text-foreground">{group.title}</h3>
                </div>
                <dl className="mt-5 divide-y divide-border border-t border-border">
                  {group.items.map((item) => (
                    <div key={item.name} className="py-4">
                      <dt className="text-base font-semibold text-foreground">{item.name}</dt>
                      <dd className="mt-1 text-pretty text-base leading-relaxed text-muted-foreground">{item.text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="find" className="scroll-mt-16 py-16 sm:py-24">
        <div className={cn(wrap, "grid gap-10 lg:grid-cols-2 lg:gap-16")}>
          <div>
            <SectionTitle text="Search by name or city to see today's adhan and iqamah times.">
              Praying somewhere today?
            </SectionTitle>
            <Form action="/mosques" className="mt-7 flex max-w-lg flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <label htmlFor="home-search" className="sr-only">
                  Mosque name or city
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id="home-search"
                  name="search"
                  type="search"
                  placeholder="Mosque name or city"
                  className="h-12 w-full rounded-xl border border-muted-foreground/45 bg-[var(--input-bg)] pe-4 ps-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <button type="submit" className={buttonVariants({ size: "lg" })}>
                Search
              </button>
            </Form>
          </div>

          {mosques.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-foreground">Mosques showing their times now</h3>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {mosques.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/mosques/${m.slug}/mobile`}
                      className="group -mx-3 flex min-h-16 items-center justify-between gap-4 rounded-lg px-3 py-3 transition-colors duration-200 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold text-foreground">{m.name}</span>
                        <span className="block truncate text-[15px] text-muted-foreground">{placeOf(m)}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[15px] font-medium text-primary">
                        See times
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href="/mosques"
                className="mt-2 inline-flex min-h-11 items-center text-[15px] font-medium text-primary underline-offset-4 hover:underline"
              >
                See all mosques
              </Link>
            </div>
          )}
        </div>
      </section>

      <section id="start" className="emerald-panel relative isolate overflow-hidden text-foreground">
        <div className="absolute inset-x-0 top-0 -z-10 h-80 sm:h-[30rem]" aria-hidden="true">
          <Image
            src="/images/mosque-courtyard.jpg"
            alt=""
            fill
            sizes="100vw"
            className="object-cover object-[50%_35%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_20%,#0a3b2c_96%)] dark:bg-[linear-gradient(to_bottom,rgba(10,34,25,0.35),#0a2219_96%)]" />
        </div>
        <div className={cn(wrap, "pb-16 pt-56 sm:pb-20 sm:pt-[21rem]")}>
          <h2 className="max-w-2xl text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            From sign-up to the wall of your hall
          </h2>
          <ol className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t-2 border-primary/70 pt-4">
                <h3 className="text-lg font-semibold leading-snug">
                  <span className="text-primary">{i + 1}.</span> {step.title}
                </h3>
                <p className="mt-2 text-pretty text-base leading-relaxed text-[#d5e0da]">{step.text}</p>
              </li>
            ))}
          </ol>
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "mt-10")}>
            Create your account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
