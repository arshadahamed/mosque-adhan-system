"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { AuthNotice, Field } from "@/components/auth/auth-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [result, setResult] = useState<{
    status: "pending" | "success" | "error";
    message: string;
  }>(() =>
    token
      ? { status: "pending", message: "" }
      : { status: "error", message: "" }
  );
  const [resendEmail, setResendEmail] = useState("");
  const [resendBusy, setResendBusy] = useState(false);
  const [resendDone, setResendDone] = useState(false);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim()) return;
    setResendBusy(true);
    try {
      await api.post("/auth/resend-verification", { email: resendEmail.trim().toLowerCase() });
      setResendDone(true);
    } catch {
      setResendDone(true);
    } finally {
      setResendBusy(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .post("/auth/verify-email", { token })
      .then(() => {
        if (!cancelled) setResult({ status: "success", message: "" });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = apiErrorMessage(err, "We could not confirm your email. The link may have expired.");
        setResult({ status: "error", message: msg });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (result.status === "pending") {
    return (
      <AuthNotice icon="hourglass" title="Confirming your email…">
        <p>This takes a moment.</p>
      </AuthNotice>
    );
  }

  if (result.status === "success") {
    return (
      <AuthNotice
        icon="key"
        title="Your email is confirmed"
        actions={
          <Link href="/login" className={buttonVariants({ size: "lg" })}>
            Go to sign in
          </Link>
        }
      >
        <p>Sign in to add your mosque. It goes public once a site administrator has approved it.</p>
      </AuthNotice>
    );
  }

  return (
    <>
      {/* No message means the page was opened to ask for a link, not from one. */}
      <AuthNotice icon="bell" title={result.message ? "This link did not work" : "Confirm your email"}>
        {result.message && <p>{result.message}</p>}
        <p>
          {resendDone
            ? "If that address has an account waiting to be confirmed, a new link is on its way."
            : "Enter the address you signed up with and we will send a new link."}
        </p>
      </AuthNotice>

      {!resendDone && (
        <form onSubmit={handleResend} className="mt-7 space-y-5">
          <Field id="resend-email" label="Email">
            {(control) => (
              <Input
                {...control}
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.org"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={resendBusy || !resendEmail.trim()}>
            {resendBusy && <Loader2 className="h-5 w-5 animate-spin" />}
            {resendBusy ? "Sending…" : "Send a new link"}
          </Button>
        </form>
      )}

      <p className="mt-8 border-t border-border pt-4 text-base text-muted-foreground">
        Already confirmed?{" "}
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
