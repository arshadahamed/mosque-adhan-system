import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mawaqit Smart Mosque & Prayer Display",
    short_name: "Mawaqit",
    description:
      "Adhan and iqamah times, the qibla direction and announcements from your mosque.",
    start_url: "/mosques",
    display: "standalone",
    background_color: "#04120d",
    theme_color: "#0b6e4f",
    orientation: "any",
    categories: ["lifestyle", "utilities", "education"],
    icons: [
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
