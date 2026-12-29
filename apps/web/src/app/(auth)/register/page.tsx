"use client";

import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { AuthHeading, AuthNotice, Field, FormError, PasswordInput } from "@/components/auth/auth-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBrand } from "@/components/brand";
import { cn } from "@/lib/utils";

const registerSchema = z.object({
  firstName: z.string().max(60).optional(),
  lastName: z.string().max(60).optional(),
  email: z.string().email("Enter a valid email address, like name@example.org"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must include an uppercase letter")
    .regex(/[a-z]/, "Must include a lowercase letter")
    .regex(/[0-9]/, "Must include a digit")
    .regex(/[^A-Za-z0-9]/, "Must include a special character"),
});

type RegisterFormData = z.infer<typeof registerSchema>;

const PASSWORD_RULES = [
  { label: "8 characters or more", test: (p: string) => p.length >= 8 },
  { label: "A capital letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "A small letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "A number", test: (p: string) => /[0-9]/.test(p) },
  { label: "A symbol, like ! or #", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export default function RegisterPage() {
  const { name: siteName } = useBrand();
  const [successEmail, setSuccessEmail] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsMissing, setTermsMissing] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    },
  });

  const { data: platform } = useQuery({
    queryKey: ["platform-global-settings"],
    queryFn: async () => (await api.get("/settings")).data.data as { registrationOpen?: boolean },
    staleTime: 60_000,
  });

  const passwordValue = useWatch({ control, name: "password" }) ?? "";

  const onSubmit = async (data: RegisterFormData) => {
    if (!termsAccepted) {
      setTermsMissing(true);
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
      setError(apiErrorMessage(err, "We could not create your account. Check your connection and try again."));
    }
  };

  if (successEmail) {
    return (
      <AuthNotice
        icon="bell"
        title="Check your email"
        actions={
          <>
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              Go to sign in
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/verify-email" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Send the link again
            </Link>
          </>
        }
      >
        <p>
          We sent a link to <span className="break-words font-semibold text-foreground">{successEmail}</span>. Open it
          to confirm your address.
        </p>
        <p>Then sign in and add your mosque. It goes public once a site administrator has approved it.</p>
      </AuthNotice>
    );
  }

  if (platform?.registrationOpen === false) {
    return (
      <AuthNotice
        icon="key"
        title="New accounts are closed"
        actions={
          <Link href="/login" className={buttonVariants({ size: "lg" })}>
            Sign in instead
          </Link>
        }
      >
        <p>
          The administrator is not accepting new sign-ups right now. If you help run a mosque that is already here, ask
          its admin to add you.
        </p>
      </AuthNotice>
    );
  }

  return (
    <>
      <AuthHeading icon="mosque" title="Create your account">
        For the people who look after a mosque&apos;s prayer times.
        <span className="lg:hidden">
          {" "}
          Add your mosque straight away. It goes public once a site administrator has approved it.
        </span>
      </AuthHeading>

      <form onSubmit={handleSubmit(onSubmit, () => setTermsMissing(!termsAccepted))} className="space-y-4" noValidate>
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
          <Field id="reg-first" label="First name" optional error={errors.firstName?.message}>
            {(control) => <Input {...control} autoComplete="given-name" {...register("firstName")} />}
          </Field>
          <Field id="reg-last" label="Last name" optional error={errors.lastName?.message}>
            {(control) => <Input {...control} autoComplete="family-name" {...register("lastName")} />}
          </Field>
        </div>

        <Field
          id="reg-email"
          label="Email"
          hint="We send a link here to confirm it is you."
          error={errors.email?.message}
        >
          {(control) => (
            <Input {...control} type="email" autoComplete="email" placeholder="name@example.org" {...register("email")} />
          )}
        </Field>

        <div>
          <Field id="reg-password" label="Password">
            {(control) => (
              <PasswordInput
                {...control}
                aria-invalid={Boolean(errors.password)}
                aria-describedby="reg-password-rules"
                autoComplete="new-password"
                {...register("password")}
              />
            )}
          </Field>
          <ul id="reg-password-rules" className="mt-2.5 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(passwordValue);
              const missed = !met && Boolean(errors.password);
              return (
                <li
                  key={rule.label}
                  className={cn(
                    "flex items-center gap-2 transition-colors duration-200",
                    met ? "text-primary" : missed ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      met ? "border-primary bg-primary text-primary-foreground" : "border-current opacity-60"
                    )}
                  >
                    {met && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  {rule.label}
                  <span className="sr-only">{met ? "(done)" : "(needed)"}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <label
            htmlFor="reg-terms"
            className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-base leading-relaxed text-foreground"
          >
            <input
              id="reg-terms"
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => {
                setTermsAccepted(e.target.checked);
                setTermsMissing(isSubmitted && !e.target.checked);
              }}
              aria-invalid={termsMissing}
              aria-describedby={termsMissing ? "reg-terms-note" : undefined}
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
            I will use {siteName} for real mosque and community times, and I accept the terms of service.
          </label>
          {termsMissing && (
            <p id="reg-terms-note" role="alert" className="mt-1 text-sm font-medium text-red-700 dark:text-red-400">
              Tick the box to continue.
            </p>
          )}
        </div>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
          {isSubmitting ? "Creating your account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-8 border-t border-border pt-4 text-base text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </>
  );
}
