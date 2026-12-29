"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { AuthHeading, AuthNotice, Field, FormError, PasswordInput } from "@/components/auth/auth-parts";
import { Button, buttonVariants } from "@/components/ui/button";

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters"),
    confirm: z.string().min(1, "Type the password again"),
  })
  .refine((d) => d.password === d.confirm, {
    message: "The two passwords are not the same",
    path: ["confirm"],
  });

type FormData = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    if (!token) {
      setError("This link is not complete. Open it again from your email.");
      return;
    }
    setError("");
    try {
      await api.post("/auth/reset-password", { token, password: data.password });
      setSuccess(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch (err: unknown) {
      setError(apiErrorMessage(err, "We could not save the new password. The link may have expired."));
    }
  };

  if (!token) {
    return (
      <AuthNotice
        icon="security"
        title="This link does not work"
        actions={
          <Link href="/forgot-password" className={buttonVariants({ size: "lg" })}>
            Ask for a new link
          </Link>
        }
      >
        <p>Part of the address is missing. Open the link from your email again, or ask for a new one.</p>
      </AuthNotice>
    );
  }

  if (success) {
    return (
      <AuthNotice icon="key" title="Password changed">
        <p>Taking you to sign in…</p>
      </AuthNotice>
    );
  }

  return (
    <>
      <AuthHeading icon="security" title="Choose a new password" />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Field
          id="new-pass"
          label="New password"
          hint="Mix capital and small letters, a number and a symbol."
          error={errors.password?.message}
        >
          {(control) => <PasswordInput {...control} autoComplete="new-password" {...register("password")} />}
        </Field>
        <Field id="confirm-pass" label="Type it again" error={errors.confirm?.message}>
          {(control) => <PasswordInput {...control} autoComplete="new-password" {...register("confirm")} />}
        </Field>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-5 w-5 animate-spin" />}
          {isSubmitting ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </>
  );
}
