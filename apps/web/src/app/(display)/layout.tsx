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
    <div
      className={`fixed inset-0 overflow-hidden bg-[#040907] text-[#f5f2eb] ${orbitron.variable} ${bebas.variable}`}
    >
      {children}
      <OfflineSupport kiosk />
    </div>
  );
}
