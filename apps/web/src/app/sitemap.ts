import type { MetadataRoute } from "next";

function getServerApiBase(): string {
  if (process.env.API_INTERNAL_URL) {
    return `${process.env.API_INTERNAL_URL.replace(/\/$/, "")}/api/v1`;
  }
  const pub = process.env.NEXT_PUBLIC_API_URL;
  if (pub && /^https?:\/\//.test(pub)) {
    return pub.replace(/\/$/, "");
  }
  return "http://localhost:4000/api/v1";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/mosques`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/api-docs`, changeFrequency: "weekly", priority: 0.6 },
  ];

  try {
    const res = await fetch(`${getServerApiBase()}/mosques?status=ONLINE&limit=100`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{ slug: string; updatedAt?: string }>;
      };
      for (const m of json.data ?? []) {
        const lastModified = m.updatedAt ? new Date(m.updatedAt) : new Date();
        entries.push(
          {
            url: `${baseUrl}/mosques/${m.slug}/mobile`,
            lastModified,
            changeFrequency: "hourly",
            priority: 0.85,
          },
          {
            url: `${baseUrl}/mosques/${m.slug}`,
            lastModified,
            changeFrequency: "daily",
            priority: 0.8,
          },
          {
            url: `${baseUrl}/mosques/${m.slug}/eid`,
            lastModified,
            changeFrequency: "weekly",
            priority: 0.7,
          },
          {
            url: `${baseUrl}/mosques/${m.slug}/messages`,
            lastModified,
            changeFrequency: "hourly",
            priority: 0.75,
          }
        );
      }
    }
  } catch {
    // Graceful fallback when API is offline during static generation
  }

  return entries;
}
