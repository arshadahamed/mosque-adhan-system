"use client";

import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageUp, RotateCcw } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/ui/page-title";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleField } from "@/components/ui/toggle";
import { api, apiErrorMessage } from "@/lib/api";
import { ACCEPTED, checkPicture, pageTitles, type Brand, type BrandPicture } from "@/lib/brand";
import { brandChanged } from "@/lib/brand-actions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";

/** What was changed and not saved yet. A picture is null when the built-in one comes back. */
interface Draft {
  name?: string;
  showName?: boolean;
  pictures: Partial<Record<BrandPicture, { file: File; url: string } | null>>;
}

const NOTHING: Draft = { pictures: {} };
const BRAND_KEY = ["brand"];

export default function BrandingPage() {
  const role = useAuthStore((s) => s.user?.role);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isSiteAdmin = role === "SUPER_ADMIN";

  const { data: saved, isError } = useQuery({
    queryKey: BRAND_KEY,
    queryFn: async () => (await api.get("/brand")).data.data as Brand,
    enabled: !!accessToken && isSiteAdmin,
  });

  return (
    <div className="space-y-8">
      <PageTitle icon="edit" title="Branding" description="The name, logos and browser icon people see on every page of the site." />
      {role && !isSiteAdmin ? (
        <p className="text-base text-muted-foreground">Only a site administrator can change these.</p>
      ) : saved ? (
        <BrandForm saved={saved} />
      ) : isError ? (
        <p role="alert" className="text-base font-medium text-red-700 dark:text-red-400">
          The branding could not be loaded. Check your connection and open this page again.
        </p>
      ) : (
        <Skeleton className="h-96 rounded-2xl" />
      )}
    </div>
  );
}

