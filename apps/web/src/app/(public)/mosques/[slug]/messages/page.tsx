import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MosqueMessagesClient } from "./messages-client";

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
  if (!res.ok) return null;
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
    title: `${mosque.name} — Public Messages & Announcements Board`,
    description: `Official announcements, photo and video broadcasts, flash notices, and upcoming community events for ${mosque.name}.`,
  };
}

export default async function MosquePublicMessagesPage({ params }: Props) {
  const { slug } = await params;
  const mosque = await getMosque(slug);
  if (!mosque) notFound();

  const widget = await getWidget(mosque.id);

  return <MosqueMessagesClient mosque={mosque} widget={widget} />;
}
