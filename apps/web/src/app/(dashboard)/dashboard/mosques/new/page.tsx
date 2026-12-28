"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Compass, LocateFixed, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { calculateQiblaBearing, formatCompassDirection } from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { AccordionSection } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(2, "Name required"),
  slug: z
    .string()
    .min(2, "Slug must be at least 2 characters")
    .regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers, and hyphens only")
    .optional()
    .or(z.literal("")),
  type: z.enum(["MOSQUE", "MUSALLA", "HOME"]),
  address: z.string().min(2, "Address required"),
  city: z.string().min(1, "City required"),
  zipcode: z.string().optional().or(z.literal("")),
  countryCode: z.string().length(2, "2-letter country code"),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  timezone: z.string().min(1, "Timezone required"),
  phone: z.string().optional().or(z.literal("")),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  website: z.string().url("Invalid URL").optional().or(z.literal("")),
  associationName: z.string().optional().or(z.literal("")),
});

type FormData = z.infer<typeof schema>;

const FACILITIES = [
  { key: "wudu", label: "Wudu Facilities", desc: "Ablution facilities on-site" },
  { key: "womenSpace", label: "Women's Prayer Hall", desc: "Dedicated section for women" },
  { key: "parking", label: "Parking", desc: "Parking space available" },
  { key: "handicap", label: "Wheelchair Accessible", desc: "Step-free wheelchair entrance" },
  { key: "quranClasses", label: "Quranic Classes", desc: "Quranic education programs" },
  { key: "funeralServices", label: "Funeral Services", desc: "Islamic funeral services" },
  { key: "foodBank", label: "Food Bank / Charity", desc: "Community food bank or charity" },
  { key: "counsellingServices", label: "Counselling Services", desc: "Islamic counselling available" },
];