function BrandForm({ saved }: { saved: Brand }) {
  const queryClient = useQueryClient();
  const nameId = useId();
  const [draft, setDraft] = useState<Draft>(NOTHING);
  const [done, setDone] = useState(false);

  const picture = (kind: BrandPicture, now: string | null) => {
    const chosen = draft.pictures[kind];
    return chosen === undefined ? now : (chosen?.url ?? null);
  };
  const shown: Brand = {
    name: draft.name ?? saved.name,
    showName: draft.showName ?? saved.showName,
    logoLight: picture("logo-light", saved.logoLight),
    logoDark: picture("logo-dark", saved.logoDark),
    favicon: picture("favicon", saved.favicon),
  };
  const name = shown.name.trim();
  const newText = name !== saved.name || shown.showName !== saved.showName;
  const changed = newText || Object.keys(draft.pictures).length > 0;
  const preview = { ...shown, name: name || saved.name };
  const hasLogo = Boolean(shown.logoLight || shown.logoDark);

  const change = (next: Draft) => {
    setDone(false);
    save.reset();
    setDraft(next);
  };
  const choose = (kind: BrandPicture, now: string | null) => (file: File | null) => {
    const old = draft.pictures[kind];
    if (old) URL.revokeObjectURL(old.url);
    const pictures = { ...draft.pictures };
    if (file) pictures[kind] = { file, url: URL.createObjectURL(file) };
    else if (now) pictures[kind] = null;
    else delete pictures[kind]; // nothing was saved, so there is nothing to remove
    change({ ...draft, pictures });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (newText) await api.patch("/brand", { name, showName: shown.showName });
      for (const [kind, chosen] of Object.entries(draft.pictures)) {
        if (chosen) {
          await api.put(`/brand/images/${kind}`, chosen.file, {
            headers: { "Content-Type": chosen.file.type || "application/octet-stream" },
          });
        } else {
          await api.delete(`/brand/images/${kind}`);
        }
      }
    },
    onSuccess: () => setDone(true),
    // Also after an error: some of the changes may have been saved before it.
    onSettled: async (_data, error) => {
      await queryClient.invalidateQueries({ queryKey: BRAND_KEY });
      if (!error) setDraft(NOTHING);
      await brandChanged().catch(() => undefined); // the pages then follow within a minute
    },
  });

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (name && changed) save.mutate();
      }}
    >
      <section className="sanctuary-card space-y-5 rounded-2xl p-5 sm:p-6">
        <div className="max-w-md">
          <label htmlFor={nameId} className="text-base font-semibold text-foreground">
            Name
          </label>
          <Input
            id={nameId}
            value={shown.name}
            maxLength={40}
            autoComplete="off"
            aria-invalid={!name}
            aria-describedby={`${nameId}-hint`}
            onChange={(e) => change({ ...draft, name: e.target.value })}
            className="mt-2 text-base"
          />
          <p
            id={`${nameId}-hint`}
            className={cn("mt-1.5 text-sm", name ? "text-muted-foreground" : "font-medium text-red-700 dark:text-red-400")}
          >
            {name ? "Used on every page, in browser tabs and in emails." : "Enter a name."}
          </p>
        </div>
        {hasLogo && (
          <ToggleField
            label="Show the name next to the logo"
            description="Turn this off if your logo already contains the name."
            checked={shown.showName}
            onChange={(showName) => change({ ...draft, showName })}
          />
        )}
      </section>

      <section className="sanctuary-card rounded-2xl p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-foreground">Logo</h2>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
          PNG, SVG, WebP or JPG, up to 1 MB. A wide picture with a transparent background looks best. With only one logo, it
          is used on both backgrounds.
        </p>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <PicturePicker
            kind="logo-light"
            title="Light mode"
            hint="For light pages."
            hasOwn={Boolean(shown.logoLight)}
            onChoose={choose("logo-light", saved.logoLight)}
          >
            <div className="flex h-28 items-center justify-center gap-2 rounded-xl border border-border bg-[#faf7f0] px-5 text-xl font-semibold text-[#111c18]">
              <BrandMark brand={preview} icon="crescent" on="light" />
            </div>
          </PicturePicker>
          <PicturePicker
            kind="logo-dark"
            title="Dark mode"
            hint="For dark pages, and always on the green menu of this dashboard."
            hasOwn={Boolean(shown.logoDark)}
            onChoose={choose("logo-dark", saved.logoDark)}
          >
            <div className="flex h-28 items-center justify-center gap-2 rounded-xl border border-border bg-[#0a2219] px-5 text-xl font-semibold text-[#f6f2e8]">
              <BrandMark brand={preview} icon="crescent" on="dark" />
            </div>
          </PicturePicker>
        </div>
      </section>

      <section className="sanctuary-card rounded-2xl p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-foreground">Browser icon</h2>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted-foreground">
          The small picture in browser tabs and bookmarks, also called favicon. Use a square PNG, SVG or ICO, up to 1 MB.
        </p>
        <div className="mt-5 max-w-md">
          <PicturePicker kind="favicon" hasOwn={Boolean(shown.favicon)} onChoose={choose("favicon", saved.favicon)}>
            <div className="rounded-xl border border-border bg-muted px-3 pt-3">
              <div className="flex h-10 max-w-64 items-center gap-2.5 rounded-t-lg bg-card px-3 text-sm text-foreground">
                {/* eslint-disable-next-line @next/next/no-img-element -- may be an ICO or SVG file */}
                <img src={shown.favicon ?? "/icon.svg"} alt="" className="h-4 w-4 shrink-0 object-contain" />
                <span className="truncate">{pageTitles(preview.name).default}</span>
              </div>
            </div>
          </PicturePicker>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button type="submit" disabled={!name || !changed || save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
        {changed && !save.isPending && (
          <Button type="button" variant="outline" onClick={() => change(NOTHING)}>
            Discard changes
          </Button>
        )}
        <p role="status" className="text-[15px] font-medium text-foreground">
          {done && !changed && "Saved. Every page shows it within a minute."}
        </p>
        {save.isError && (
          <p role="alert" className="text-[15px] font-medium text-red-700 dark:text-red-400">
            {apiErrorMessage(save.error, "The changes could not be saved. Check your connection and try again.")}
          </p>
        )}
      </div>
    </form>
  );
}

function PicturePicker({
  kind,
  title,
  hint,
  hasOwn,
  onChoose,
  children,
}: {
  kind: BrandPicture;
  title?: string;
  hint?: string;
  hasOwn: boolean;
  onChoose: (file: File | null) => void;
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const about = title ? `, ${title.toLowerCase()}` : "";

  return (
    <div>
      {title && <h3 className="text-base font-semibold text-foreground">{title}</h3>}
      {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      <div className={cn(title && "mt-3")}>{children}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept={ACCEPTED[kind]}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // choosing the same file again must count
            if (!file) return;
            const wrong = checkPicture(kind, file);
            setProblem(wrong);
            if (!wrong) onChoose(file);
          }}
        />
        <Button type="button" variant="outline" aria-label={`Choose a picture${about}`} onClick={() => input.current?.click()}>
          <ImageUp className="h-4 w-4" /> Choose a picture
        </Button>
        {hasOwn && (
          <Button
            type="button"
            variant="ghost"
            aria-label={`Use the built-in picture${about}`}
            onClick={() => {
              setProblem(null);
              onChoose(null);
            }}
          >
            <RotateCcw className="h-4 w-4" /> Use the built-in one
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-400">
          {problem}
        </p>
      )}
    </div>
  );
}
