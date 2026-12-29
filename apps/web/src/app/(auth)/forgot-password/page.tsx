"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { AuthHeading, AuthNotice, Field } from "@/components/auth/auth-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const schema = z.object({ email: z.string().email("Enter a valid email address, like name@example.org") });
type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    await api.post("/auth/forgot-password", data).catch(() => null);
    setSent(true);
  };

  if (sent) {
    return (
      <AuthNotice
        icon="key"
        title="Check your email"
        actions={
          <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        }
      >
        <p>If there is an account with that address, we have sent it a link to choose a new password.</p>
      </AuthNotice>
    );
  }

  return (
    <>
      <AuthHeading icon="key" title="Forgot your password?">
        Enter your email and we will send you a link to choose a new one.
      </AuthHeading>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Field id="forgot-email" label="Email" error={errors.email?.message}>
          {(control) => (
            <Input {...control} type="email" autoComplete="email" placeholder="name@example.org" {...register("email")} />
          )}
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
          {isSubmitting ? "Sending…" : "Send the link"}
        </Button>
      </form>

      <p className="mt-8 border-t border-border pt-4">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>
      </p>
    </>
  );
}
