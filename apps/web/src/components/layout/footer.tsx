import Link from "next/link";
import { BrandLink } from "@/components/layout/brand-link";
import { getBrand } from "@/lib/server-brand";

const COLUMNS = [
  {
    heading: "Mosques",
    links: [
      { label: "Find a mosque", href: "/mosques" },
      { label: "Add your mosque", href: "/register" },
      { label: "TV screens", href: "/#screens" },
      { label: "Features", href: "/#features" },
    ],
  },
  {
    heading: "Your account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Forgot password", href: "/forgot-password" },
      { label: "For developers", href: "/api-docs" },
    ],
  },
];

export async function Footer() {
  const { name } = await getBrand();
  return (
    <footer lang="en" dir="ltr" className="border-t border-border bg-surface text-foreground">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_12rem]">
          <div className="sm:col-span-2 lg:col-span-1">
            <BrandLink />
            <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-muted-foreground">
              Prayer times for the hall, the office and every phone.
            </p>
            <p lang="ar" className="font-arabic mt-4 w-fit text-lg leading-loose text-[var(--gold-ink)]">
              إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا
            </p>
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.heading} aria-label={col.heading}>
              <h2 className="text-base font-semibold">{col.heading}</h2>
              <ul className="mt-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-11 items-center text-base text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline sm:min-h-9"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <p className="mt-10 border-t border-border pt-6 text-sm text-muted-foreground">
          © {new Date().getFullYear()} {name}
        </p>
      </div>
    </footer>
  );
}
