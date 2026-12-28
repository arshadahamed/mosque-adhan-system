"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { refreshAccessTokenSingleFlight } from "@/lib/api";

const emptySubscribe = () => () => {};

function useHydrated() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, accessToken, clear } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();

  const [refreshDone, setRefreshDone] = useState(false);
  const attempted = useRef(false);

  const needsRefresh = hydrated && Boolean(user) && !accessToken && !refreshDone;

  useEffect(() => {
    if (!needsRefresh || attempted.current) return;
    attempted.current = true;
    refreshAccessTokenSingleFlight()
      .catch(() => {
        clear();
      })
      .finally(() => {
        setRefreshDone(true);
      });
  }, [needsRefresh, clear]);

  useEffect(() => {
    if (!hydrated || needsRefresh) return;
    if (!user || !accessToken) {
      router.replace(`/login?from=${encodeURIComponent(pathname)}`);
    }
  }, [hydrated, needsRefresh, user, accessToken, router, pathname]);

  if (!hydrated || needsRefresh || !user || !accessToken) return null;

  return <>{children}</>;
}
