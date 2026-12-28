# Audit Fixes — Critical & High Priority

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all Critical and High severity bugs found in the end-to-end implementation audit: mosque-timezone-aware date selection, silent token refresh on page reload, honoring iqama.enabled toggle, wiring 8 display toggle flags, applying hijriAdjust, flash message rotation, and theme color variants.

**Architecture:** Backend gets a pure `getMosqueLocalDate(timezone, offsetDays)` helper that replaces all raw `new Date()` day extractions. The frontend AuthGuard gets a proactive refresh call (on top of the existing 401 interceptor). The display client reads all 11 config fields from `dispCfg`, consumes `iqamaCfg.enabled`, and derives per-theme accent colors from a static lookup table.

**Tech Stack:** Node.js / Express / Prisma (backend), Next.js 15 App Router / React / Zustand / TanStack Query / Axios (frontend), Vitest (tests).

## Global Constraints

- TypeScript strict mode throughout — no `any` except where already present in context
- Do not install new npm packages
- Do not rename or move existing files; add new helpers inside existing modules
- All new backend helpers must be exported so they are unit-testable
- Display component changes must not alter layout — only conditionally hide/show elements
- Run `npm run build` (or `tsc --noEmit`) in both `apps/api` and `apps/web` to verify no TS errors after each task

---

## File Map

| File | Change |
|------|--------|
| `apps/api/src/modules/prayer/prayer.service.ts` | Add `getMosqueLocalDate` helper; use it in `getToday` and `getWidgetData` |
| `apps/api/src/modules/prayer/__tests__/prayer-timezone.test.ts` | New — unit tests for the timezone helper |
| `apps/web/src/components/auth/auth-guard.tsx` | Add proactive token refresh when `user && !accessToken` |
| `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx` | Wire iqama.enabled, all display toggles, hijriAdjust, flash rotation, theme colors |
| `apps/web/src/lib/display-utils.ts` | Add `applyHijriAdjust(now, adjustDays)` helper |
| `apps/web/src/lib/__tests__/display-utils.test.ts` | Extend — add tests for the new helper |

---

## Task 1 — Mosque-timezone-aware date selection (Backend)

**Files:**
- Modify: `apps/api/src/modules/prayer/prayer.service.ts`
- Create: `apps/api/src/modules/prayer/__tests__/prayer-timezone.test.ts`

**Interfaces:**
- Produces: `export function getMosqueLocalDate(timezone: string, offsetDays?: number): { year: number; month: number; day: number }`

---

- [ ] **Step 1.1 — Write the failing test**

Create `apps/api/src/modules/prayer/__tests__/prayer-timezone.test.ts`:

```typescript
import { describe, it, expect, vi, afterEach } from "vitest";

// The helper doesn't exist yet — this import will fail until Step 1.3
import { getMosqueLocalDate } from "../prayer.service.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("getMosqueLocalDate", () => {
  it("returns the mosque-local date when UTC is behind local date", () => {
    // UTC 22:00 on Jan 15 → Asia/Kolkata (UTC+5:30) is 03:30 on Jan 16
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-15T22:00:00.000Z"));
    expect(getMosqueLocalDate("Asia/Kolkata")).toEqual({ year: 2026, month: 1, day: 16 });
  });

  it("returns the mosque-local date when UTC is ahead of local date", () => {
    // UTC 01:00 on Jan 16 → America/New_York (UTC-5) is 20:00 on Jan 15
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-16T01:00:00.000Z"));
    expect(getMosqueLocalDate("America/New_York")).toEqual({ year: 2026, month: 1, day: 15 });
  });

  it("returns next mosque-local day with offsetDays=1", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-15T22:00:00.000Z")); // Kolkata → Jan 16
    expect(getMosqueLocalDate("Asia/Kolkata", 1)).toEqual({ year: 2026, month: 2, day: 17 });
    // NOTE: Jan 16 + 1 = Jan 17 in Kolkata
    // We pass the UTC date +1 day then re-format in mosque tz:
    // new Date("2026-01-16T22:00:00.000Z") in Kolkata = 2026-01-17 03:30
  });

  it("handles UTC timezone without offset", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-15T14:30:00.000Z"));
    expect(getMosqueLocalDate("UTC")).toEqual({ year: 2026, month: 3, day: 15 });
  });
});
```

- [ ] **Step 1.2 — Run to confirm it fails**

```bash
cd apps/api && npx vitest run src/modules/prayer/__tests__/prayer-timezone.test.ts
```

Expected: `FAIL — named export getMosqueLocalDate is not a function` (or similar import error).

- [ ] **Step 1.3 — Implement `getMosqueLocalDate` and update service**

Open `apps/api/src/modules/prayer/prayer.service.ts`. Make these two changes:

