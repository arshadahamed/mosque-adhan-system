import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import type { Lottie3DIconName } from "@/lib/lottie-icons";

/** A small mihrab holding the icon, so the admin shares the kiosk's signature shape. */
export function IconNiche({
  icon,
  size = 40,
  play = "hover",
}: {
  icon: Lottie3DIconName;
  size?: number;
  play?: "loop" | "hover" | "still";
}) {
  return (
    <span className="icon-niche" style={{ width: size * 1.45, height: size * 1.6 }}>
      <Lottie3DIcon name={icon} size={size} play={play} />
    </span>
  );
}

/** The heading every admin page opens with. */
export function PageTitle({
  icon,
  title,
  description,
  back,
  badge,
}: {
  icon: Lottie3DIconName;
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  badge?: ReactNode;
}) {
  return (
    <div className="group flex min-w-0 items-center gap-4">
      <IconNiche icon={icon} />
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="mb-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-balance text-2xl font-semibold leading-tight text-foreground sm:text-[28px]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="mt-1 max-w-[65ch] text-[15px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
    </div>
  );
}
