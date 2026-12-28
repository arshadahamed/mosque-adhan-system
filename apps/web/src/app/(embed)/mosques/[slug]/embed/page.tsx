import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { EmbedWidgetClient } from "./embed-client";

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
  const res = await fetch(`${getServerApiBase()}/mosques/${slug}`, { next: { revalidate: 180 } });
  if (res.status === 404) return null;
  if (!res.ok) return null;
  const json = await res.json();
  return json.data;
}

async function getWidget(mosqueId: string) {
  const res = await fetch(`${getServerApiBase()}/mosques/${mosqueId}/widget`, {
    next: { revalidate: 60 },
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.data;
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    theme?: string;
    iqama?: string;
    hijri?: string;
    jumua?: string;
    donate?: string;
  }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const mosque = await getMosque(slug);
  if (!mosque) return { title: "Mosque Widget" };
  return { title: `${mosque.name} — Prayer Times Widget` };
}

export default async function MosqueEmbedWidgetPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  const mosque = await getMosque(slug);
  if (!mosque) notFound();

  const widget = await getWidget(mosque.id);

  return (
    <EmbedWidgetClient
      mosque={mosque}
      widget={widget}
      themeParam={query.theme}
      showIqama={query.iqama !== "0"}
      showHijri={query.hijri !== "0"}
      showJumua={query.jumua !== "0"}
      showDonate={query.donate !== "0"}
    />
  );
}
