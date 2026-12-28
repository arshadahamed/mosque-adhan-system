"use client";

import { use, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Compass, LocateFixed, MapPin, Save, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  calculateQiblaBearing,
  formatCompassDirection,
  resolveSafeMediaUrl,
} from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { AccordionSection } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

const schema = z.object({
  name: z.string().min(2, "Name required"),
  type: z.enum(["MOSQUE", "MUSALLA", "HOME"]),
  status: z.enum(["ONLINE", "OFFLINE"]),
  address: z.string().min(2, "Address required"),
  city: z.string().min(1, "City required"),
  zipcode: z.string().optional(),
  countryCode: z.string().length(2, "2-letter code"),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  timezone: z.string().min(1, "Timezone required"),
  phone: z.string().optional(),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  website: z.string().url("Invalid URL").optional().or(z.literal("")),
  capacityMen: z.coerce.number().int().min(0).optional(),
  capacityWomen: z.coerce.number().int().min(0).optional(),
  associationName: z.string().optional(),
  logoUrl: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https?:\/\/.+/.test(v) || /^\/[a-zA-Z0-9._/-]+$/.test(v),
      "Must be a valid http(s) URL or uploaded media path"
    )
    .optional(),
  paymentUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
});

type FormData = z.infer<typeof schema>;

interface EditableMosque {
  name: string;
  type: "MOSQUE" | "MUSALLA" | "HOME";
  status: "ONLINE" | "OFFLINE";
  address: string;
  city: string;
  zipcode?: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  capacityMen?: number | null;
  capacityWomen?: number | null;
  associationName?: string | null;
  logoUrl?: string | null;
  paymentUrl?: string | null;
  facilities?: Record<string, boolean> | null;
}

const FACILITIES_LIST = [
  { key: "wudu", altKey: "wuduFacilities", label: "Wudu Facilities", desc: "Ablution area on-site" },
  { key: "womenSpace", altKey: "womenSection", label: "Women's Prayer Hall", desc: "Dedicated sanctuary space for sisters" },
  { key: "parking", altKey: "parking", label: "Parking", desc: "On-site or adjacent congregation parking" },
  { key: "handicap", altKey: "wheelchairAccess", label: "Wheelchair Accessible", desc: "Step-free entrance and prayer access" },
  { key: "quranClasses", altKey: "quranClasses", label: "Quranic & Madrasa Classes", desc: "Educational programs for children & adults" },
  { key: "funeralServices", altKey: "funeralServices", label: "Janazah / Funeral Services", desc: "Ghusl and funeral coordination" },
  { key: "foodBank", altKey: "foodBank", label: "Community Charity / Food Bank", desc: "Sadaqah & food assistance" },
  { key: "counsellingServices", altKey: "counsellingServices", label: "Imam Counselling", desc: "Family & spiritual guidance" },
];

