import { Search } from "lucide-react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import {
  MosquesDirectoryClient,
  type PublicMosqueItem,
} from "./mosques-directory-client";

function getServerApiBase(): string {
  if (process.env.API_INTERNAL_URL) {
    return `${process.env.API_INTERNAL_URL.replace(/\/$/, "")}/api/v1`;
  }
  const pub = process.env.NEXT_PUBLIC_API_URL;
  if (pub && /^https?:\/\//.test(pub)) {
    return pub.replace(/\/$/, "");
  }
  return "http://localhost:4000/api/v1";
}

async function getMosques(opts: {
  search?: string;
  status?: string;
  country?: string;
}): Promise<{
  data: PublicMosqueItem[];
  meta: { total: number };
}> {
  const params = new URLSearchParams({ limit: "60" });
  if (opts.search) params.set("search", opts.search);
  if (opts.status === "ONLINE" || opts.status === "OFFLINE") params.set("status", opts.status);
  if (opts.country) params.set("countryCode", opts.country);

  try {
    const res = await fetch(`${getServerApiBase()}/mosques?${params.toString()}`, {
      next: { revalidate: 30 },
    });
    if (!res.ok) return { data: [], meta: { total: 0 } };
    return res.json();
  } catch {
    return { data: [], meta: { total: 0 } };
  }
}

export default async function MosquesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; country?: string }>;
}) {
  const { search, status, country } = await searchParams;
  const { data: mosques, meta } = await getMosques({ search, status, country });

  return (
    <div className="relative min-h-[80vh] overflow-hidden">
      <div
        className="absolute inset-0 geometric-pattern-subtle opacity-50 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        {/* Header Hero */}
        <div className="sanctuary-card rounded-3xl p-7 sm:p-10 mb-8 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <Lottie3DIcon name="mosque" size={68} />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--islamic-gold)] mb-1">
                  Global Sanctuary Directory
                </p>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                  Explore Connected Mosques
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {meta?.total ?? mosques.length} registered sanctuaries broadcasting live Adhan,
                  Iqamah &amp; 4K prayer-hall displays.
                </p>
              </div>
            </div>

            <form className="flex flex-wrap sm:flex-nowrap w-full lg:w-auto items-center gap-2.5">
              <div className="relative flex-1 lg:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  name="search"
                  defaultValue={search ?? ""}
                  placeholder="Search by mosque name or city…"
                  className="h-11 w-full rounded-xl border border-border bg-[var(--input-bg)] pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <select
                name="status"
                defaultValue={status ?? ""}
                aria-label="Filter by status"
                className="h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="">All Status</option>
                <option value="ONLINE">Online Only</option>
                <option value="OFFLINE">Offline</option>
              </select>
              <button
                type="submit"
                className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
              >
                Search
              </button>
            </form>
          </div>
        </div>

        <MosquesDirectoryClient
          mosques={mosques}
          hasSearchFilter={Boolean(search || status || country)}
        />
      </div>
    </div>
  );
}
