"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { PHOTO_KINDS, isApproved, photosSent, type Approval, type Photos, type ScreenOwner } from "@/lib/approval";
import { useAuthStore } from "@/store/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { PhotoRow, SendPhotos, useApprovalPhotos } from "@/components/mosque/approval-photos";
import { cn } from "@/lib/utils";

interface PendingMosque {
  id: string;
  name: string;
  address: string;
  city: string;
  zipcode?: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  associationName?: string | null;
  createdAt: string;
  photos: Photos;
  requestedBy: {
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    emailVerified: boolean;
  } | null;
}

const listOfAnd = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

const allIn = (photos: Photos | undefined) => photosSent(photos) === PHOTO_KINDS.length;
const howMany = (photos: Photos | undefined) => `${photosSent(photos)} of ${PHOTO_KINDS.length} photos`;

function usePendingMosques() {
  const { accessToken, user } = useAuthStore();
  return useQuery({
    queryKey: ["mosque-approvals"],
    queryFn: async () => (await api.get("/mosques/approvals")).data.data as PendingMosque[],
    enabled: !!accessToken && user?.role === "SUPER_ADMIN",
    refetchInterval: 60_000,
  });
}

function useApprovalChange(mosqueId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: { action: "approve" | "decline" | "request-approval"; reason?: string }) => {
      await api.post(`/mosques/${mosqueId}/${change.action}`, change.reason ? { reason: change.reason } : {});
    },
    onSuccess: () => {
      for (const key of ["mosque", "mosque-sidebar", "mosque-name", "mosque-audit-mini"]) {
        queryClient.invalidateQueries({ queryKey: [key, mosqueId] });
      }
      for (const key of ["mosque-approvals", "admin-mosques", "dashboard-mosques", "dashboard-overview-stats"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

/** Takes the place of the online switch until the mosque is approved. */
export function ApprovalBadge({ approval, className }: { approval?: Approval; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-4 text-sm font-medium",
        approval === "declined" ? "bg-red-500/10 text-red-700 dark:text-red-300" : "bg-accent/20 text-foreground",
        className
      )}
    >
      {approval === "declined" ? "Not approved" : "Waiting for approval"}
    </span>
  );
}

/** Takes the place of a screen preview while no screen opens: the mosque was declined. */
export function ClosedScreen() {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted p-6 text-center">
      <Lottie3DIcon name="display" size={72} play="hover" />
      <p className="text-base font-semibold text-foreground">This screen is closed</p>
      <p className="max-w-[44ch] text-[15px] text-muted-foreground">
        The mosque was not approved. Its screen opens again once its admin has asked again. Everything set here is
        saved.
      </p>
    </div>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="text-[15px] font-medium text-red-700 dark:text-red-300">
      {children}
    </p>
  );
}

/** Approve at once, or decline with a reason the person who added the mosque gets to read. */
function ApprovalButtons({
  mosqueId,
  name,
  ready,
  declined,
}: {
  mosqueId: string;
  name: string;
  /** All its photos are in. */
  ready: boolean;
  declined?: boolean;
}) {
  const change = useApprovalChange(mosqueId);
  const reasonId = useId();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonMissing, setReasonMissing] = useState(false);

  const decline = (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setReasonMissing(true);
      return;
    }
    change.mutate({ action: "decline", reason: reason.trim() }, { onSuccess: () => setDeclining(false) });
  };

  const problem = change.isError && (
    <Problem>{apiErrorMessage(change.error, "That did not go through. Check your connection and try again.")}</Problem>
  );

  if (declining) {
    return (
      <form onSubmit={decline} className="w-full space-y-3" noValidate>
        <div>
          <label htmlFor={reasonId} className="block text-[15px] font-medium text-foreground">
            Why are you declining {name}?
          </label>
          <textarea
            id={reasonId}
            autoFocus
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonMissing(false);
            }}
            aria-invalid={reasonMissing}
            aria-describedby={`${reasonId}-note`}
            className="mt-1.5 w-full rounded-xl border border-muted-foreground/45 bg-[var(--input-bg)] px-3.5 py-2.5 text-[15px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-red-600 dark:aria-invalid:border-red-400"
          />
          <p
            id={`${reasonId}-note`}
            role={reasonMissing ? "alert" : undefined}
            className={cn(
              "mt-1 text-sm",
              reasonMissing ? "font-medium text-red-700 dark:text-red-300" : "text-muted-foreground"
            )}
          >
            {reasonMissing
              ? "Write a short reason, so they know what to correct."
              : "They read this message, and can correct the details or the photos and ask again."}
          </p>
        </div>
        {problem}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="destructive" disabled={change.isPending}>
            {change.isPending ? "Declining…" : "Decline mosque"}
          </Button>
          <Button type="button" variant="outline" disabled={change.isPending} onClick={() => setDeclining(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2.5">
        <Button
          type="button"
          aria-label={`Approve ${name}`}
          disabled={change.isPending || !ready}
          onClick={() => change.mutate({ action: "approve" })}
        >
          {change.isPending ? "Approving…" : "Approve"}
        </Button>
        {!declined && (
          <Button
            type="button"
            variant="outline"
            aria-label={`Decline ${name}`}
            disabled={change.isPending}
            onClick={() => setDeclining(true)}
          >
            Decline
          </Button>
        )}
      </div>
      {problem}
    </div>
  );
}