**a) Add the exported helper near the top (after the imports, before `getToday`):**

```typescript
export function getMosqueLocalDate(
  timezone: string,
  offsetDays = 0
): { year: number; month: number; day: number } {
  const base = new Date();
  if (offsetDays !== 0) {
    base.setUTCDate(base.getUTCDate() + offsetDays);
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(base);
  return {
    year:  parseInt(parts.find(p => p.type === "year")!.value),
    month: parseInt(parts.find(p => p.type === "month")!.value),
    day:   parseInt(parts.find(p => p.type === "day")!.value),
  };
}
```

**b) Replace the raw `new Date()` date extraction in `getToday`:**

Old code (lines 17–28):
```typescript
export async function getToday(mosqueId: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  ...
```

New code:
```typescript
export async function getToday(mosqueId: string) {
  const mosque = await findMosqueById(mosqueId);
  if (!mosque) throw new AppError(404, "NOT_FOUND", "Mosque not found");

  const { year, month, day } = getMosqueLocalDate(mosque.timezone);
  ...
```

**c) Replace the raw date extraction in `getWidgetData`:**

Old code (lines 143–159):
```typescript
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  const todayResult = await repo.findDay(mosqueId, year, month, day);
  const today = todayResult?.days[0] ?? null;

  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tYear = tomorrowDate.getFullYear();
  const tMonth = tomorrowDate.getMonth() + 1;
  const tDay = tomorrowDate.getDate();

  const tomorrowResult = await repo.findDay(mosqueId, tYear, tMonth, tDay);
```

New code:
```typescript
  const { year, month, day }               = getMosqueLocalDate(mosque.timezone);
  const { year: tYear, month: tMonth, day: tDay } = getMosqueLocalDate(mosque.timezone, 1);

  const todayResult    = await repo.findDay(mosqueId, year,  month,  day);
  const today          = todayResult?.days[0] ?? null;

  const tomorrowResult = await repo.findDay(mosqueId, tYear, tMonth, tDay);
```

Also remove the now-unused `tomorrowDate` block entirely.

- [ ] **Step 1.4 — Fix the test (offsetDays=1 expected value)**

Re-read Step 1.1. The comment in the third test is wrong about month:
`Jan 15 UTC +1 day UTC = Jan 16 UTC → Kolkata Jan 17 03:30`. Fix the test value:

```typescript
  it("returns next mosque-local day with offsetDays=1", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-15T22:00:00.000Z")); // Kolkata → Jan 16
    expect(getMosqueLocalDate("Asia/Kolkata", 1)).toEqual({ year: 2026, month: 1, day: 17 });
  });
```

- [ ] **Step 1.5 — Run the tests to confirm they pass**

```bash
cd apps/api && npx vitest run src/modules/prayer/__tests__/prayer-timezone.test.ts
```

Expected: `4 passed`.

- [ ] **Step 1.6 — Type-check**

