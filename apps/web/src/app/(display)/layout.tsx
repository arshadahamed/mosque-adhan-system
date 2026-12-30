import { OfflineSupport } from "@/components/offline-support";

export default function DisplayLayout({ children }: { children: React.ReactNode }) {
  return (
    // Whoever chose Arabic on the website and opens a screen from there would otherwise see every time reversed.
    <div
      lang="en"
      dir="ltr"
      className="fixed inset-0 overflow-hidden bg-[#040907] text-[#f5f2eb]"
    >
      {children}
      <OfflineSupport kiosk />
    </div>
  );
}
