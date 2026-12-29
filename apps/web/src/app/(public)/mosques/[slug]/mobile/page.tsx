import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OfflineSupport } from "@/components/offline-support";
import { WorshipperMobileClient } from "./mobile-client";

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

async function getMosque(slug: string) {
  const res = await fetch(`${getServerApiBase()}/mosques/${slug}`, { next: { revalidate: 120 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch mosque");
  const json = await res.json();
  return json.data;
}

async function getWidget(mosqueId: string) {
  const res = await fetch(`${getServerApiBase()}/mosques/${mosqueId}/widget`, {
    next: { revalidate: 30 },
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.data;
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const mosque = await getMosque(slug);
  if (!mosque) return { title: "Mosque not found" };
  return {
    title: `${mosque.name} — Live Prayer Times & Sanctuary Guide`,
    description: `Live Adhan & Iqamah prayer schedule, Qibla bearing, announcements, and community events for ${mosque.name}.`,
  };
}

export default async function MosqueMobileCompanionPage({ params }: Props) {
  const { slug } = await params;
  const mosque = await getMosque(slug);
  if (!mosque) notFound();

  const widget = await getWidget(mosque.id);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Mosque",
    name: mosque.name,
    address: {
      "@type": "PostalAddress",
      streetAddress: mosque.address ?? undefined,
      addressLocality: mosque.city ?? undefined,
      postalCode: mosque.zipcode ?? undefined,
      addressCountry: mosque.countryCode ?? undefined,
    },
    geo:
      typeof mosque.latitude === "number" && typeof mosque.longitude === "number"
        ? {
            "@type": "GeoCoordinates",
            latitude: mosque.latitude,
            longitude: mosque.longitude,
          }
        : undefined,
    telephone: mosque.phone ?? undefined,
    url: mosque.website ?? undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        // "<" is escaped so a mosque name cannot close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <WorshipperMobileClient mosque={mosque} widget={widget} />
      <OfflineSupport />
    </>
  );
}