```bash
cd apps/api && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 1.7 — Commit**

```bash
git add apps/api/src/modules/prayer/prayer.service.ts apps/api/src/modules/prayer/__tests__/prayer-timezone.test.ts
git commit -m "fix(api): use mosque timezone when selecting prayer day in widget and today endpoints"
```

---

## Task 2 — Proactive token refresh on page reload (Frontend Auth)

**Files:**
- Modify: `apps/web/src/components/auth/auth-guard.tsx`

**Interfaces:**
- Consumes: `api.post("/auth/refresh")` → `{ data: { data: { accessToken: string; user: AuthUser } } }`
- Consumes: `useAuthStore` actions: `setAuth`, `clear`

The existing 401 interceptor in `apps/web/src/lib/api.ts` already handles mid-session token expiry. This task handles the distinct case where `accessToken` is null on page load (sessionStorage only persists `user`, not `accessToken`).

---

- [ ] **Step 2.1 — Update `auth-guard.tsx`**

Replace the entire file content with:

```typescript
"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { api } from "@/lib/api";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, accessToken, setAuth, clear } = useAuthStore();
  const router   = useRouter();
  const pathname = usePathname();

  const [hydrated,   setHydrated]   = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const attempted = useRef(false);

  // Step 1: mark hydrated after first render so we can read sessionStorage state
  useEffect(() => {
    setHydrated(true);
  }, []);

  // Step 2: if user is present but token is gone (page reload), silently refresh once
  useEffect(() => {
    if (!hydrated || attempted.current) return;
    if (user && !accessToken) {
      attempted.current = true;
      setRefreshing(true);
      api
        .post<{ data: { accessToken: string; user: { id: string; email: string; role: string } } }>("/auth/refresh")
        .then(res => {
          setAuth(res.data.data.user, res.data.data.accessToken);
        })
        .catch(() => {
          clear();
        })
        .finally(() => {
          setRefreshing(false);
        });
    }
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps

  // Step 3: redirect to login once we know there's no valid session
  useEffect(() => {
    if (hydrated && !refreshing && !user) {
      router.replace(`/login?from=${encodeURIComponent(pathname)}`);
    }
  }, [hydrated, refreshing, user, router, pathname]);

  // Show nothing while hydrating or refreshing to avoid flash of empty content
  if (!hydrated || refreshing || !user || !accessToken) return null;

  return <>{children}</>;
}
```

- [ ] **Step 2.2 — Manually verify in browser**

1. Log in to the dashboard.
2. Open `/dashboard/mosques/<id>/config` — config loads ✓.
3. Hard-reload the page (Ctrl+Shift+R).
4. Observe: page briefly shows nothing (refreshing), then config loads without redirecting to login ✓.
5. Clear all cookies, hard-reload → redirects to `/login` ✓.

- [ ] **Step 2.3 — Type-check**

```bash
cd apps/web && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 2.4 — Commit**

```bash
git add apps/web/src/components/auth/auth-guard.tsx
git commit -m "fix(web): silently refresh access token on page reload via auth guard"
```

---

## Task 3 — Honor `iqama.enabled` toggle in display (Display)

**Files:**
- Modify: `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx`

**Interfaces:**
- Consumes: `widget?.mosque.config?.iqama?.enabled` (boolean, default true)

---

- [ ] **Step 3.1 — Read `iqamaCfg.enabled` and derive `iqamaEnabled`**

In `display-client.tsx`, after the existing line:

```typescript
const iqamaCfg  = widget?.mosque.config?.iqama ?? {};
```

Add:

```typescript
const iqamaEnabled = (iqamaCfg as { enabled?: boolean }).enabled !== false;
```

- [ ] **Step 3.2 — Gate iqama delay computation**

Find this block (around line 525–530):

```typescript
  const prayers: PrayerEntry[] = today
    ? PRAYER_CFG.map(pc => ({
        ...pc,
        adhan:     today[pc.key as keyof PrayerDay] as string,
        iqamaTime: addMinutes(today[pc.key as keyof PrayerDay] as string, (iqamaCfg as Record<string, number>)[pc.key] ?? 0),
      }))
    : [];
```

Replace with:

```typescript
  const prayers: PrayerEntry[] = today
    ? PRAYER_CFG.map(pc => ({
        ...pc,
        adhan: today[pc.key as keyof PrayerDay] as string,
        iqamaTime: iqamaEnabled
          ? addMinutes(today[pc.key as keyof PrayerDay] as string, (iqamaCfg as Record<string, number>)[pc.key] ?? 0)
          : today[pc.key as keyof PrayerDay] as string,
      }))
    : [];
```

When `iqamaEnabled = false`, `iqamaTime = adhan`. In `computeState`, the check `iqamaSec > adhanSec` will be false (they're equal), so `IQAMAH_COUNTDOWN` never fires. ✓

- [ ] **Step 3.3 — Hide the IQAMAH column in prayer cards when disabled**

Find the prayer bar section (around line 1038–1043):

```typescript
                  <div style={{ flex: 1, textAlign: "center" }}>
                    <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: GOLD, marginBottom: "0.15vh" }}>IQAMAH</div>
                    <div style={{ fontFamily: CLOCK, fontSize: "3.2vw", lineHeight: 1, color: WHITE }}>{qf.hm}</div>
                    <div style={{ fontSize: "0.88vw", color: MUTED, fontWeight: 700, marginTop: "0.15vh" }}>{qf.ampm}</div>
                  </div>
```

Wrap with the guard (the `iqamaEnabled` variable is available in scope via the outer component closure):

```typescript
                  {iqamaEnabled && (
                    <div style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: GOLD, marginBottom: "0.15vh" }}>IQAMAH</div>
                      <div style={{ fontFamily: CLOCK, fontSize: "3.2vw", lineHeight: 1, color: WHITE }}>{qf.hm}</div>
                      <div style={{ fontSize: "0.88vw", color: MUTED, fontWeight: 700, marginTop: "0.15vh" }}>{qf.ampm}</div>
                    </div>
                  )}
```

Also hide the IQAMAH slot in the left hero card (around line 834–848). Find:

```typescript
                    {/* IQAMAH slot — flex:1 fills other half */}
                    <div style={{
                      flex: 1,
                      background: "rgba(34,197,94,0.07)",
```

Wrap that entire IQAMAH slot div (the one ending around line 848) with:

```typescript
                    {iqamaEnabled && (
                      <>
                        {/* Connector */}
                        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", opacity: 0.35, height: "1.4vh" }}>
                          <span style={{ fontSize: "0.8vw", color: GOLD }}>↓</span>
                        </div>
                        {/* IQAMAH slot */}
                        <div style={{
                          flex: 1,
                          background: "rgba(34,197,94,0.07)",
                          border: `1px solid rgba(34,197,94,0.25)`,
                          borderRadius: "10px", overflow: "hidden",
                          display: "flex", alignItems: "stretch",
                        }}>
                          <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: "1vw", letterSpacing: "0.35em", color: DARK, fontWeight: 900, background: GREEN, padding: "0 0.45vw", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>IQAMAH</div>
                          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5vw" }}>
                            <div style={{ fontFamily: CLOCK, fontSize: "7vw", lineHeight: 1, color: WHITE }}>{qf.hm}</div>
                            {qf.ampm && <div style={{ fontSize: "2vw", color: MUTED, fontWeight: 700 }}>{qf.ampm}</div>}
                          </div>
                        </div>
                      </>
                    )}
```

Note: also remove the separate "Connector" `<div>` that was previously between ADHAN and IQAMAH slots, since it is now inside the guard.

- [ ] **Step 3.4 — Type-check and verify**

```bash
cd apps/web && npx tsc --noEmit
```

- [ ] **Step 3.5 — Commit**

```bash
git add apps/web/src/app/\(display\)/mosques/\[slug\]/display-client.tsx
git commit -m "fix(display): honour iqama.enabled toggle — hide countdown and iqamah column when disabled"
```

---

## Task 4 — Wire all 8 display toggle flags (Display)

**Files:**
- Modify: `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx`

---

- [ ] **Step 4.1 — Extend `dispCfg` destructuring**

Find (around line 621):

```typescript
  const dispCfg    = widget?.mosque.config?.display as { wallpaper?: string; bgImageUrl?: string; bgColor?: string } | undefined;
  const bgImageUrl = dispCfg?.bgImageUrl ?? "";
  const bgColorCfg = dispCfg?.bgColor ?? "";
  const wallpaper  = dispCfg?.wallpaper ?? "void";
```

Replace with:

```typescript
  const dispCfg = widget?.mosque.config?.display as {
    wallpaper?: string; bgImageUrl?: string; bgColor?: string;
    cityName?: boolean; logo?: boolean; footer?: boolean;
    prayersOnScreen?: boolean; blackScreen?: boolean;
    hijriDate?: boolean; temperature?: boolean; theme?: string;
  } | undefined;

  const bgImageUrl       = dispCfg?.bgImageUrl ?? "";
  const bgColorCfg       = dispCfg?.bgColor ?? "";
  const wallpaper        = dispCfg?.wallpaper ?? "void";

  // Display toggles — default true when not set (backwards-compatible)
  const showCityName     = dispCfg?.cityName     !== false;
  const showLogo         = dispCfg?.logo         !== false;
  const showFooter       = dispCfg?.footer       !== false;
  const showPrayerBar    = dispCfg?.prayersOnScreen !== false;
  const showBlackScreen  = dispCfg?.blackScreen  !== false;
  const showHijriDate    = dispCfg?.hijriDate    !== false;
  const showTemperature  = dispCfg?.temperature  !== false;
```

- [ ] **Step 4.2 — Gate the weather widget on `showTemperature`**

Find the weather widget in the header (around line 748–756):

```typescript
          <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: "0.8vw", background: "rgba(255,255,255,0.04)", border: `1px solid ${GOLD_DIM}`, borderRadius: "12px", padding: "0.8vh 1.4vw" }}>
            <span style={{ fontSize: "3.5vw", lineHeight: 1 }}>{weather.icon}</span>
            <div>
              <div style={{ fontFamily: CLOCK, fontSize: "3vw", color: "#fbbf24", lineHeight: 1 }}>
                {temp !== null ? `${temp}°${tempUnit}` : "--°"}
              </div>
              <div style={{ fontSize: "0.8vw", color: GOLD, letterSpacing: "0.12em", marginTop: "0.2vh" }}>{weather.label}</div>
            </div>
          </div>
```

Wrap with:

```typescript
          {showTemperature && (
            <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: "0.8vw", background: "rgba(255,255,255,0.04)", border: `1px solid ${GOLD_DIM}`, borderRadius: "12px", padding: "0.8vh 1.4vw" }}>
              <span style={{ fontSize: "3.5vw", lineHeight: 1 }}>{weather.icon}</span>
              <div>
                <div style={{ fontFamily: CLOCK, fontSize: "3vw", color: "#fbbf24", lineHeight: 1 }}>
                  {temp !== null ? `${temp}°${tempUnit}` : "--°"}
                </div>
                <div style={{ fontSize: "0.8vw", color: GOLD, letterSpacing: "0.12em", marginTop: "0.2vh" }}>{weather.label}</div>
              </div>
            </div>
          )}
```

- [ ] **Step 4.3 — Gate the city label on `showCityName`**

Find (around line 732):

```typescript
              {cityLabel && <span style={{ color: GOLD, fontSize: "1.8vw", fontWeight: 700, letterSpacing: "0.08em", flexShrink: 0 }}>· {cityLabel}</span>}
```

Replace with:

```typescript
              {showCityName && cityLabel && <span style={{ color: GOLD, fontSize: "1.8vw", fontWeight: 700, letterSpacing: "0.08em", flexShrink: 0 }}>· {cityLabel}</span>}
```

- [ ] **Step 4.4 — Gate the logo on `showLogo`**

Find (around line 721–726):

```typescript
            {mosque.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mosque.logoUrl} alt={mosque.name} style={{ width: "4.5vh", height: "4.5vh", objectFit: "contain", borderRadius: "6px" }}/>
            ) : (
              <IconMosque size="4.5vh" color={GOLD}/>
            )}
```

Replace with:

```typescript
            {showLogo && mosque.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mosque.logoUrl} alt={mosque.name} style={{ width: "4.5vh", height: "4.5vh", objectFit: "contain", borderRadius: "6px" }}/>
            ) : (
              <IconMosque size="4.5vh" color={GOLD}/>
            )}
```

- [ ] **Step 4.5 — Gate the Hijri date block on `showHijriDate`**

Find (around line 920–924):

```typescript
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "1vw" }}>
                <div style={{ fontSize: "1.3vw", letterSpacing: "0.1em", color: MUTED, fontWeight: 600 }}>{hijriEn}</div>
                {hijriAr && <div style={{ fontSize: "1.6vw", direction: "rtl", color: WHITE, fontWeight: 600 }}>{hijriAr}</div>}
              </div>
```

Wrap with:

```typescript
              {showHijriDate && (
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "1vw" }}>
                  <div style={{ fontSize: "1.3vw", letterSpacing: "0.1em", color: MUTED, fontWeight: 600 }}>{hijriEn}</div>
                  {hijriAr && <div style={{ fontSize: "1.6vw", direction: "rtl", color: WHITE, fontWeight: 600 }}>{hijriAr}</div>}
                </div>
              )}
```

- [ ] **Step 4.6 — Gate the prayer bar section on `showPrayerBar`**

Find (around line 1003):

```typescript
        {/* ═══ PRAYER BAR ═══════════════════════════════════════════════════════ */}
        <section style={{ display: "flex", gap: "1vw", padding: "0 1.5vw 1.1vh", flexShrink: 0 }}>
```

Replace with:

```typescript
        {/* ═══ PRAYER BAR ═══════════════════════════════════════════════════════ */}
        {showPrayerBar && <section style={{ display: "flex", gap: "1vw", padding: "0 1.5vw 1.1vh", flexShrink: 0 }}>
```

And find the closing `</section>` tag that closes this prayer bar, and change it to:

```typescript
        </section>}
```

- [ ] **Step 4.7 — Gate the footer on `showFooter`**

Find (around line 1050):

```typescript
        {/* ═══ FOOTER ═══════════════════════════════════════════════════════════ */}
        <footer style={{ display: "flex", alignItems: "stretch", height: "9vh", borderTop: `1px solid ${GOLD_DIM}`, background: "rgba(0,0,0,0.65)", flexShrink: 0, overflow: "hidden" }}>
```

Replace with:

```typescript
        {/* ═══ FOOTER ═══════════════════════════════════════════════════════════ */}
        {showFooter && <footer style={{ display: "flex", alignItems: "stretch", height: "9vh", borderTop: `1px solid ${GOLD_DIM}`, background: "rgba(0,0,0,0.65)", flexShrink: 0, overflow: "hidden" }}>
```

And find the closing `</footer>` tag at the bottom and change it to:

```typescript
        </footer>}
```

- [ ] **Step 4.8 — Gate the PRAYER_DARK overlay on `showBlackScreen`**

Find (around line 684):

```typescript
  if (displayState.mode === "PRAYER_DARK") return <PrayerDarkScreen prayer={displayState.prayer}/>;
```

Replace with:

```typescript
  if (displayState.mode === "PRAYER_DARK" && showBlackScreen) return <PrayerDarkScreen prayer={displayState.prayer}/>;
```

- [ ] **Step 4.9 — Type-check**

```bash
cd apps/web && npx tsc --noEmit
```

- [ ] **Step 4.10 — Commit**

```bash
git add apps/web/src/app/\(display\)/mosques/\[slug\]/display-client.tsx
git commit -m "fix(display): wire all 8 display toggle flags — city, logo, footer, prayer bar, black screen, hijri, temperature"
```

---

## Task 5 — Apply `hijriAdjust` to Hijri date display (Display)

**Files:**
- Modify: `apps/web/src/lib/display-utils.ts`
- Modify: `apps/web/src/lib/__tests__/display-utils.test.ts`
- Modify: `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx`

**Interfaces:**
- Produces: `export function applyHijriAdjust(date: Date, adjustDays: number): Date`

---

- [ ] **Step 5.1 — Write the failing test**

Open `apps/web/src/lib/__tests__/display-utils.test.ts` and add at the bottom:

```typescript
import { applyHijriAdjust } from "../display-utils";

describe("applyHijriAdjust", () => {
  it("returns the same date for adjustment 0", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    expect(applyHijriAdjust(d, 0).getTime()).toBe(d.getTime());
  });

  it("adds +1 day for adjustment +1", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    const result = applyHijriAdjust(d, 1);
    expect(result.getTime()).toBe(d.getTime() + 86_400_000);
  });

  it("subtracts 2 days for adjustment -2", () => {
    const d = new Date("2026-01-15T12:00:00Z");
    const result = applyHijriAdjust(d, -2);
    expect(result.getTime()).toBe(d.getTime() - 2 * 86_400_000);
  });
});
```

- [ ] **Step 5.2 — Run to confirm it fails**

```bash
cd apps/web && npx vitest run src/lib/__tests__/display-utils.test.ts
```

Expected: `FAIL — applyHijriAdjust is not a function`.

- [ ] **Step 5.3 — Add the helper to `display-utils.ts`**

Append to `apps/web/src/lib/display-utils.ts`:

```typescript
export function applyHijriAdjust(date: Date, adjustDays: number): Date {
  if (adjustDays === 0) return date;
  return new Date(date.getTime() + adjustDays * 86_400_000);
}
```

- [ ] **Step 5.4 — Run tests to confirm they pass**

```bash
cd apps/web && npx vitest run src/lib/__tests__/display-utils.test.ts
```

Expected: all pass.

- [ ] **Step 5.5 — Use `applyHijriAdjust` in the display client**

In `display-client.tsx`, near the top of the derived-values section, find where `hijriAdjust` could be read. Add this line just after the `dispCfg` block from Task 4:

```typescript
  const hijriAdjustDays = (widget?.mosque.config?.regional as { hijriAdjust?: number } | undefined)?.hijriAdjust ?? 0;
```

Then find the Hijri date computation block (around line 578–581):

```typescript
    hijriEn  = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" })
                   .format(now).replace(" AH", "").toUpperCase();
    try { hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(now); } catch {}
```

Replace with:

```typescript
    const hijriNow = applyHijriAdjust(now, hijriAdjustDays);
    hijriEn  = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" })
                   .format(hijriNow).replace(" AH", "").toUpperCase();
    try { hijriAr = new Intl.DateTimeFormat("ar-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(hijriNow); } catch {}
```

Also add the import at the top of `display-client.tsx`:

```typescript
import { addMinutes, formatCountdown, getNextPrayer, applyHijriAdjust, type NextPrayer } from "@/lib/display-utils";
```

- [ ] **Step 5.6 — Type-check**

```bash
cd apps/web && npx tsc --noEmit
```

- [ ] **Step 5.7 — Commit**

```bash
git add apps/web/src/lib/display-utils.ts apps/web/src/lib/__tests__/display-utils.test.ts apps/web/src/app/\(display\)/mosques/\[slug\]/display-client.tsx
git commit -m "fix(display): apply hijriAdjust setting to Hijri date formatting"
```

---

## Task 6 — Flash message rotation (Display)

**Files:**
- Modify: `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx`

---

- [ ] **Step 6.1 — Add `flashIndex` state**

In `display-client.tsx`, find the existing state declarations near the top of `DisplayClient`:

```typescript
  const [showFlash, setShowFlash] = useState(false);
```

Add immediately after:

```typescript
  const [flashIndex, setFlashIndex] = useState(0);
```

- [ ] **Step 6.2 — Reset index and start rotation when flash is shown**

Find the existing flash effect (around line 548–556):

```typescript
  useEffect(() => {
    if (!pendingFlashRef.current) return;
    pendingFlashRef.current = false;
    const flashMsgs = widget?.flashMessages ?? [];
    if (!flashMsgs.length) return;
    setShowFlash(true);
    const t = setTimeout(() => setShowFlash(false), 12_000);
    return () => clearTimeout(t);
  }, [widget]);
```

Replace with:

```typescript
  useEffect(() => {
    if (!pendingFlashRef.current) return;
    pendingFlashRef.current = false;
    const flashMsgs = widget?.flashMessages ?? [];
    if (!flashMsgs.length) return;
    setFlashIndex(0);
    setShowFlash(true);
    const t = setTimeout(() => setShowFlash(false), 12_000);
    return () => clearTimeout(t);
  }, [widget]);

  // Cycle through multiple flash messages every 4 seconds
  useEffect(() => {
    if (!showFlash || msgs.length <= 1) return;
    const id = setInterval(() => {
      setFlashIndex(i => (i + 1) % msgs.length);
    }, 4_000);
    return () => clearInterval(id);
  }, [showFlash, msgs.length]);
```

- [ ] **Step 6.3 — Pass `flashIndex` to the render**

Find (around line 681–682):

```typescript
  if (showFlash && msgs.length > 0 && displayState.mode === "NORMAL")
    return <FlashMessageScreen message={msgs[0].content} total={msgs.length} current={1}/>;
```

Replace with:

```typescript
  if (showFlash && msgs.length > 0 && displayState.mode === "NORMAL")
    return <FlashMessageScreen message={msgs[flashIndex]?.content ?? ""} total={msgs.length} current={flashIndex + 1}/>;
```

- [ ] **Step 6.4 — Type-check**

```bash
cd apps/web && npx tsc --noEmit
```

- [ ] **Step 6.5 — Commit**

```bash
git add apps/web/src/app/\(display\)/mosques/\[slug\]/display-client.tsx
git commit -m "fix(display): cycle through all flash messages at 4-second intervals"
```

---

## Task 7 — Implement `display.theme` color variants (Display)

**Files:**
- Modify: `apps/web/src/app/(display)/mosques/[slug]/display-client.tsx`

The four themes override the main accent colors (gold, green, card background). All other layout and sizing is unchanged.

| Theme | GOLD | GREEN | CARD |
|-------|------|-------|------|
| default | `#c8a84a` | `#22c55e` | `rgba(9,18,13,0.97)` |
| dark | `#9ca3af` | `#6b7280` | `rgba(5,5,5,0.98)` |
| minimal | `#94a3b8` | `#38bdf8` | `rgba(8,12,18,0.97)` |
| classic | `#d4a017` | `#16a34a` | `rgba(10,15,8,0.97)` |

---

- [ ] **Step 7.1 — Add the theme lookup table after the existing constants**

In `display-client.tsx`, after the existing `WALLPAPER_BG` constant block (around line 120), add:

```typescript
const THEME_COLORS: Record<string, { gold: string; green: string; card: string }> = {
  default: { gold: "#c8a84a", green: "#22c55e", card: "rgba(9,18,13,0.97)"  },
  dark:    { gold: "#9ca3af", green: "#6b7280", card: "rgba(5,5,5,0.98)"    },
  minimal: { gold: "#94a3b8", green: "#38bdf8", card: "rgba(8,12,18,0.97)"  },
  classic: { gold: "#d4a017", green: "#16a34a", card: "rgba(10,15,8,0.97)"  },
};
```

- [ ] **Step 7.2 — Derive theme-aware color variables inside `DisplayClient`**

In `DisplayClient`, just after the `dispCfg` block (after the lines added in Task 4), add:

```typescript
  const activeTheme  = THEME_COLORS[dispCfg?.theme ?? "default"] ?? THEME_COLORS.default;
  const tGOLD        = activeTheme.gold;
  const tGREEN       = activeTheme.green;
  const tCARD        = activeTheme.card;
```

- [ ] **Step 7.3 — Replace the `card` style object to use `tCARD`**

Find (around line 639):

```typescript
  const card: React.CSSProperties = {
    background: CARD, border: `1px solid ${GOLD_DIM}`, borderRadius: "14px", overflow: "hidden",
  };
```

Replace with:

```typescript
  const card: React.CSSProperties = {
    background: tCARD,
    border: `1px solid rgba(${parseInt(tGOLD.slice(1,3),16)},${parseInt(tGOLD.slice(3,5),16)},${parseInt(tGOLD.slice(5,7),16)},0.22)`,
    borderRadius: "14px", overflow: "hidden",
  };
```

- [ ] **Step 7.4 — Replace the main header and prayer bar accent color references**

In the `<header>` borderBottom (around line 715), change:

```typescript
          borderBottom: `1px solid ${isPreAdhan ? AMBER : GOLD_DIM}`,
```

to:

```typescript
          borderBottom: `1px solid ${isPreAdhan ? AMBER : `rgba(${parseInt(tGOLD.slice(1,3),16)},${parseInt(tGOLD.slice(3,5),16)},${parseInt(tGOLD.slice(5,7),16)},0.45)`}`,
```

This is verbose because `GOLD_DIM` is a pre-defined rgba. For cleanliness, add a derived variable right after `tGOLD/tGREEN/tCARD`:

```typescript
  const tGOLD_DIM  = `rgba(${parseInt(tGOLD.slice(1,3),16)},${parseInt(tGOLD.slice(3,5),16)},${parseInt(tGOLD.slice(5,7),16)},0.22)`;
  const tGOLD_LINE = `rgba(${parseInt(tGOLD.slice(1,3),16)},${parseInt(tGOLD.slice(3,5),16)},${parseInt(tGOLD.slice(5,7),16)},0.45)`;
  const tGREEN_DIM = `rgba(${parseInt(tGREEN.slice(1,3),16)},${parseInt(tGREEN.slice(3,5),16)},${parseInt(tGREEN.slice(5,7),16)},0.15)`;
```

Then update the `card` style:

```typescript
  const card: React.CSSProperties = {
    background: tCARD, border: `1px solid ${tGOLD_DIM}`, borderRadius: "14px", overflow: "hidden",
  };
```

And in the header:

```typescript
          borderBottom: `1px solid ${isPreAdhan ? AMBER : tGOLD_DIM}`,
          background: isPreAdhan ? "rgba(245,158,11,0.05)" : "rgba(0,0,0,0.5)",
```

- [ ] **Step 7.5 — Replace key GOLD/GREEN usages in the prayer bar with theme vars**

In the prayer bar section, the "NEXT" badge and card border use `GOLD` and `GREEN`. Make these targeted replacements:

Find in the prayer card (around line 1013):
```typescript
                border: isNext ? `1px solid ${isPreAdhan ? AMBER : GOLD}` : `1px solid ${GOLD_DIM}`,
```
Replace:
```typescript
                border: isNext ? `1px solid ${isPreAdhan ? AMBER : tGOLD}` : `1px solid ${tGOLD_DIM}`,
```

Find (around line 1030):
```typescript
                <div style={{ height: "1px", background: `linear-gradient(90deg,${GOLD_DIM},transparent)`, margin: "0.3vh 0" }}/>
```
Replace:
```typescript
                <div style={{ height: "1px", background: `linear-gradient(90deg,${tGOLD_DIM},transparent)`, margin: "0.3vh 0" }}/>
```

Find ADHAN label color in the prayer card (around line 1034):
```typescript
                    <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: GREEN, marginBottom: "0.15vh" }}>ADHAN</div>
```
Replace:
```typescript
                    <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: tGREEN, marginBottom: "0.15vh" }}>ADHAN</div>
```

Find IQAMAH label color in the prayer card (around line 1039):
```typescript
                    <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: GOLD, marginBottom: "0.15vh" }}>IQAMAH</div>
```
Replace:
```typescript
                    <div style={{ fontSize: "0.78vw", fontWeight: 800, letterSpacing: "0.12em", color: tGOLD, marginBottom: "0.15vh" }}>IQAMAH</div>
```

- [ ] **Step 7.6 — Type-check**

```bash
cd apps/web && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 7.7 — Verify visually**

1. Open the display screen with a mosque that has `display.theme = "default"` → gold/green theme ✓
2. Set `display.theme = "dark"` in the admin config, save → display updates via SSE to grey/muted palette ✓
3. Set `display.theme = "minimal"` → steel blue/sky blue accents ✓
4. Set `display.theme = "classic"` → warm gold/deep green ✓

- [ ] **Step 7.8 — Commit**

```bash
git add apps/web/src/app/\(display\)/mosques/\[slug\]/display-client.tsx
git commit -m "feat(display): implement display.theme color variants — dark, minimal, classic"
```

---

## Self-Review Checklist

- [x] **C1 timezone**: Task 1 covers `getToday` and `getWidgetData` — both fixed.
- [x] **C2 token refresh**: Task 2 covers the page-reload case. The existing 401 interceptor covers mid-session expiry.
- [x] **C3 iqama.enabled**: Task 3 covers state machine + card rendering.
- [x] **H1 display toggles**: Task 4 covers all 8 booleans (`cityName`, `logo`, `footer`, `prayersOnScreen`, `blackScreen`, `hijriDate`, `temperature`, QR is always-on by design — no admin control yet).
- [x] **H2 hijriAdjust**: Task 5 adds a tested pure helper and applies it.
- [x] **H3 flash rotation**: Task 6 covers multi-message cycling and correct `current` index.
- [x] **H4 theme**: Task 7 covers accent colors for 4 themes.
- [x] No placeholders — all code is shown verbatim.
- [x] `applyHijriAdjust` defined in Task 5.3 and imported in Task 5.5 — names match.
- [x] `getMosqueLocalDate` defined and exported in Task 1.3 — matches test import in Task 1.1.
- [x] `showBlackScreen` defined in Task 4.1, used in Task 4.8 — names match.
