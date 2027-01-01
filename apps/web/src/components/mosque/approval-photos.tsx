"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { PHOTO_KINDS, screenPath, type PhotoKind, type Photos, type ScreenOwner } from "@/lib/approval";
import type { Lottie3DIconName } from "@/lib/lottie-icons";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Lottie3DIcon } from "@/components/ui/lottie-3d-icon";
import { Skeleton } from "@/components/ui/skeleton";

const PHOTOS: Record<PhotoKind, { title: string; short: string; hint: string; icon: Lottie3DIconName }> = {
  outside: {
    title: "Outside of the mosque",
    short: "Outside",
    hint: "The whole building from the street, with its sign if it has one.",
    icon: "mosque",
  },
  inside: {
    title: "Inside, where the display is",
    short: "Inside",
    hint: "The hall, with the place where the TV hangs.",
    icon: "gallery",
  },
  screen: {
    title: "The TV with this app on it",
    short: "The TV",
    hint: "Open this address on the TV, then take a photo of the TV.",
    icon: "display",
  },
};

const photosKey = (mosqueId: string) => ["approval-photos", mosqueId];
const photoKey = (photoId: string) => ["approval-photo", photoId];

/** Which photos of a mosque are in. */
export function useApprovalPhotos(mosqueId: string) {
  const { accessToken } = useAuthStore();
  return useQuery({
    queryKey: photosKey(mosqueId),
    queryFn: async () => (await api.get(`/mosques/${mosqueId}/approval-photos`)).data.data as Photos,
    enabled: !!accessToken,
  });
}

/** One photo, which opens in full in a new tab. */
function Photo({ mosqueId, kind, photoId }: { mosqueId: string; kind: PhotoKind; photoId: string }) {
  const { title } = PHOTOS[kind];
  const { data: url, isError } = useQuery({
    queryKey: photoKey(photoId),
    // Only signed-in people may see it, so the browser cannot load it from an address by itself.
    queryFn: async () => {
      const { data } = await api.get<Blob>(`/mosques/${mosqueId}/approval-photos/${kind}`, { responseType: "blob" });
      return URL.createObjectURL(data);
    },
    // A new photo gets a new id, so this one never changes.
    staleTime: Infinity,
    gcTime: Infinity,
  });

  if (isError) {
    return (
      <p className="flex h-full items-center justify-center p-2 text-center text-sm text-muted-foreground">
        This photo could not be loaded. Reload the page to try again.
      </p>
    );
  }
  if (!url) return <Skeleton className="h-full rounded-none" />;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="Open the whole photo"
      className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={title} className="h-full w-full object-contain" />
    </a>
  );
}

const noChanges = () => () => {};

/** The address that opens the screen on the TV before the approval. */
function TvAddress({ path }: { path: string }) {
  const origin = useSyncExternalStore(noChanges, () => window.location.origin, () => "");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(origin + path);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Not allowed without https. One tap selects the whole address instead.
    }
  };
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card pl-3">
      <span className="min-w-0 flex-1 select-all break-all py-2 text-sm font-medium text-foreground">
        {origin + path}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy the TV address"}
        title={copied ? "Copied" : "Copy"}
        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {copied ? <Check size={16} className="text-primary" /> : <Copy size={16} />}
      </button>
    </div>
  );
}

class UnreadablePicture extends Error {}

function PhotoTile({
  mosque,
  kind,
  photoId,
  loading,
}: {
  mosque: ScreenOwner & { id: string };
  kind: PhotoKind;
  photoId: string | null;
  loading: boolean;
}) {
  const { title, hint, icon } = PHOTOS[kind];
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const send = useMutation({
    mutationFn: async (file: File) => {
      const photo = await shrinkPhoto(file).catch(() => {
        throw new UnreadablePicture();
      });
      const { data } = await api.put(`/mosques/${mosque.id}/approval-photos/${kind}`, photo, {
        headers: { "Content-Type": "image/jpeg" },
      });
      return { photo, sent: data.data as Photos };
    },
    onSuccess: ({ photo, sent }) => {
      if (sent[kind]) queryClient.setQueryData(photoKey(sent[kind]), URL.createObjectURL(photo));
      // Two photos may be on their way at once, so each answer only counts for its own.
      queryClient.setQueryData<Photos>(photosKey(mosque.id), (now) => (now ? { ...now, [kind]: sent[kind] } : sent));
      queryClient.invalidateQueries({ queryKey: ["mosque-approvals"] });
      queryClient.invalidateQueries({ queryKey: ["mosque-audit-mini", mosque.id] });
    },
  });
  const tvPath = kind === "screen" ? screenPath(mosque) : undefined;

  return (
    <li className="flex gap-4 sm:flex-col sm:gap-3">
      <div className="aspect-[4/3] w-28 shrink-0 self-start overflow-hidden rounded-xl bg-muted sm:w-full">
        {photoId ? (
          <Photo mosqueId={mosque.id} kind={kind} photoId={photoId} />
        ) : loading ? (
          <Skeleton className="h-full rounded-none" />
        ) : (
          <span className="flex h-full items-center justify-center">
            <Lottie3DIcon name={icon} size={64} play="still" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className="text-[15px] font-semibold leading-snug text-foreground">{title}</h3>
          {(kind !== "screen" || tvPath) && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
        </div>
        {tvPath && <TvAddress path={tvPath} />}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) send.mutate(file);
            // The same picture can be chosen again after a problem.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant={photoId ? "outline" : "default"}
          disabled={loading || send.isPending}
          onClick={() => input.current?.click()}
          aria-label={`${photoId ? "Replace" : "Add"} photo: ${title}`}
          className="self-start sm:mt-auto"
        >
          {send.isPending ? "Sending…" : photoId ? "Replace" : "Add photo"}
        </Button>
        {send.isError && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
            {send.error instanceof UnreadablePicture
              ? "This browser cannot open that picture. Choose a JPEG or PNG, or send it from the phone that took it."
              : apiErrorMessage(send.error, "The photo was not sent. Check your connection and try again.")}
          </p>
        )}
      </div>
    </li>
  );
}

/** The three photos, each with a button to send or replace it. */
export function SendPhotos({ mosque, photos }: { mosque: ScreenOwner & { id: string }; photos: Photos | undefined }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-3">
      {PHOTO_KINDS.map((kind) => (
        <PhotoTile key={kind} mosque={mosque} kind={kind} photoId={photos?.[kind] ?? null} loading={!photos} />
      ))}
    </ul>
  );
}

/** The three photos side by side, to look at. */
export function PhotoRow({ mosqueId, photos, className }: { mosqueId: string; photos: Photos; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-3 gap-2.5 sm:gap-4", className)}>
      {PHOTO_KINDS.map((kind) => {
        const photoId = photos[kind];
        return (
          photoId && (
            <li key={kind}>
              <div className="aspect-[4/3] overflow-hidden rounded-xl bg-muted">
                <Photo mosqueId={mosqueId} kind={kind} photoId={photoId} />
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">{PHOTOS[kind].short}</p>
            </li>
          )
        );
      })}
    </ul>
  );
}
