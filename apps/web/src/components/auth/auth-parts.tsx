"use client";

import { forwardRef, useState, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { IconNiche } from "@/components/ui/page-title";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { cn } from "@/lib/utils";

/** What every sign-in page opens with. */
export function AuthHeading({
  icon,
  title,
  children,
}: {
  icon: Lottie3DIconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="group mb-7">
      <IconNiche icon={icon} size={44} />
      <h1 className="mt-5 text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
        {title}
      </h1>
      {children && <p className="mt-2 text-pretty text-base leading-relaxed text-muted-foreground">{children}</p>}
    </div>
  );
}

/** A finished or waiting state: icon, message and what to do next. */
export function AuthNotice({
  icon,
  title,
  children,
  actions,
}: {
  icon: Lottie3DIconName;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div role="status">
      <Lottie3DIcon name={icon} size={88} play="hover" className="-ms-2" />
      <h1 className="mt-4 text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
        {title}
      </h1>
      <div className="mt-3 space-y-3 text-pretty text-base leading-relaxed text-muted-foreground">{children}</div>
      {actions && <div className="mt-7 flex flex-col gap-3 sm:flex-row">{actions}</div>}
    </div>
  );
}

export interface FieldControl {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
  className: string;
}

/** Label, control and one line underneath that holds either the hint or the problem. */
export function Field({
  id,
  label,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  error?: string;
  children: (control: FieldControl) => ReactNode;
}) {
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-base font-medium text-foreground">
        {label}
        {optional && <span className="text-sm font-normal text-muted-foreground">Optional</span>}
      </label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": note ? `${id}-note` : undefined,
        className: "h-12 border-muted-foreground/45 px-4 text-base aria-invalid:border-red-600 dark:aria-invalid:border-red-400",
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={cn("mt-1.5 text-sm", error ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground")}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, "type">>(
  ({ className, ...props }, ref) => {
    const [shown, setShown] = useState(false);
    return (
      <div className="relative">
        <Input ref={ref} type={shown ? "text" : "password"} className={cn(className, "pe-13")} {...props} />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="absolute end-0 top-0 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {shown ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";

export function FormError({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-600/30 bg-red-600/8 p-3.5 text-[15px] font-medium leading-snug text-red-700 dark:border-red-400/30 dark:text-red-300"
    >
      <AlertCircle className="mt-px h-5 w-5 shrink-0" />
      {children}
    </p>
  );
}
