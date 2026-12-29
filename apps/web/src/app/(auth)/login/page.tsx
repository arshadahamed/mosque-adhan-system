"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { useBrand } from "@/components/brand";
import { useAuthStore } from "@/store/auth";
import { AuthHeading, Field, FormError, PasswordInput } from "@/components/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address, like name@example.org"),
  password: z.string().min(1, "Enter your password"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { name: siteName } = useBrand();
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [error, setError] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const completeSignIn = (
    user: { id: string; email: string; role: string },
    accessToken: string
  ) => {
    setAuth(user, accessToken);
    const from = searchParams.get("from");
    const safeFrom =
      from && from.startsWith("/") && !from.startsWith("//") && !from.startsWith("/\\")
        ? from
        : null;
    router.push(safeFrom ?? "/dashboard");
  };

  const onSubmit = async (data: LoginFormData) => {
    setError("");
    try {
      const res = await api.post("/auth/login", data);
      const payload = res.data.data as
        | { requiresTwoFactor: true; mfaToken: string }
        | { accessToken: string; user: { id: string; email: string; role: string } };

      if ("requiresTwoFactor" in payload && payload.requiresTwoFactor) {
        setMfaChallenge(payload.mfaToken);
        setTotpCode("");
        return;
      }

      if ("accessToken" in payload && payload.user) {
        completeSignIn(payload.user, payload.accessToken);
      }
    } catch (err: unknown) {
      setError(apiErrorMessage(err, "We could not sign you in. Check your connection and try again."));
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge || totpCode.trim().length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError("");
    setVerifyingMfa(true);
    try {
      const res = await api.post("/auth/2fa/verify", {
        mfaToken: mfaChallenge,
        code: totpCode.trim(),
      });
      const { accessToken, user } = res.data.data;
      completeSignIn(user, accessToken);
    } catch (err: unknown) {
      setError(apiErrorMessage(err, "That code did not work. Wait for a new one and try again."));
    } finally {
      setVerifyingMfa(false);
    }
  };

  if (mfaChallenge) {
    return (
      <div key="code" className="animate-fadeIn">
        <AuthHeading icon="security" title="Enter your code">
          Open your authenticator app and type the 6-digit code it shows for {siteName}.
        </AuthHeading>

        <form onSubmit={handleMfaSubmit} className="space-y-5" noValidate>
          <Field id="totp-code" label="6-digit code">
            {(control) => (
              <Input
                {...control}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                dir="ltr"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={cn(control.className, "h-14 text-center text-2xl font-semibold tracking-[0.4em]")}
              />
            )}
          </Field>

          <FormError>{error}</FormError>

          <Button type="submit" size="lg" className="w-full" disabled={verifyingMfa || totpCode.length !== 6}>
            {verifyingMfa && <Loader2 className="h-5 w-5 animate-spin" />}
            {verifyingMfa ? "Checking…" : "Continue"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full"
            onClick={() => {
              setMfaChallenge(null);
              setError("");
            }}
          >
            <ArrowLeft className="h-4 w-4" />
            Use a different account
          </Button>
        </form>
      </div>
    );
  }

  return (
    <>
      <AuthHeading icon="mosque" title="Welcome back">
        Sign in to look after your mosque&apos;s times and screens.
      </AuthHeading>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Field id="login-email" label="Email" error={errors.email?.message}>
          {(control) => (
            <Input {...control} type="email" autoComplete="email" placeholder="name@example.org" {...register("email")} />
          )}
        </Field>

        <div>
          <Field id="login-password" label="Password" error={errors.password?.message}>
            {(control) => <PasswordInput {...control} autoComplete="current-password" {...register("password")} />}
          </Field>
          <Link
            href="/forgot-password"
            className="mt-1 inline-flex min-h-11 items-center text-[15px] font-medium text-primary underline-offset-4 hover:underline"
          >
            Forgot your password?
          </Link>
        </div>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
          {isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-8 border-t border-border pt-4 text-base text-muted-foreground">
        New here?{" "}
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </>
  );
}
