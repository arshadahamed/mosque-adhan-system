# Minara

Production-ready, multi-tenant Smart Mosque SaaS for managing astronomical prayer timetables, autonomous 4K Adhan & Iqamah hall displays, community programs, media galleries, staff RBAC, and real-time TV broadcasts — with a full Dark & Light mode public directory and REST/SSE API.

The name, logos and browser icon can be changed by a super admin under **Branding** in the dashboard. Package names, storage keys and the sample accounts keep the project's first name, `mawaqit`, so that nobody is signed out and no screen loses its saved times.

---

## Tech Stack

- **Web (`apps/web`)**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `next-themes` (Dark & Light mode), `lottie-react` (3D animated icons), TanStack Query, Zustand, React Hook Form + Zod, `qrcode.react`
- **API (`apps/api`)**: Express + TypeScript (`/api/v1`), Prisma ORM, Server-Sent Events (SSE), Zod validation, Argon2/Bcrypt + JWT + TOTP 2FA, structured redacted Audit Logging
- **Shared (`packages/shared`)**: Shared Zod schemas, constants, and TypeScript types
- **Database**: PostgreSQL (Supabase / local) via Prisma
- **Cache / Rate Limit**: Upstash Redis with automatic in-memory development fallback

---

## Key Capabilities

### 1. Public Portal & Authentication
- **Andalusian Sanctuary Theme & 6-Locale i18n/RTL**: Complete Dark & Light mode across all public, auth, and admin pages with photorealistic mosque photography, 3D Lottie icons, and a live **EN / العربية (RTL) / FR / DE / TR / TA** language switcher.
- **Mosque Directory (`/mosques`), Mobile Companion (`/mosques/[slug]/mobile`) & Public Messages Board (`/mosques/[slug]/messages`)**:
  - Live search, country/status filtering, GPS **Nearby Mosques** (`GET /api/v1/mosques/nearby`), Qibla bearing, and facility tags.
  - Dedicated smartphone-friendly sanctuary portal (linked directly from the TV's `MOBILE VIEW` QR code and printable QR posters) featuring live Adhan/Iqamah countdowns, monthly calendar with **Ramadan Imsakiyah (Suhoor End & Iftar)** mode, Qibla compass, 1-tap Directions/Call/Sadaqah, playable `onMobile` Photo/Video announcements, and upcoming community events.
  - Dedicated shareable public **Sanctuary Messages & Media Bulletin (`/mosques/[slug]/messages`)** with live SSE updates.
- **Authentication & Security**: Email/password login with single-flight refresh token rotation, registration with password strength meter, email verification + resend link, password reset, **TOTP Two-Factor Authentication (2FA)** QR enrollment, **Active Devices & Session Revocation**, and 1-click GDPR account JSON export & password-verified self-deletion in `/dashboard/profile`.
- **OpenAPI 3.1 Reference (`/api-docs`, `/api/v1/docs` & `/api/v1/openapi.json`)**: Interactive Dark & Light mode REST & SSE API Explorer with tag filtering, `X-Request-ID` tracing, sliding-window rate limiting, SHA-256 `ETag` (`304 Not Modified`) caching on display reads, live API health indicator, and 1-click `curl` copy.
- **Installable PWA**: Built-in Web App Manifest (`/manifest.webmanifest`) for full-screen home-screen installation on smartphones, tablets, and smart TV browsers.

### 2. Live 4K Mosque Kiosk Displays (`/mosques/[slug]`, `/mosques/[slug]/classic`, `/mosques/[slug]/portrait`, `/mosques/[slug]/eid`)
- **Flagship Observatory Kiosk (`/mosques/[slug]`) — Long-Range Cathedral Horology**:
  - Distance-readable typography scaled for 15–25 m prayer halls (`12.6vw` live clock, `6.8vw` Next Adhan & Iqamah vaults, `7.6vw` countdown tiles, and `4.1vw`/`3.4vw` 5-prayer dock).
  - Mosque-timezone locked live wall clock, bilingual Gregorian & Umm al-Qura Hijri calendar, and live **SVG Solar / Night Horizon Arc**.
  - **14 Free 3D-Shaded Animated Lottie Icons**: Offline-resilient 60fps Bodymovin v5.9 animations across every view (`mosque`, `clock`, `crescent`, `sun`, `weather-cloud`, `weather-rain`, `compass`, `adhan`, `silence-phone`, `tasbih`, `lantern`, `media-reel`, `display`, `security`).
  - **Live Qibla Astrolabe Compass** (bearing + cardinal direction toward Makkah), **Rich 3D Weather Telemetry** (temperature, humidity, feels-like), and mosque facility/capacity badges.
  - **Sacred Islamic Times**: Shuruq, Duha/Ishraq, Islamic Midnight, Tahajjud (Last Third of Night), multi-session **Jumu'ah** & **Eid** banners (with automatic 1-week-prior Eid countdown), and automatic **Ramadan Mode** (Imsak, Suhoor, Iftar, **Tharaweeh time**, and fasting duration).
  - **Photo, Video & Text Announcement Showcase with Linear Interval Gaps**:
    - Displays uploaded HD photos, MP4/WebM videos, YouTube links, or editorial text notices full-screen in exact synchronized linear order (`[Prayer Board Gap] → [Notice #1] → [Prayer Board Gap] → [Notice #2] → …`).
    - Supports **3 modifiable layouts** (`Split + Details`, `Cinema Widescreen`, `Editorial Card`), structured **Date & Time**, **Location**, **Speaker / Contact** cards, optional QR codes, pinned live Clock & Next Prayer safety bar, and automatic pre-Adhan pause protection.
  - **Autonomous Fullscreen State Machine**:
    `NORMAL → PRE_ADHAN → ADHAN_CALLING → IQAMAH_COUNTDOWN (60-tick glowing ring) → SILENCE PHONE → ROWS (how to straighten the rows) → PRAYER_DARK (Black Screen) → POST_PRAYER_DHIKR → NORMAL`
  - **Jumu'ah Screen**: On Fridays it shows the khateeb and topic in large text on all four layouts, from 20 minutes before each Jumu'ah time until the prayer ends. During the khutbah and prayer the current time stands above them in very large digits. Type them under `Adhan and iqamah`, `Jumu'ah`, or plan later Fridays under `Planned changes`. Two switches turn the reminder before and the dark screen during it on or off.
  - **Tharaweeh Screens**: On the nights of Ramadan, all four layouts go from Isha to a full-screen countdown (hours, minutes and seconds in a ring of light, with the start time, the time now and the Hijri date), then to a dark, still screen while Tharaweeh is prayed, and back to the usual board. Switch it on under `Adhan and iqamah`, `Ramadan mode`, and choose a set time or a number of minutes after Isha, the length of Isha and of Tharaweeh, and whether to show the countdown. Everything follows from the clock and the saved settings, so it works without internet and finds the right moment again after a restart.
  - **Adhan Screen**: While the adhan is being called, all four layouts show the prayer's name and both times in very large text, beside a film of a turning 3D minaret under the sky of that hour. The films, about 2.5 MB each, are stored on the screen, so they also play without internet. Their sources are in `apps/web/scripts/scenes`.
  - **Real-Time SSE Sync**: Receives live config pushes, hard refreshes, instant urgent alerts (`flash-now`), and on-demand media showcases (`play-announcement`), plus a floating `?` / `H` TV Remote & Keyboard Shortcuts modal.
  - **Starts and Runs Without Internet**: Open a screen's address once and leave it online for about a minute. It then has all four layouts, icons, fonts, pictures, videos and 13 months of prayer times stored on the device, so it also starts after a power cut without internet. When the connection returns it updates by itself, and restarts for a new site version only between prayers. This needs `https` and a production build. YouTube videos and videos over 150 MB are not stored; their picture or text is shown instead.
  - **Live Config Simulator**: Append `?simulate=adhan|iqamah|silence|rows|blackscreen|dhikr|jumua|jumua-during|ramadan|taraweeh|taraweeh-during|eid|eid-adha|announcement|flash` to preview any autonomous screen on demand.
- **Eid Screen (`/mosques/[slug]/eid`)**:
  - Up to three Eid prayers in large digits, each with its place and imam, above the five daily prayers with adhan and iqamah. A niche with a hanging lamp counts down to whatever comes next, an Eid prayer or a daily one, and only that is marked in gold. Before the day it shows how many days are left, during an Eid prayer it asks for silence, and after the last one it shows a large clock.
  - The main display changes to it by itself on `1 Shawwal` and `10 Dhul Hijjah` by the mosque's Hijri date setting, or at once from the admin page. Set the times, places, imams and the length of a prayer under `Adhan and iqamah`, `Eid`. Until there is a time, the screen says so and never shows an invented one.
  - Emerald for **Eid al-Fitr**, burgundy for **Eid al-Adha**, or ivory with a light theme, on wide, upright and phone screens. The takbir, Fitrana or Qurbani, the note about the place and the mosque's own messages take turns on the bottom line.
- **Classic Minimal Board (`/mosques/[slug]/classic`)**: Streamlined 2-column high-contrast TV view supporting all 8 themes (including Daylight Ivory Light Mode), 3D Qibla & weather icons, linear media announcements, Black Screen, and SSE urgent alerts.
- **9:16 Portrait Lobby Totem Kiosk (`/mosques/[slug]/portrait`)**: Vertical `1080×1920` display purpose-built for standing foyer totems and rotated HDMI screens, featuring stacked 5-prayer Adhan/Iqamah horology, colossal clock, Next Congregation countdown, 3D Lottie icons, linear Photo/Video showcase, Black Screen, and QR footer.

### 3. Smart Mosque Admin Suite (`/dashboard`)
- **Command Center (`/dashboard`)**: Live KPI telemetry (Mosques Online, Connected SSE TVs, Active Broadcasts, Upcoming Events), **Sanctuary Health & Platform Analytics** (`GET /api/v1/analytics/overview`), 1-click Online/Offline toggles, and real-time Audit Feed.
- **Platform Users & Global RBAC (`/dashboard/users`)**: Super Admin user directory with 2FA/verified KPIs, search & role filtering, active device session counts, assigned sanctuary chips, inline global role management, and **Global Platform Settings** (`/api/v1/settings`).
- **Activity & Audit Log (`/dashboard/activity`)**: Searchable, entity-, actor-email-, and date-range-filterable log with automatic sensitive-key redaction and formula-safe **CSV Export**, plus a live **Sanctuary Inbox Notification Bell** in the dashboard header.
- **Live Display Studio (`/dashboard/mosques/[id]/display`)**: Embedded 16:9 & 9:16 TV preview (`Modern`, `Classic`, `Portrait 9:16`, `Eid Special`, `Media Notice`), copyable kiosk URLs, **Embeddable Mosque Website Widget Builder** (`/mosques/[slug]/embed` with 1-click `<iframe>` HTML copy), connected screen count, instant urgent banner & notice playback (`POST /broadcast`), force sync/reload, and instant theme/wallpaper presets.
- **Prayer Times Configuration Studio (`/dashboard/mosques/[id]/config`)**:
  - Built-in **Feature Diagnostic Health Strip**, **Interactive 16:9 Screen Simulator**, and **Live Schedule Impact Preview Table**.
  - Regional settings, **Manual Adhan Offsets (±30m)**, Al-Athan presets & duration, per-prayer **Delay (+min) / Fixed Time (`HH:MM`) / Disabled** Iqamah rules, Black Screen & Salah durations, Jumu'ah, Straightening the Rows, Adhkar after Prayer (Arabic, with the meaning in English if wanted), **Special Eid Display & 3 Jama'ah Sessions**, Imsak, synthesized **Test Chime** audio preview, **1-Click Config JSON Export/Import**, and all 8 Dark/Light themes.
- **Prayer Timetable Manager (`/dashboard/mosques/[id]/prayer-times`)**: Multi-year switcher, **1-Click 365-Day Astronomical Generator** (`MWL`, `ISNA`, `KARACHI`, `MAKKAH`, `EGYPT`, `UOIF` + `SHAFI`/`HANAFI` with automatic IANA DST), **Fixing & High-Latitude Clamp Rules** (`PATCH /fixing` floor/ceiling clamps & relative Shuruq/Maghrib offsets), Copy From Another Mosque, Monthly ±Minute Shifter, CSV Import/Export, and live Iqamah preview.
- **Media Broadcasts & Linear Interval Studio (`/dashboard/mosques/[id]/announcements`)**:
  - Direct **Photo & Video file upload** (`POST /api/v1/mosques/:id/media/upload`, up to 50 MB), external URL / YouTube support, Mosque Gallery quick-pick, structured detail fields, live TV mini-preview, linear interval gap timeline diagram, 50/15 quota bar, Up/Down linear priority reorder, instant **"Play on TV Now"** SSE trigger, and scrolling Flash ticker preview.
- **Community Events, Staff RBAC, Ownership Transfer & Media Gallery / QR Kit**: Upcoming/Past/Category events, email-based staff RBAC (`MOSQUE_ADMIN` / `STAFF`), **Sanctuary Ownership Transfer** (`POST /api/v1/mosques/:id/transfer`), gallery assets with 1-click **Set TV BG** / **Set Logo**, and downloadable printable SVG QR posters.

---

## Monorepo Layout

```text
apps/api          # Express REST + SSE API, Prisma schema, seed, astronomical calculator
apps/web          # Next.js 16 frontend (Public, Auth, Admin Suite & 4K Live Kiosk Displays)
packages/shared   # @mawaqit/shared — shared Zod schemas & constants
docs/             # SRS, architecture, database, API, and roadmap specs
```

---

## Getting Started

```bash
pnpm install

# Configure environment variables in apps/api/.env and apps/web/.env.local
pnpm --filter @mawaqit/api db:migrate
pnpm --filter @mawaqit/api db:seed

# Start API (:4000) and Web (:3300) together
pnpm dev
```

### Real screens

`npm run live` builds the site and serves the finished build on port 3300. `start-adhan.bat` does this together with the Cloudflare tunnel, and `stop-adhan.bat` stops both. Edits in this folder reach the screens only after a stop and a start. If the newest version does not build, the last good one runs instead. Do not use `npm run dev` for real screens: there, every edit reaches them at once.

### Seeded Development Accounts

`db:seed` creates these accounts with the passwords you set in `apps/api/.env`. It stops if one is missing.

| Role | Email | Password setting |
| :--- | :--- | :--- |
| **Super Admin** | `admin@mawaqit.local` | `SEED_ADMIN_PASSWORD` |
| **Mosque Admin** | `imam@alazhar.lk` | `SEED_IMAM_PASSWORD` |
| **Staff** | `staff@paris-mosque.fr` | `SEED_STAFF_PASSWORD` |

### Running Tests & Checks

```bash
pnpm -r test
pnpm --filter @mawaqit/api typecheck
pnpm --filter @mawaqit/web lint
```
