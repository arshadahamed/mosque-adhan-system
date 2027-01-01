import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getScreen, getScreenMosque } from "@/lib/screen-data";
import { ClassicDisplayClient } from "./classic-client";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mosque = await getScreenMosque((await params).slug);
  return { title: mosque ? `${mosque.name} — Classic Board` : "Mosque not found" };
}

export default async function MosqueClassicDisplayPage({ params }: Props) {
  const screen = await getScreen((await params).slug);
  if (!screen) notFound();
  return <ClassicDisplayClient {...screen} />;
}
