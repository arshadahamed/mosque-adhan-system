import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { askApi, pathPart } from "@/lib/server-api";
import { MosqueMessagesClient } from "./messages-client";

async function getMosque(slug: string) {
  const res = await askApi(`/mosques/${pathPart(slug)}`, 120);
  if (!res.ok) return null;
  const json = await res.json();
  return json.data;
}

async function getWidget(mosqueId: string) {
  const res = await askApi(`/mosques/${mosqueId}/widget`, 30);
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
