"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MailCheck, Send } from "lucide-react";
import { api } from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { cn } from "@/lib/utils";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [result, setResult] = useState<{
    status: "pending" | "success" | "error";
    message: string;
  }>(() =>
    token
      ? { status: "pending", message: "" }
      : { status: "error", message: "Verification token is missing from the URL." }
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
        const msg =
          typeof err === "object" &&
          err !== null &&
          "response" in err &&
          typeof (err as { response?: { data?: { error?: { message?: string } } } }).response?.data
            ?.error?.message === "string"
            ? (err as { response: { data: { error: { message: string } } } }).response.data.error
                .message
            : "Verification failed. The link may have expired.";
        setResult({ status: "error", message: msg });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="sanctuary-card rounded-3xl p-8 sm:p-10 text-center space-y-5">
      {result.status === "pending" && (
        <>
          <div className="flex justify-center">
            <Lottie3DIcon name="clock" size={74} />
          </div>
          <h1 className="text-xl font-black text-foreground">Verifying your email…</h1>
          <p className="text-sm text-muted-foreground">
            Confirming your sanctuary administrator token.
          </p>
        </>
      )}

      {result.status === "success" && (
        <>
          <div className="flex justify-center">
            <Lottie3DIcon name="crescent" size={76} />
          </div>
          <h1 className="text-2xl font-black text-foreground">Email Verified</h1>
          <p className="text-sm text-muted-foreground">
            Your Mawaqit account is now active. You may sign in and configure your mosque.
          </p>
          <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "inline-flex")}>
            Continue to Sign In
          </Link>
        </>
      )}

      {result.status === "error" && (
        <>
          <div className="flex justify-center">
            <Lottie3DIcon name="security" size={72} />
          </div>
          <h1 className="text-2xl font-black text-foreground">Verification Needed</h1>
          <p className="text-sm text-muted-foreground">{result.message}</p>

          {resendDone ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-2">
              <MailCheck className="h-4 w-4 shrink-0" />
              If an unverified account exists for that email, a fresh activation link has been sent.
            </div>
          ) : (
            <form
              onSubmit={handleResend}
              className="rounded-2xl border border-border bg-surface/70 p-4 space-y-3 text-left"
            >
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Resend Verification Link
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="imam@yourmosque.org"
                />
                <Button type="submit" disabled={resendBusy || !resendEmail.trim()} className="gap-1.5 shrink-0">
                  <Send className="h-3.5 w-3.5" />
                  {resendBusy ? "Sending…" : "Resend Email"}
                </Button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <Link
              href="/login"
              className={cn(buttonVariants({ size: "sm" }), "inline-flex")}
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
            >
              Back to Registration
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