export default function EditMosquePage({ params }: Props) {
  const { id } = use(params);
  const { accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMsg, setGeoMsg] = useState("");
  const [facilities, setFacilities] = useState<Record<string, boolean>>({});
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const { data: mosque, isLoading } = useQuery({
    queryKey: ["mosque", id],
    queryFn: async () => {
      const res = await api.get(`/mosques/${id}`);
      return res.data.data as EditableMosque;
    },
    enabled: !!accessToken,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const logoUrlValue = useWatch({ control, name: "logoUrl" });
  const cityValue = useWatch({ control, name: "city" }) ?? "";
  const latValue = Number(useWatch({ control, name: "latitude" }) ?? 0);
  const lngValue = Number(useWatch({ control, name: "longitude" }) ?? 0);

  useEffect(() => {
    if (mosque) {
      reset({
        name: mosque.name,
        type: mosque.type ?? "MOSQUE",
        status: mosque.status === "ONLINE" ? "ONLINE" : "OFFLINE",
        address: mosque.address,
        city: mosque.city,
        zipcode: mosque.zipcode ?? "",
        countryCode: mosque.countryCode,
        latitude: mosque.latitude ?? 0,
        longitude: mosque.longitude ?? 0,
        timezone: mosque.timezone,
        phone: mosque.phone ?? "",
        email: mosque.email ?? "",
        website: mosque.website ?? "",
        capacityMen: mosque.capacityMen ?? 0,
        capacityWomen: mosque.capacityWomen ?? 0,
        associationName: mosque.associationName ?? "",
        logoUrl: mosque.logoUrl ?? "",
        paymentUrl: mosque.paymentUrl ?? "",
      });
      const rawFac = mosque.facilities ?? {};
      const normalized: Record<string, boolean> = {};
      for (const f of FACILITIES_LIST) {
        normalized[f.key] = Boolean(rawFac[f.key] || rawFac[f.altKey]);
      }
      setTimeout(() => setFacilities(normalized), 0);
    }
  }, [mosque, reset]);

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
        setGeoMsg(`Located ${first.name}, ${first.country ?? ""} (${first.latitude.toFixed(4)}, ${first.longitude.toFixed(4)})`);
      } else {
        setGeoMsg("No coordinates found for that city — enter manually.");
      }
    } catch {
      setGeoMsg("Could not reach geocoding service — enter coordinates manually.");
    } finally {
      setGeoLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setError("");
    setSuccess(false);
    try {
      await api.patch(`/mosques/${id}`, { ...data, facilities });
      setSuccess(true);
      queryClient.invalidateQueries({ queryKey: ["mosque", id] });
      queryClient.invalidateQueries({ queryKey: ["mosque-sidebar", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
    } catch (err: unknown) {
      const msg =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
          ?.error?.message === "string"
          ? (err as { response: { data: { error: { message: string } } } }).response.data.error
              .message
          : "Update failed.";
      setError(msg);
    }
  };

  if (isLoading) return <p className="text-muted-foreground p-6">Loading sanctuary details…</p>;

  const resolvedLogoSrc = resolveSafeMediaUrl(logoUrlValue);
  const showLogoPreview = Boolean(resolvedLogoSrc) && failedLogoUrl !== resolvedLogoSrc;

  const handleUploadLogoFile = async (file: File) => {
    if (!accessToken) return;
    setUploadingLogo(true);
    setError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
      const res = await fetch(`${apiBase}/mosques/${id}/media/upload`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "image/png",
          Authorization: `Bearer ${accessToken}`,
        },
        body: file,
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { url: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.url) {
        throw new Error(json.error?.message || "Logo upload failed");
      }
      setValue("logoUrl", json.data.url, { shouldDirty: true, shouldValidate: true });
      setFailedLogoUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload logo file.");
    } finally {
      setUploadingLogo(false);
    }
  };
  const qiblaDeg = calculateQiblaBearing(
    Number.isFinite(latValue) ? latValue : 0,
    Number.isFinite(lngValue) ? lngValue : 0
  );

  return (
    <div className="max-w-3xl space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href={`/dashboard/mosques/${id}`}
          className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Hub
        </Link>
        <div>
          <h1 className="text-2xl font-black text-foreground">Sanctuary Details &amp; Facilities</h1>
          <p className="text-xs text-muted-foreground">
            Update address, GPS coordinates (for astronomical prayers, Qibla &amp; weather),
            capacities, branding &amp; amenities.
          </p>
        </div>
      </div>

      {showLogoPreview && resolvedLogoSrc && (
        <div className="sanctuary-card rounded-2xl p-5 flex items-center gap-5">
          <div className="relative h-20 w-20 shrink-0 rounded-xl overflow-hidden border border-border bg-muted">
            <Image
              src={resolvedLogoSrc}
              alt="Mosque logo preview"
              fill
              className="object-contain p-1"
              unoptimized
              onError={() => setFailedLogoUrl(resolvedLogoSrc)}
            />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Live Emblem Preview</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Displayed on the 4K kiosk header and public directory.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="sanctuary-card rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Mosque Name *
              </label>
              <Input {...register("name")} />
              {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Type *
              </label>
              <select
                {...register("type")}
                className="w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="MOSQUE">Mosque</option>
                <option value="MUSALLA">Musalla</option>
                <option value="HOME">Home Prayer Space</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Public Directory Status *
              </label>
              <select
                {...register("status")}
                className="w-full h-11 rounded-xl border border-border bg-[var(--input-bg)] px-3 text-sm text-foreground"
              >
                <option value="ONLINE">Online (Publicly visible)</option>
                <option value="OFFLINE">Offline (Draft / Hidden)</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Street Address *
              </label>
              <Input {...register("address")} />
              {errors.address && <p className="text-xs text-red-500">{errors.address.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                City *
              </label>
              <div className="flex gap-2">
                <Input {...register("city")} />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={geoLoading || !cityValue.trim()}
                  onClick={handleLookupCoords}
                  title="Auto-detect GPS coordinates & timezone from city"
                  className="shrink-0 gap-1"
                >
                  <LocateFixed size={14} />
                  {geoLoading ? "…" : "GPS"}
                </Button>
              </div>
              {errors.city && <p className="text-xs text-red-500">{errors.city.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Postal Code
              </label>
              <Input {...register("zipcode")} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Country Code (ISO-2) *
              </label>
              <Input maxLength={2} className="uppercase font-mono" {...register("countryCode")} />
              {errors.countryCode && (
                <p className="text-xs text-red-500">{errors.countryCode.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                IANA Timezone *
              </label>
              <Input className="font-mono" {...register("timezone")} />
              {errors.timezone && <p className="text-xs text-red-500">{errors.timezone.message}</p>}
            </div>

            {/* GPS Coordinates & Live Qibla Verification */}
            <div className="sm:col-span-2 rounded-2xl border border-border bg-surface/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <MapPin size={14} className="text-[var(--islamic-gold)]" />
                  GPS Coordinates (Drives Astronomical Calculator, Qibla &amp; Weather)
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

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Phone
              </label>
              <Input {...register("phone")} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Email
              </label>
              <Input type="email" {...register("email")} />
              {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Website
              </label>
              <Input {...register("website")} placeholder="https://yourmasjid.com" />
              {errors.website && <p className="text-xs text-red-500">{errors.website.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Hall Capacity (Men)
              </label>
              <Input type="number" {...register("capacityMen")} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Hall Capacity (Women)
              </label>
              <Input type="number" {...register("capacityWomen")} />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-border">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--islamic-gold)]">
                Branding &amp; Donations
              </p>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Mosque Emblem / Logo (Upload or URL)
                </label>
                <div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(ev) => {
                      const file = ev.target.files?.[0];
                      if (file) handleUploadLogoFile(file);
                      ev.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="gap-1.5 h-8 text-xs"
                  >
                    <Upload size={12} />
                    {uploadingLogo ? "Uploading…" : "Upload Logo File"}
                  </Button>
                </div>
              </div>
              <Input
                {...register("logoUrl")}
                placeholder="https://cdn.example.com/mosque-logo.png or upload file"
              />
              {errors.logoUrl && <p className="text-xs text-red-500">{errors.logoUrl.message}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Association / Organisation Name
              </label>
              <Input
                {...register("associationName")}
                placeholder="e.g. Al Azhar Islamic Foundation"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Donation / Sadaqah Payment URL (Powers Live TV &amp; Printable QR)
              </label>
              <Input {...register("paymentUrl")} placeholder="https://donate.example.com" />
              {errors.paymentUrl && (
                <p className="text-xs text-red-500">{errors.paymentUrl.message}</p>
              )}
            </div>
          </div>
        </div>

        <AccordionSection title="Sanctuary Facilities & Worshipper Amenities" defaultOpen>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {FACILITIES_LIST.map(({ key, label, desc }) => (
              <div key={key} className="flex items-start gap-3">
                <YesNoToggle
                  value={Boolean(facilities[key])}
                  onChange={(val) => setFacilities((prev) => ({ ...prev, [key]: val }))}
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">{label}</p>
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
        {success && (
          <p className="text-sm text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl font-semibold">
            Mosque details &amp; facilities updated and pushed live to kiosk screens.
          </p>
        )}

        <div className="flex gap-3 pt-1">
          <Button type="submit" disabled={isSubmitting} className="gap-1.5">
            <Save size={15} />
            {isSubmitting ? "Saving…" : "Save Changes"}
          </Button>
          <Link
            href={`/dashboard/mosques/${id}`}
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
