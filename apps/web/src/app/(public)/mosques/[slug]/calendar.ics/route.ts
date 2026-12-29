import { buildMosqueCalendar, type CalendarWidget } from "@/lib/mosque-calendar";
import { askApi, pathPart } from "@/lib/server-api";

async function load<T>(path: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await askApi(path, 900);
    return { status: res.status, data: res.ok ? ((await res.json()).data as T) : null };
  } catch {
    return { status: 502, data: null };
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mosque = await load<{ id: string }>(`/mosques/${pathPart(slug)}`);
  if (mosque.status === 404) return new Response("Mosque not found", { status: 404 });
  const widget = mosque.data && (await load<CalendarWidget>(`/mosques/${mosque.data.id}/widget`)).data;
  // An empty calendar would make phones delete every prayer, so report the failure instead.
  if (!widget) return new Response("Prayer times are unavailable right now", { status: 503 });

  return new Response(buildMosqueCalendar(widget), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="prayer-times.ics"`,
      "Cache-Control": "public, max-age=900, stale-while-revalidate=86400",
    },
  });
}
