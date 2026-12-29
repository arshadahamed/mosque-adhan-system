import Link from "next/link";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

export function BrandLink({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg text-xl font-semibold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <Lottie3DIcon name="crescent" size={36} play="hover" />
      Mawaqit
    </Link>
  );
}