/** What an administrator can check a new mosque against. */
function RequestFacts({ mosque }: { mosque: PendingMosque }) {
  const person = mosque.requestedBy;
  const fullName = person && [person.firstName, person.lastName].filter(Boolean).join(" ");
  return (
    <dl className="grid grid-cols-1 gap-x-6 text-[15px] sm:grid-cols-[auto_1fr] sm:gap-y-1.5">
      <dt className="text-muted-foreground">Address</dt>
      <dd className="mb-2 sm:mb-0">
        {listOfAnd([mosque.address, [mosque.zipcode, mosque.city].filter(Boolean).join(" "), mosque.countryCode])}{" "}
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${mosque.latitude},${mosque.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-primary hover:underline"
        >
          See on a map <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </dd>
      {person && (
        <>
          <dt className="text-muted-foreground">Added by</dt>
          <dd className="mb-2 break-words sm:mb-0">
            {fullName ? `${fullName}, ${person.email}` : person.email}{" "}
            <span className={person.emailVerified ? "text-muted-foreground" : "font-medium text-[var(--gold-ink)]"}>
              ({person.emailVerified ? "email confirmed" : "email not confirmed yet"})
            </span>
          </dd>
        </>
      )}
      {listOfAnd([mosque.associationName, mosque.phone, mosque.email, mosque.website]) && (
        <>
          <dt className="text-muted-foreground">Contact</dt>
          <dd className="break-words">
            {listOfAnd([mosque.associationName, mosque.phone, mosque.email, mosque.website])}
          </dd>
        </>
      )}
    </dl>
  );
}

const noticeBox = "rounded-2xl border border-[var(--gold-ink)]/40 bg-accent/12 p-5";

/** What stands above every page of a mosque. Only its main page has the photos. */
function Notice({
  mosqueId,
  title,
  text,
  link,
  urgent,
  action,
  children,
}: {
  mosqueId: string;
  title: string;
  text: string;
  /** Leads to the main page. */
  link: string;
  /** Something is needed from this person. */
  urgent?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  const mainPage = `/dashboard/mosques/${mosqueId}`;
  const onMainPage = usePathname() === mainPage;
  return (
    <section aria-label="Approval" className={cn(noticeBox, "space-y-5")}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="status" className="min-w-0 flex-1 basis-80">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <p className="mt-1 max-w-[75ch] text-[15px] text-muted-foreground">{text}</p>
        </div>
        {onMainPage ? (
          action
        ) : (
          <Link href={mainPage} className={buttonVariants({ variant: urgent ? "default" : "outline" })}>
            {link}
          </Link>
        )}
      </div>
      {onMainPage && children}
    </section>
  );
}

type NoticeMosque = ScreenOwner & { id: string; name: string };

/** Stands above every page of a mosque that is not public yet, with the step each person can take. */
export function ApprovalNotice({ mosque }: { mosque?: NoticeMosque }) {
  const { user } = useAuthStore();
  if (!mosque || isApproved(mosque)) return null;
  return user?.role === "SUPER_ADMIN" ? (
    <DecisionNotice mosque={mosque} />
  ) : (
    <OwnerNotice mosque={mosque} canAsk={user?.role === "MOSQUE_ADMIN"} />
  );
}

function DecisionNotice({ mosque }: { mosque: NoticeMosque }) {
  const request = usePendingMosques().data?.find((m) => m.id === mosque.id);
  const { data: photos } = useApprovalPhotos(mosque.id);
  const declined = mosque.approval === "declined";
  const ready = allIn(photos);
  const missing = photos && !ready ? `${howMany(photos)} are in. You can approve it once all of them are here.` : "";
  return (
    <Notice
      mosqueId={mosque.id}
      title={
        declined
          ? "This mosque was declined"
          : missing
            ? "This mosque is still sending photos"
            : "This mosque is waiting for your approval"
      }
      text={
        declined
          ? `The public cannot see it, and its screen is closed. Its admin can correct it and ask again. ${missing || "You can also approve it now."}`
          : missing || "The public cannot see it. Approving puts it online and tells the person who added it."
      }
      link="Look at the photos"
      urgent={ready && !declined}
    >
      {photos && ready ? (
        <PhotoRow mosqueId={mosque.id} photos={photos} />
      ) : (
        <SendPhotos mosque={mosque} photos={photos} />
      )}
      {request && <RequestFacts mosque={request} />}
      <ApprovalButtons mosqueId={mosque.id} name={mosque.name} ready={ready} declined={declined} />
    </Notice>
  );
}

function OwnerNotice({ mosque, canAsk }: { mosque: NoticeMosque; canAsk: boolean }) {
  const change = useApprovalChange(mosque.id);
  const { data: photos } = useApprovalPhotos(mosque.id);
  const declined = mosque.approval === "declined";
  const missing = photos && !allIn(photos);
  return (
    <Notice
      mosqueId={mosque.id}
      title={
        declined
          ? "This mosque was not approved"
          : missing
            ? "Send three photos of your mosque"
            : "Waiting for approval"
      }
      text={
        declined
          ? "The reason is in your notifications, under the bell at the top. Correct the details or the photos, then ask again. The TV screen opens again after that."
          : missing
            ? `A site administrator looks at them before the public can see your mosque. ${howMany(photos)} are in. You can set up the timetable and everything else in the meantime.`
            : "A site administrator looks at your photos. You get a notification when the mosque is approved, and it goes online by itself."
      }
      link={declined ? "See what to do" : missing ? "Send photos" : "Look at the photos"}
      urgent={declined || missing}
      action={
        declined &&
        canAsk && (
          <Button
            type="button"
            disabled={change.isPending || !allIn(photos)}
            onClick={() => change.mutate({ action: "request-approval" })}
          >
            {change.isPending ? "Asking…" : "Ask again"}
          </Button>
        )
      }
    >
      {change.isError && <Problem>{apiErrorMessage(change.error, "That did not go through. Try again.")}</Problem>}
      {declined && missing && (
        <p className="text-[15px] font-medium text-foreground">
          {howMany(photos)} are in. You can ask again once all of them are here.
        </p>
      )}
      <SendPhotos mosque={mosque} photos={photos} />
    </Notice>
  );
}

/** The administrator's list of new mosques to decide on. Shows nothing when there are none. */
export function WaitingMosques() {
  const { data } = usePendingMosques();
  if (!data?.length) return null;
  const ready = data.filter((mosque) => allIn(mosque.photos));
  const unfinished = data.filter((mosque) => !allIn(mosque.photos));
  return (
    <div className={cn(noticeBox, "space-y-5")}>
      {ready.length > 0 && (
        <section aria-labelledby="mosques-ready">
          <h2 id="mosques-ready" className="text-lg font-semibold text-foreground">
            {ready.length === 1
              ? "A mosque is waiting for your approval"
              : `${ready.length} mosques are waiting for your approval`}
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {ready.map((mosque) => (
              <li key={mosque.id} className="space-y-4 py-4 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3 className="text-base font-semibold text-foreground">{mosque.name}</h3>
                  <span className="text-sm text-muted-foreground">
                    Added {new Date(mosque.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })}
                  </span>
                </div>
                <PhotoRow mosqueId={mosque.id} photos={mosque.photos} className="max-w-2xl" />
                <RequestFacts mosque={mosque} />
                <div className="flex flex-wrap items-start gap-2.5">
                  <ApprovalButtons mosqueId={mosque.id} name={mosque.name} ready />
                  <Link
                    href={`/dashboard/mosques/${mosque.id}`}
                    className={cn(buttonVariants({ variant: "ghost" }))}
                    aria-label={`Look at ${mosque.name}`}
                  >
                    Look at it first
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {unfinished.length > 0 && (
        <section aria-labelledby="mosques-unfinished" className={cn(ready.length > 0 && "border-t border-border pt-4")}>
          <h2 id="mosques-unfinished" className="text-base font-semibold text-foreground">
            {unfinished.length === 1
              ? "A new mosque is still sending photos"
              : `${unfinished.length} new mosques are still sending photos`}
          </h2>
          <ul className="mt-1 divide-y divide-border">
            {unfinished.map((mosque) => (
              <li key={mosque.id} className="flex flex-wrap items-center justify-between gap-x-4 text-[15px]">
                <Link
                  href={`/dashboard/mosques/${mosque.id}`}
                  className="inline-flex min-h-11 min-w-0 items-center font-medium text-foreground transition-colors hover:text-primary"
                >
                  {mosque.name}
                </Link>
                <span className="text-muted-foreground">
                  {listOfAnd([mosque.city, mosque.countryCode])}, {howMany(mosque.photos)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
