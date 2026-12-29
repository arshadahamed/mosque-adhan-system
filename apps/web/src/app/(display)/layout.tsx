import { Orbitron, Bebas_Neue } from "next/font/google";
import { OfflineSupport } from "@/components/offline-support";

const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["700", "900"],
  variable: "--font-orbitron",
  display: "swap",
});

const bebas = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-bebas",
  display: "swap",
});

export default function DisplayLayout({ children }: { children: React.ReactNode }) {
  return (
    // Whoever chose Arabic on the website and opens a screen from there would otherwise see every time reversed.
    <div
      lang="en"
      dir="ltr"
      className={`fixed inset-0 overflow-hidden bg-[#040907] text-[#f5f2eb] ${orbitron.variable} ${bebas.variable}`}
    >
      {children}
      <OfflineSupport kiosk />
    </div>
  );
}
