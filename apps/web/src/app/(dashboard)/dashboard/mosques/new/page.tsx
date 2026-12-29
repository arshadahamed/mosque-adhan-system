"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Compass, LocateFixed } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { Field, FormError } from "@/components/auth/auth-parts";
import { api, apiErrorMessage, refreshAccessTokenSingleFlight } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { calculateQiblaBearing, formatCompassDirection } from "@/lib/display-utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { AccordionSection } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

const LOCATION_NEEDED = "Press Find location, or type the number";

const coordinate = (limit: number) =>
  z
    .number({ invalid_type_error: LOCATION_NEEDED, required_error: LOCATION_NEEDED })
    .min(-limit, `Use a number from -${limit} to ${limit}`)
    .max(limit, `Use a number from -${limit} to ${limit}`);

const schema = z.object({
  name: z.string().trim().min(2, "Enter the mosque's name"),
  slug: z
    .string()
    .regex(/^[a-z0-9-]{2,}$/, "Use small letters, numbers and hyphens, like al-azhar-colombo")
    .or(z.literal("")),
  type: z.enum(["MOSQUE", "MUSALLA", "HOME"]),
  address: z.string().trim().min(2, "Enter the street address"),
  city: z.string().trim().min(1, "Enter the city"),
  zipcode: z.string(),
  countryCode: z.string().trim().regex(/^[A-Za-z]{2}$/, "Use the two-letter code, like LK or GB"),
  latitude: coordinate(90),
  longitude: coordinate(180),
  timezone: z.string().trim().min(1, "Enter the time zone, like Asia/Colombo"),
  phone: z.string(),
  email: z.string().email("Enter a valid email address, like name@example.org").or(z.literal("")),
  website: z
    .string()
    .url("Enter the full address, starting with https://")
    .regex(/^https?:\/\//i, "Enter the full address, starting with https://")
    .or(z.literal("")),
  associationName: z.string(),
});

type FormData = z.infer<typeof schema>;

const FACILITIES = [
  { key: "wudu", label: "Wudu area", desc: "A place to make ablution" },
  { key: "womenSpace", label: "Women's prayer hall", desc: "A separate space for women" },
  { key: "parking", label: "Parking", desc: "Parking spaces at the mosque" },
  { key: "handicap", label: "Wheelchair access", desc: "A step-free way in" },
  { key: "quranClasses", label: "Quran classes", desc: "Lessons for children or adults" },
  { key: "funeralServices", label: "Funeral services", desc: "Help with washing and burial" },
  { key: "foodBank", label: "Food bank", desc: "Food or other help for people in need" },
  { key: "counsellingServices", label: "Counselling", desc: "Someone to talk to" },
];

const browserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
};