export default function NewMosquePage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMsg, setGeoMsg] = useState("");
  const [facilities, setFacilities] = useState<Record<string, boolean>>({
    wudu: true,
    womenSpace: true,
  });

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: "MOSQUE",
      countryCode: "LK",
      timezone: "Asia/Colombo",
      latitude: 6.9271,
      longitude: 79.8612,
    },
  });

  const nameValue = useWatch({ control, name: "name" }) ?? "";
  const cityValue = useWatch({ control, name: "city" }) ?? "";
  const latValue = Number(useWatch({ control, name: "latitude" }) ?? 0);
  const lngValue = Number(useWatch({ control, name: "longitude" }) ?? 0);

  const autoSlug = nameValue
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");

  const handleLookupCoords = async () => {
    if (!cityValue.trim()) return;
    setGeoLoading(true);
    setGeoMsg("");
    try {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityValue.trim())}&count=1&language=en&format=json`
      );
      const j = await r.json();
      const first = j.results?.[0];
      if (first) {
        setValue("latitude", Number(first.latitude.toFixed(5)));
        setValue("longitude", Number(first.longitude.toFixed(5)));
        if (first.timezone) setValue("timezone", first.timezone);
        if (first.country_code) setValue("countryCode", first.country_code.toUpperCase());
        setGeoMsg(
          `Detected ${first.name}, ${first.country ?? ""} (${first.latitude.toFixed(4)}, ${first.longitude.toFixed(4)})`
        );
      } else {
        setGeoMsg("City not found — please enter coordinates manually.");
      }
    } catch {
      setGeoMsg("Geocoding lookup failed — enter coordinates manually.");
    } finally {
      setGeoLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      const payload = {
        ...data,
        slug: data.slug || autoSlug || undefined,
        facilities,
      };
      const res = await api.post("/mosques", payload);
      router.push(`/dashboard/mosques/${res.data.data.id}`);
    } catch (err: unknown) {
      const msg =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
          ?.error?.message === "string"
          ? (err as { response: { data: { error: { message: string } } } }).response.data.error
              .message
          : "Failed to create mosque.";
      setError(msg);
    }
  };

  const toggleFacility = (key: string) =>
    setFacilities((prev) => ({ ...prev, [key]: !prev[key] }));

  const qiblaDeg = calculateQiblaBearing(
    Number.isFinite(latValue) ? latValue : 0,
    Number.isFinite(lngValue) ? lngValue : 0
  );

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/mosques"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
        <div>
          <h1 className="text-2xl font-black text-foreground">Register New Mosque</h1>
          <p className="text-xs text-muted-foreground">
            Enter your sanctuary address &amp; detect GPS coordinates for accurate astronomical
            prayer times and Qibla compass.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="sanctuary-card rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-xs uppercase text-[var(--islamic-gold)] tracking-widest">
            Sanctuary Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Mosque Name <span className="text-red-500">*</span>
              </label>
              <Input placeholder="Al Azhar Jumma Masjid" className="mt-1" {...register("name")} />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Slug</label>
              <Input
                placeholder={autoSlug || "al-azhar-colombo"}
                className="mt-1"
                {...register("slug")}
              />
              <p className="text-xs text-muted-foreground mt-0.5">
                Auto-generated from name if left blank
              </p>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">
                Type <span className="text-red-500">*</span>
              </label>
              <select
                {...register("type")}
                className="mt-1 w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="MOSQUE">Mosque</option>
                <option value="MUSALLA">Musalla</option>
                <option value="HOME">Home Prayer Space</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Address <span className="text-red-500">*</span>
              </label>
              <Input placeholder="123 Main Street" className="mt-1" {...register("address")} />
              {errors.address && (
                <p className="text-xs text-red-500 mt-1">{errors.address.message}</p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">
                City <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2 mt-1">
                <Input placeholder="Colombo" {...register("city")} />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={geoLoading || !cityValue.trim()}
                  onClick={handleLookupCoords}
                  className="shrink-0 gap-1"
                >
                  <LocateFixed size={14} />
                  {geoLoading ? "…" : "Auto GPS"}
                </Button>
              </div>
              {errors.city && <p className="text-xs text-red-500 mt-1">{errors.city.message}</p>}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Postal Code</label>
              <Input placeholder="00100" className="mt-1" {...register("zipcode")} />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">
                Country Code <span className="text-red-500">*</span>
              </label>
              <Input
                placeholder="LK"
                maxLength={2}
                className="mt-1 uppercase font-mono"
                {...register("countryCode")}
              />
              {errors.countryCode && (
                <p className="text-xs text-red-500 mt-1">{errors.countryCode.message}</p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">
                Timezone <span className="text-red-500">*</span>
              </label>
              <Input placeholder="Asia/Colombo" className="mt-1 font-mono" {...register("timezone")} />
              {errors.timezone && (
                <p className="text-xs text-red-500 mt-1">{errors.timezone.message}</p>
              )}
            </div>

            {/* Coordinates & Live Qibla Preview */}
            <div className="sm:col-span-2 rounded-2xl border border-border bg-surface/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <MapPin size={14} className="text-[var(--islamic-gold)]" />
                  GPS Coordinates (Required for Astronomical Prayers &amp; Weather)
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                  <Compass size={14} />
                  Qibla: {qiblaDeg}° {formatCompassDirection(qiblaDeg)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Latitude</label>
                  <Input
                    type="number"
                    step="0.00001"
                    className="mt-1 font-mono"
                    {...register("latitude")}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">Longitude</label>
                  <Input
                    type="number"
                    step="0.00001"
                    className="mt-1 font-mono"
                    {...register("longitude")}
                  />
                </div>
              </div>
              {geoMsg && <p className="text-xs font-semibold text-primary">{geoMsg}</p>}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Phone</label>
              <Input placeholder="+94 11 000 0000" className="mt-1" {...register("phone")} />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Email</label>
              <Input
                type="email"
                placeholder="mosque@example.com"
                className="mt-1"
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="text-sm font-medium text-foreground">Website</label>
              <Input
                placeholder="https://mosque.example.com"
                className="mt-1"
                {...register("website")}
              />
              {errors.website && (
                <p className="text-xs text-red-500 mt-1">{errors.website.message}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Association / Organisation Name
              </label>
              <Input
                placeholder="Islamic Society of…"
                className="mt-1"
                {...register("associationName")}
              />
            </div>
          </div>
        </div>

        <AccordionSection title="Mosque Facilities & Services" defaultOpen>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FACILITIES.map(({ key, label, desc }) => (
              <div key={key} className="flex items-start gap-3">
                <YesNoToggle value={!!facilities[key]} onChange={() => toggleFacility(key)} />
                <div>
                  <p className="text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </AccordionSection>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
            {error}
          </p>
        )}

        <div className="flex gap-3 pt-1">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create Mosque"}
          </Button>
          <Link href="/dashboard/mosques" className={cn(buttonVariants({ variant: "outline" }))}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
