import type { MetadataRoute } from "next";
import { getBrand } from "@/lib/server-brand";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name, favicon } = await getBrand();
  return {
    name: `${name}: prayer times for your mosque`,
    short_name: name,
    description:
      "Adhan and iqamah times, the qibla direction and announcements from your mosque.",
    start_url: "/mosques",
    display: "standalone",
    background_color: "#04120d",
    theme_color: "#0b6e4f",
    orientation: "any",
    categories: ["lifestyle", "utilities", "education"],
    icons: favicon
      ? [{ src: favicon, sizes: "any" }]
      : [
          { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
          { src: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
        ],
  };
}