export default function NewMosquePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [facilities, setFacilities] = useState<Record<string, boolean>>({});

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      slug: "",
      type: "MOSQUE",
      address: "",
      city: "",
      zipcode: "",
      countryCode: "",
      timezone: browserTimezone(),
      phone: "",
      email: "",
      website: "",
      associationName: "",
    },
  });

  const city = useWatch({ control, name: "city" }) ?? "";
  const latitude = useWatch({ control, name: "latitude" });
  const longitude = useWatch({ control, name: "longitude" });
  const located = Number.isFinite(latitude) && Number.isFinite(longitude);
  const qibla = located ? calculateQiblaBearing(latitude, longitude) : null;

  const findLocation = async () => {
    if (!city.trim()) return;
    setLocating(true);
    setLocationNote("");
    try {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.trim())}&count=1&language=en&format=json`
      );
      const place = (await r.json()).results?.[0];
      if (!place) {
        setLocationNote("We could not find that city. Type the numbers below; most map apps show them.");
        return;
      }
      const found = { shouldValidate: true, shouldDirty: true };
      setValue("latitude", Number(place.latitude.toFixed(5)), found);
      setValue("longitude", Number(place.longitude.toFixed(5)), found);
      if (place.timezone) setValue("timezone", place.timezone, found);
      if (place.country_code) setValue("countryCode", place.country_code.toUpperCase(), found);
      setLocationNote(`Found ${[place.name, place.country].filter(Boolean).join(", ")}. If that is another place, correct the numbers below.`);
    } catch {
      setLocationNote("We could not look up the city. Try again, or type the numbers below.");
    } finally {
      setLocating(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      const res = await api.post("/mosques", {
        ...data,
        countryCode: data.countryCode.toUpperCase(),
        facilities,
      });
      // Adding a first mosque makes the account a mosque admin; a new token carries that.
      if (user?.role === "PUBLIC" || user?.role === "STAFF") {
        await refreshAccessTokenSingleFlight().catch(() => null);
      }
      queryClient.invalidateQueries({ queryKey: ["admin-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mosques"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview-stats"] });
      router.push(`/dashboard/mosques/${res.data.data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err, "The mosque could not be added. Check your connection and try again."));
    }
  };

  return (
    <div className="max-w-3xl space-y-6 pb-12">
      <PageTitle
        icon="mosque"
        title="Add a mosque"
        description={
          user?.role === "SUPER_ADMIN"
            ? "The location sets the prayer times and the Qibla direction."
            : "Next you open the screen on your TV and send three photos. The public sees your mosque once a site administrator has approved it."
        }
        back={{ href: "/dashboard/mosques", label: "All mosques" }}
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <section aria-labelledby="new-about" className="sanctuary-card space-y-5 rounded-2xl p-5 sm:p-6">
          <h2 id="new-about" className="text-lg font-semibold text-foreground">The mosque</h2>
          <Field id="new-name" label="Name" error={errors.name?.message}>
            {(c) => <Input {...c} autoComplete="organization" {...register("name")} />}
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="new-type" label="Type">
              {({ className, ...c }) => (
                <select
                  {...c}
                  {...register("type")}
                  className={cn(
                    className,
                    "w-full cursor-pointer rounded-xl border bg-[var(--input-bg)] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  )}
                >
                  <option value="MOSQUE">Mosque</option>
                  <option value="MUSALLA">Musalla</option>
                  <option value="HOME">Home prayer space</option>
                </select>
              )}
            </Field>
            <Field
              id="new-slug"
              label="Page address"
              optional
              hint="The end of its web link. Leave it empty and we make one from the name."
              error={errors.slug?.message}
            >
              {(c) => <Input {...c} autoCapitalize="none" spellCheck={false} {...register("slug")} />}
            </Field>
          </div>
          <Field id="new-association" label="Association or organisation" optional>
            {(c) => <Input {...c} {...register("associationName")} />}
          </Field>
        </section>

        <section aria-labelledby="new-place" className="sanctuary-card space-y-5 rounded-2xl p-5 sm:p-6">
          <h2 id="new-place" className="text-lg font-semibold text-foreground">Where it is</h2>
          <Field id="new-address" label="Street address" error={errors.address?.message}>
            {(c) => <Input {...c} autoComplete="street-address" {...register("address")} />}
          </Field>
          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:gap-3">
            <Field
              id="new-city"
              label="City"
              hint="Find location fills in the country, time zone and map position."
              error={errors.city?.message}
            >
              {(c) => <Input {...c} autoComplete="address-level2" {...register("city")} />}
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={locating || !city.trim()}
              onClick={findLocation}
              className="h-12 text-base sm:mt-[30px]"
            >
              <LocateFixed size={18} aria-hidden="true" />
              {locating ? "Looking…" : "Find location"}
            </Button>
          </div>
          <p role="status" className={cn("text-[15px] font-medium text-foreground", !locationNote && "sr-only")}>
            {locationNote}
          </p>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="new-zip" label="Postal code" optional>
              {(c) => <Input {...c} autoComplete="postal-code" {...register("zipcode")} />}
            </Field>
            <Field id="new-country" label="Country code" error={errors.countryCode?.message}>
              {(c) => (
                <Input {...c} maxLength={2} {...register("countryCode")} className={cn(c.className, "uppercase")} />
              )}
            </Field>
            <Field id="new-timezone" label="Time zone" error={errors.timezone?.message}>
              {(c) => <Input {...c} autoCapitalize="none" spellCheck={false} {...register("timezone")} />}
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="new-lat" label="Latitude" error={errors.latitude?.message}>
              {(c) => (
                <Input {...c} type="number" step="any" inputMode="decimal" {...register("latitude", { valueAsNumber: true })} />
              )}
            </Field>
            <Field id="new-lng" label="Longitude" error={errors.longitude?.message}>
              {(c) => (
                <Input {...c} type="number" step="any" inputMode="decimal" {...register("longitude", { valueAsNumber: true })} />
              )}
            </Field>
          </div>
          <p className="flex items-center gap-2 text-[15px] text-muted-foreground">
            <Compass size={18} className="shrink-0 text-primary" aria-hidden="true" />
            {qibla === null
              ? "Prayer times and the Qibla direction are worked out from this position."
              : `The Qibla from here is ${qibla}° ${formatCompassDirection(qibla)}.`}
          </p>
        </section>

        <section aria-labelledby="new-contact" className="sanctuary-card space-y-5 rounded-2xl p-5 sm:p-6">
          <div>
            <h2 id="new-contact" className="text-lg font-semibold text-foreground">Contact</h2>
            <p className="mt-1 text-[15px] text-muted-foreground">
              The phone number and website are shown on the mosque&apos;s page. They also help us confirm it.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="new-phone" label="Phone" optional>
              {(c) => <Input {...c} type="tel" autoComplete="tel" {...register("phone")} />}
            </Field>
            <Field id="new-email" label="Email" optional error={errors.email?.message}>
              {(c) => <Input {...c} type="email" autoComplete="email" {...register("email")} />}
            </Field>
          </div>
          <Field id="new-website" label="Website" optional error={errors.website?.message}>
            {(c) => <Input {...c} type="url" autoComplete="url" placeholder="https://" {...register("website")} />}
          </Field>
        </section>

        <AccordionSection title="Facilities" defaultOpen>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FACILITIES.map(({ key, label, desc }) => (
              <div key={key} className="flex items-start gap-3">
                <YesNoToggle
                  id={`new-${key}`}
                  value={!!facilities[key]}
                  onChange={() => setFacilities((prev) => ({ ...prev, [key]: !prev[key] }))}
                />
                <label htmlFor={`new-${key}`} className="cursor-pointer">
                  <span className="block text-[15px] font-medium text-foreground">{label}</span>
                  <span className="block text-sm text-muted-foreground">{desc}</span>
                </label>
              </div>
            ))}
          </div>
        </AccordionSection>

        <FormError>{error}</FormError>

        <div className="flex flex-wrap gap-3 pt-1">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? "Adding…" : "Add mosque"}
          </Button>
          <Link href="/dashboard/mosques" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
