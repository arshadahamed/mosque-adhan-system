"use client";

import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YesNoToggle } from "@/components/ui/toggle";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

const registerSchema = z.object({
  firstName: z.string().max(60).optional(),
  lastName: z.string().max(60).optional(),
  email: z.string().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must include an uppercase letter")
    .regex(/[a-z]/, "Must include a lowercase letter")
    .regex(/[0-9]/, "Must include a digit")
    .regex(/[^A-Za-z0-9]/, "Must include a special character"),
  locale: z.string(),
});

type RegisterFormData = z.infer<typeof registerSchema>;

const PASSWORD_RULES = [
  { label: "8+ characters", test: (p: string) => p.length >= 8 },
  { label: "Uppercase (A–Z)", test: (p: string) => /[A-Z]/.test(p) },
  { label: "Lowercase (a–z)", test: (p: string) => /[a-z]/.test(p) },
  { label: "Number (0–9)", test: (p: string) => /[0-9]/.test(p) },
  { label: "Symbol (!@#$)", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

function extractApiError(err: unknown, fallback: string): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "response" in err &&
    typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error
      ?.message === "string"
  ) {
    return (err as { response: { data: { error: { message: string } } } }).response.data.error
      .message;
  }
  return fallback;
}

export default function RegisterPage() {
  const [successEmail, setSuccessEmail] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      locale: "en",
    },
  });

  const passwordValue = useWatch({ control, name: "password" }) ?? "";
  const passedCount = PASSWORD_RULES.filter((r) => r.test(passwordValue)).length;

  const onSubmit = async (data: RegisterFormData) => {
    if (!termsAccepted) {
      setError("Please accept the sanctuary terms of use to create your account.");
      return;
    }
    setError("");
    try {
      await api.post("/auth/register", {
        email: data.email,
        password: data.password,
        firstName: data.firstName?.trim() || undefined,
        lastName: data.lastName?.trim() || undefined,
      });
      setSuccessEmail(data.email);
    } catch (err: unknown) {
      setError(extractApiError(err, "Registration failed. Please try again."));
    }
  };

  if (successEmail) {
    return (
      <div className="sanctuary-card rounded-3xl p-8 sm:p-10 text-center space-y-5">
        <div className="flex justify-center">
          <Lottie3DIcon name="lantern" size={80} />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)]">
            Verification Dispatched
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground">
            Check your inbox
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
            We sent an activation link to{" "}
            <span className="font-semibold text-foreground">{successEmail}</span>. Verify your
            email address, then sign in to register and configure your mosque.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-opacity"
          >
            Continue to Sign In
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="sanctuary-card rounded-3xl p-7 sm:p-10">
      {/* Header */}
      <div className="flex items-center gap-4 mb-7">
        <Lottie3DIcon name="crescent" size={62} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--islamic-gold)]">
            Sanctuary Onboarding
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            Create your account
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Set up administrator credentials for your mosque or musalla.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* Name Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="reg-first" className="block text-xs font-bold uppercase tracking-wider text-foreground">
              First Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="reg-first"
                placeholder="Mohamed"
                autoComplete="given-name"
                className="pl-10"
                {...register("firstName")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-last" className="block text-xs font-bold uppercase tracking-wider text-foreground">
              Last Name
            </label>
            <Input
              id="reg-last"
              placeholder="Rasheed"
              autoComplete="family-name"
              {...register("lastName")}
            />
          </div>
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <label htmlFor="reg-email" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            Email Address <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="admin@yourmasjid.org"
              className="pl-10"
              {...register("email")}
            />
          </div>
          {errors.email ? (
            <p className="text-xs font-medium text-red-500">{errors.email.message}</p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Used for account verification, security notices, and recovery.
            </p>
          )}
        </div>

        {/* Password + Strength Meter */}
        <div className="space-y-2">
          <label htmlFor="reg-password" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="reg-password"
              type={showPass ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              className="pl-10 pr-11"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {/* 5-Bar Strength Meter */}
          <div className="grid grid-cols-5 gap-1.5 pt-0.5" aria-hidden="true">
            {PASSWORD_RULES.map((rule, idx) => {
              const active = idx < passedCount;
              const barColor =
                passedCount <= 2
                  ? "bg-red-500"
                  : passedCount <= 4
                    ? "bg-amber-500"
                    : "bg-emerald-500";
              return (
                <div
                  key={rule.label}
                  className={cn(
                    "h-1.5 rounded-full transition-colors duration-300",
                    active ? barColor : "bg-muted"
                  )}
                />
              );
            })}
          </div>

          {/* Rule Checklist */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {PASSWORD_RULES.map((rule) => {
              const ok = rule.test(passwordValue);
              return (
                <span
                  key={rule.label}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    ok
                      ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : "border-border bg-surface text-muted-foreground"
                  )}
                >
                  <Check className={cn("h-3 w-3", ok ? "opacity-100" : "opacity-30")} />
                  {rule.label}
                </span>
              );
            })}
          </div>
          {errors.password && passwordValue.length > 0 && (
            <p className="text-xs font-medium text-red-500">{errors.password.message}</p>
          )}
        </div>

        {/* Preferred Language */}
        <div className="space-y-1.5">
          <label htmlFor="reg-locale" className="block text-xs font-bold uppercase tracking-wider text-foreground">
            Preferred Interface Language
          </label>
          <div className="relative">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <select
              id="reg-locale"
              {...register("locale")}
              className="flex h-11 w-full rounded-xl border border-border bg-[var(--input-bg)] pl-10 pr-4 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="en">English</option>
              <option value="ar">العربية (Arabic)</option>
              <option value="fr">Français (French)</option>
              <option value="de">Deutsch (German)</option>
              <option value="tr">Türkçe (Turkish)</option>
            </select>
          </div>
        </div>

        {/* Terms Toggle */}
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface/70 p-3.5">
          <YesNoToggle id="reg-terms" value={termsAccepted} onChange={setTermsAccepted} />
          <label htmlFor="reg-terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
            I agree to use Mawaqit responsibly for authentic mosque &amp; community schedules and
            accept the platform terms of service.
          </label>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-medium text-red-600 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" variant="gold" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Creating sanctuary account…" : "Create Account"}
          {!isSubmitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="mt-6 pt-5 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
        <span>Already registered?</span>
        <Link href="/login" className="font-bold text-primary hover:underline">
          Sign in to your account →
        </Link>
      </div>
    </div>
  );
}
