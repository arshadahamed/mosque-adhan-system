import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { describeClash, type IqamahClash } from "@/lib/iqamah-check";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Fixed iqamah times that the adhan will catch up with in the coming year. Leave out `mosqueId`
 * on a page with unsaved edits, so there is no link that would lose them.
 */
export function IqamahClashes({ clashes, mosqueId }: { clashes: IqamahClash[]; mosqueId?: string }) {
  if (clashes.length === 0) return null;
  return (
    <section aria-label="Iqamah times to check" className="rounded-2xl border border-red-500/35 bg-red-500/8 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
          <TriangleAlert size={19} className="shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
          {clashes.length === 1 ? "One iqamah time to check" : `${clashes.length} iqamah times to check`}
        </h2>
        {mosqueId && (
          <Link href={`/dashboard/mosques/${mosqueId}/schedule`} className={cn(buttonVariants({ variant: "outline" }))}>
            Plan a change
          </Link>
        )}
      </div>
      <ul className="mt-2 space-y-1.5 text-[15px] text-foreground">
        {clashes.map((clash) => (
          <li key={`${clash.prayer}-${clash.iqamah}`}>{describeClash(clash)}</li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted-foreground">
        Add a new iqamah from that date in Planned changes, or set the iqamah as minutes after the adhan.
      </p>
    </section>
  );
}
