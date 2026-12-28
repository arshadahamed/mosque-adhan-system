import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mawaqit Smart Mosque & Prayer Display",
    short_name: "Mawaqit",
    description:
      "Live Islamic prayer schedules, Qibla compass, autonomous 4K Adhan & Iqamah displays, and community announcements.",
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
