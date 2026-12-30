import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useBrand } from "@/components/brand";
import { logoOn } from "@/lib/brand";
import { MessageTicker } from "./kiosk-ticker";
import { THEME_PALETTES, u, ut, type ThemePalette } from "./kiosk-theme";

export interface KioskControl {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
}

/** Staff controls. They appear with the pointer and vanish with it, so the screen stays clean. */
export function KioskControls({ hidden, items }: { hidden: boolean; items: KioskControl[] }) {
  const className =
    "flex h-11 w-11 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-white/15 [&_svg]:h-5 [&_svg]:w-5";
  return (
    <div
      className={`fixed right-4 top-4 z-40 flex items-center gap-1 rounded-full bg-[#06140f]/90 p-1 text-white shadow-xl transition-opacity duration-300 focus-within:pointer-events-auto focus-within:opacity-100 ${
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {items.map((it) =>
        it.href ? (
          <Link key={it.label} href={it.href} title={it.label} aria-label={it.label} className={className}>
            {it.icon}
          </Link>
        ) : (
          <button key={it.label} type="button" onClick={it.onClick} title={it.label} aria-label={it.label} className={className}>
            {it.icon}
          </button>
        )
      )}
    </div>
  );
}

/** How long a message takes to pass by once. */
export const tickerSeconds = (text: string) => Math.max(34, text.length / 5);

/** Scrolls only when the message is too long to stand still. */
export function KioskTicker({ text, limit = 90 }: { text: string; limit?: number }) {
  if (text.length < limit) return <>{text}</>;
  return (
    <div className="marquee-track" style={{ animationDuration: `${tickerSeconds(text)}s` }}>
      <span style={{ paddingRight: u(8) }}>{text}</span>
      <span style={{ paddingRight: u(8) }} aria-hidden="true">
        {text}
      </span>
    </div>
  );
}

/** The logo of the site, or its name while it has none. `size` is its height in units of `u`. */
export function BrandSign({ size, palette }: { size: number; palette: Pick<ThemePalette, "footerBg"> }) {
  const brand = useBrand();
  const logo = logoOn(palette.footerBg === THEME_PALETTES.light.footerBg ? "light" : "dark", brand);
  return logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- of any size, and SVG files too
    <img
      src={logo}
      alt={brand.name}
      className="w-auto shrink-0 object-contain"
      style={{ height: u(size), maxWidth: u(size * 5) }}
    />
  ) : (
    <span className="shrink-0 whitespace-nowrap font-semibold leading-none" style={{ fontSize: ut(size * 0.8) }}>
      {brand.name}
    </span>
  );
}

export function KioskFooter({
  palette,
  qrUrl,
  qrLabel,
  messages,
  end,
}: {
  palette: Pick<ThemePalette, "border" | "footerBg" | "gold" | "textSecondary">;
  qrUrl?: string | null;
  /** What the QR code is for. Without it, the brand stands there. */
  qrLabel?: string;
  messages: string[];
  end?: ReactNode;
}) {
  const fact = { fontSize: ut(1.25), color: palette.textSecondary };
  return (
    <footer
      className="relative z-10 flex shrink-0 items-center"
      style={{
        borderTop: `1px solid ${palette.border}`,
        background: palette.footerBg,
        gap: u(2),
        padding: `${u(0.45)} ${u(2.4)}`,
      }}
    >
      {qrUrl && (
        <div className="flex shrink-0 items-center" style={{ gap: u(0.9) }}>
          <div className="rounded-lg bg-white" style={{ padding: u(0.3), width: `max(44px, ${u(3.5)})` }}>
            <QRCodeSVG value={qrUrl} bgColor="#ffffff" fgColor="#061611" level="M" className="h-auto w-full" />
          </div>
          {qrLabel ? <span style={fact}>{qrLabel}</span> : <BrandSign size={2.4} palette={palette} />}
        </div>
      )}
      <div
        className="min-w-0 flex-1 font-medium"
        style={{ fontSize: ut(2.7), "--ticker-star": palette.gold } as CSSProperties}
      >
        <MessageTicker messages={messages} />
      </div>
      {end && (
        <span className="hidden shrink-0 md:inline" style={fact}>
          {end}
        </span>
      )}
    </footer>
  );
}
