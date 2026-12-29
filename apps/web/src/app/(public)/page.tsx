import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import Form from "next/form";
import { ArrowRight, Search } from "lucide-react";
import { DayHero } from "@/components/home/day-hero";
import { OneChange } from "@/components/home/one-change";
import { PrayerMoments } from "@/components/home/prayer-moments";
import { Reveal } from "@/components/home/reveal";
import { buttonVariants } from "@/components/ui/button";
import { IconNiche } from "@/components/ui/page-title";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { getServerApiBase } from "@/lib/server-api";
import { getBrand } from "@/lib/server-brand";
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

/** Its place in the order in which the parts of a section arrive. */
const turn = (i: number) => ({ "--i": i }) as CSSProperties;

function SectionTitle({ children, text }: { children: ReactNode; text: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className="rv text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
        {children}
      </h2>
      <p className="rv mt-3 max-w-[60ch] text-pretty text-lg leading-relaxed text-muted-foreground" style={turn(1)}>
        {text}
      </p>
    </div>
  );
}

export default async function HomePage() {
  const { name } = await getBrand();
  const mosques = await getListedMosques();

  // Written in English only, so it reads left to right in every language.
  return (
    <div lang="en" dir="ltr">
      <DayHero>
        <h1 className="hero-in text-balance text-[2.6rem] font-semibold leading-[1.06] tracking-tight sm:text-6xl">
          Prayer times the whole hall can read
        </h1>
        <p className="hero-in mt-5 max-w-[46ch] text-pretty text-lg leading-relaxed text-[#d5e0da]" style={turn(1)}>
          {name} turns any TV into a prayer screen that runs itself: the adhan, the wait for iqamah, and a dark, quiet
          screen while you pray. The same times reach every phone.
        </p>
        <div className="hero-in mt-7 grid grid-cols-[auto_1fr] gap-2.5 whitespace-nowrap sm:flex sm:gap-3" style={turn(2)}>
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "press px-3 sm:px-6")}>
            Add your mosque
            <ArrowRight className="nudge h-4 w-4" />
          </Link>
          <Link
            href="/mosques"
            className={cn(buttonVariants({ size: "lg", variant: "outline" }), "press border-white/35 bg-[#06231a]/45 px-3 hover:bg-[#06231a]/80 sm:px-6")}
          >
            Find a mosque
          </Link>
        </div>
      </DayHero>

      <section id="screens" className="scroll-mt-16 py-16 sm:py-24">
        <Reveal className={wrap}>
          <SectionTitle text="Nobody needs to touch the remote. The screen follows the prayer by itself, then goes back to the board. Pick a moment to see it.">
            One Maghrib, minute by minute
          </SectionTitle>
          <div className="mt-10">
            <PrayerMoments />
          </div>
        </Reveal>
      </section>

      <section id="features" className="scroll-mt-16 border-y border-border bg-surface py-16 sm:py-24">
        <Reveal className={wrap}>
          <SectionTitle text="Every screen, phone and website takes its times from the same place.">
            Change a time once
          </SectionTitle>
          <OneChange />
        </Reveal>
        <Reveal className={wrap}>
          <div className="mt-16 grid gap-12 lg:grid-cols-3 lg:gap-10">
            {FEATURES.map((group, column) => (
              <div key={group.title} className="rv group" style={turn(column)}>
                <div className="flex items-end gap-4">
                  <IconNiche icon={group.icon} size={44} />
                  <h3 className="pb-1 text-xl font-semibold text-foreground">{group.title}</h3>
                </div>
                <dl className="mt-5 divide-y divide-border border-t border-border">
                  {group.items.map((item) => (
                    <div key={item.name} className="underdraw py-4">
                      <dt className="text-base font-semibold text-foreground">{item.name}</dt>
                      <dd className="mt-1 text-pretty text-base leading-relaxed text-muted-foreground">{item.text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <section id="find" className="scroll-mt-16 py-16 sm:py-24">
        <Reveal className={cn(wrap, "grid gap-10 lg:grid-cols-2 lg:gap-16")}>
          <div>
            <SectionTitle text="Search by name or city to see today's adhan and iqamah times.">
              Praying somewhere today?
            </SectionTitle>
            <Form action="/mosques" className="rv search-form mt-7 flex max-w-lg flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <label htmlFor="home-search" className="sr-only">
                  Mosque name or city
                </label>
                <Search
                  aria-hidden="true"
                  className="search-icon pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id="home-search"
                  name="search"
                  type="search"
                  placeholder="Mosque name or city"
                  className="h-12 w-full rounded-xl border border-muted-foreground/45 bg-[var(--input-bg)] pe-4 ps-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <button type="submit" className={cn(buttonVariants({ size: "lg" }), "press")}>
                Search
              </button>
            </Form>
          </div>

          {mosques.length > 0 && (
            <div>
              <h3 className="rv text-lg font-semibold text-foreground" style={turn(2)}>Mosques showing their times now</h3>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {mosques.map((m, i) => (
                  <li key={m.id} className="rv" style={turn(3 + i)}>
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
                        <ArrowRight className="nudge h-4 w-4" />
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
        </Reveal>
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
        <Reveal className={cn(wrap, "pb-16 pt-56 sm:pb-20 sm:pt-[21rem]")}>
          <h2 className="rv max-w-2xl text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            From sign-up to the wall of your hall
          </h2>
          <ol className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="step pt-4" style={turn(i * 2 + 1)}>
                <span aria-hidden="true" className="step-line rv-line" />
                <h3 className="rv text-lg font-semibold leading-snug">
                  <span className="text-primary">{i + 1}.</span> {step.title}
                </h3>
                <p className="rv mt-2 text-pretty text-base leading-relaxed text-[#d5e0da]">{step.text}</p>
              </li>
            ))}
          </ol>
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "press mt-10")}>
            Create your account
            <ArrowRight className="nudge h-4 w-4" />
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
