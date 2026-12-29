import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getScreen, getScreenMosque } from "@/lib/screen-data";
import { DisplayClient } from "./display-client";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mosque = await getScreenMosque((await params).slug);
  return { title: mosque ? `${mosque.name} — Live Kiosk Display` : "Mosque not found" };
}

export default async function MosqueDisplayPage({ params }: Props) {
  const screen = await getScreen((await params).slug);
  if (!screen) notFound();
  return <DisplayClient {...screen} />;
}
