const SPEC = {
  openapi: "3.1.0",
  info: {
    title: "REST and SSE API",
    version: "1.0.0",
    description:
      "Multi-tenant REST & Server-Sent Events (SSE) API for astronomical Islamic prayer schedules, 4K Adhan/Iqamah digital hall displays, photo/video broadcasts, community events, and RBAC administration.",
  },
  servers: [{ url: "/api/v1", description: "Version 1 API Base" }],
  tags: [
    { name: "System", description: "Health & OpenAPI specification" },
    { name: "Authentication & Security", description: "JWT + Refresh rotation, TOTP 2FA, Active Devices, GDPR Export/Delete & Super Admin RBAC" },
    { name: "Mosques & SSE Display", description: "Sanctuary CRUD, 11-section display config, staff RBAC, gallery & real-time TV SSE stream" },
    { name: "Prayer Timetables & Widget", description: "365-day astronomical generator, CSV import/export, monthly shifts & live TV/mobile widget payload" },
    { name: "Announcements, Media & Events", description: "Photo/Video/Text linear interval broadcasts, binary media upload, flash tickers & events" },
    { name: "Engagement & Platform Settings", description: "Worshipper favorites, in-app notifications & Super Admin global settings" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "API liveness & uptime check",
        responses: { "200": { description: "Service healthy" } },
      },
    },
    "/openapi.json": {
      get: {
        tags: ["System"],
        summary: "OpenAPI 3.1 JSON specification",
        responses: { "200": { description: "OpenAPI 3.1 document" } },
      },
    },
    "/docs": {
      get: {
        tags: ["System"],
        summary: "Self-contained HTML OpenAPI 3.1 documentation explorer",
        responses: { "200": { description: "HTML API documentation" } },
      },
    },
    "/auth/resend-verification": {
      post: {
        tags: ["Authentication & Security"],
        summary: "Resend account activation verification email (enumeration-safe)",
        responses: { "200": { description: "Verification email dispatched if unverified" } },
      },
    },
    "/auth/register": {
      post: {
        tags: ["Authentication & Security"],
        summary: "Register a new account with email verification",
        responses: { "201": { description: "Account created" }, "409": { description: "Email already in use" } },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Authentication & Security"],
        summary: "Authenticate with email & password (returns JWT or 2FA challenge)",
        responses: { "200": { description: "Authenticated or 2FA required" }, "401": { description: "Invalid credentials" } },
      },
    },
    "/auth/2fa/verify": {
      post: {
        tags: ["Authentication & Security"],
        summary: "Complete login with 6-digit TOTP authenticator code",
        responses: { "200": { description: "2FA verified and tokens issued" } },
      },
    },
    "/auth/refresh": {
      post: {
        tags: ["Authentication & Security"],
        summary: "Rotate HTTP-only refresh token with reuse family revocation",
        responses: { "200": { description: "New access & refresh tokens issued" } },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Authentication & Security"],
        summary: "Fetch current authenticated user profile",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Safe user profile" } },
      },
      patch: {
        tags: ["Authentication & Security"],
        summary: "Update display name and preferred locale",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Updated user profile" } },
      },
      delete: {
        tags: ["Authentication & Security"],
        summary: "GDPR self-service account deletion (requires current password)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Account deleted and cookies cleared" } },
      },
    },
    "/auth/export": {
      get: {
        tags: ["Authentication & Security"],
        summary: "Export GDPR-compliant JSON archive of profile, sanctuaries & audit trail",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Redacted account export bundle" } },
      },
    },
    "/auth/sessions": {
      get: {
        tags: ["Authentication & Security"],
        summary: "List active login devices & sessions",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Active sessions with isCurrent flag" } },
      },
    },
    "/auth/sessions/{sessionId}": {
      delete: {
        tags: ["Authentication & Security"],
        summary: "Revoke a specific login device session",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Session revoked" } },
      },
    },
    "/auth/users": {
      get: {
        tags: ["Authentication & Security"],
        summary: "List & search platform users with roles, 2FA status & mosque assignments (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Platform user roster" }, "403": { description: "Forbidden" } },
      },
    },
    "/auth/users/{userId}/role": {
      patch: {
        tags: ["Authentication & Security"],
        summary: "Promote or change a user's global RBAC role (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Global role updated" } },
      },
    },
    "/mosques": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Search approved mosques (pagination, city, country, status), or with mine=true the ones you look after",
        responses: { "200": { description: "Paginated mosque directory" } },
      },
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Add a mosque. Any account can; it stays hidden until a super admin approves it",
        security: [{ bearerAuth: [] }],
        responses: {
          "201": { description: "Mosque created, with its approval state" },
          "409": { description: "Page address taken, or too many mosques waiting" },
        },
      },
    },
    "/mosques/approvals": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Mosques waiting for approval, with their photos and who added them (super admin)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Waiting mosques: those with all three photos first, then oldest first" } },
      },
    },
    "/mosques/{id}/approval-photos": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Which of the three photos for the approval are in (staff)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "The id of each photo, or null: outside, inside, screen" } },
      },
    },
    "/mosques/{id}/approval-photos/{kind}": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "One photo for the approval: outside, inside or screen (staff)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "The photo (image/jpeg)" }, "404": { description: "Not sent yet" } },
      },
      put: {
        tags: ["Mosques & SSE Display"],
        summary: "Send or replace a photo for the approval, as image/jpeg of up to 600 KB (staff)",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "The id of each photo, or null" },
          "400": { description: "Not a JPEG" },
          "409": { description: "The mosque is already approved" },
          "413": { description: "The photo is too large" },
        },
      },
    },
    "/mosques/{id}/approve": {
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Approve a mosque and put it online (super admin)",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Mosque approved" },
          "409": { description: "Some of its three photos are missing" },
        },
      },
    },
    "/mosques/{id}/decline": {
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Decline a mosque with a reason its admin can read (super admin)",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Mosque declined" },
          "409": { description: "The mosque is already approved" },
        },
      },
    },
    "/mosques/{id}/request-approval": {
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Ask again after a mosque was declined",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Mosque is waiting for approval again" },
          "409": { description: "Some of its three photos are missing" },
        },
      },
    },
    "/mosques/nearby": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Find online mosques near GPS coordinates (lat, lng, radiusKm) sorted by Haversine distance",
        responses: { "200": { description: "Distance-sorted nearby sanctuaries" } },
      },
    },
    "/mosques/stats/overview": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Live Command Center telemetry (online mosques, connected SSE TVs, broadcasts, audit feed)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Aggregated operational KPIs" } },
      },
    },
    "/mosques/{slugOrId}": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Fetch mosque profile by SEO slug or ID",
        responses: { "200": { description: "Mosque detail" }, "404": { description: "Not found" } },
      },
      patch: {
        tags: ["Mosques & SSE Display"],
        summary: "Update mosque profile, GPS coordinates, capacities, facilities & logo",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Mosque updated" } },
      },
    },
    "/mosques/{id}/config/{section}": {
      patch: {
        tags: ["Mosques & SSE Display"],
        summary: "Update a specific kiosk configuration section (regional, offsets, athan, iqama, jumua, display, eid, content, durations)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Configuration section saved" } },
      },
    },
    "/mosques/{id}/iqamah-changes": {
      put: {
        tags: ["Mosques & SSE Display"],
        summary: "Replace the list of future iqamah changes. Screens apply each one on its start date",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Saved list, without changes that have already started" } },
      },
    },
    "/mosques/{id}/friday-rota": {
      put: {
        tags: ["Mosques & SSE Display"],
        summary: "Replace the list of upcoming Friday speakers and topics",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Saved list, without past Fridays" } },
      },
    },
    "/mosques/{id}/stream": {
      get: {
        tags: ["Mosques & SSE Display"],
        summary: "Real-time Server-Sent Events (SSE) stream for live 4K hall TV kiosks",
        responses: { "200": { description: "text/event-stream push channel" } },
      },
    },
    "/mosques/{id}/broadcast": {
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Push instant commands to connected TVs (refresh, config-updated, flash-now, play-announcement)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Delivered screen count" } },
      },
    },
    "/mosques/{id}/transfer": {
      post: {
        tags: ["Mosques & SSE Display"],
        summary: "Transfer sanctuary Mosque Admin ownership to another registered user by email",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Ownership transferred" } },
      },
    },
    "/mosques/{mosqueId}/widget": {
      get: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Unified live display, mobile companion & website embed payload (today/tomorrow prayers, config, media notices, events)",
        responses: { "200": { description: "Complete mosque display widget payload. `announcements` are showing now; `laterAnnouncements` start in the coming weeks, so a screen can store them and show them on time without internet." } },
      },
    },
    "/mosques/{mosqueId}/prayer-times/generate": {
      post: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Generate 365-day astronomical prayer schedule (MWL, ISNA, KARACHI, MAKKAH, EGYPT, UOIF + SHAFI/HANAFI)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Full year generated with IANA DST handling" } },
      },
    },
    "/mosques/{mosqueId}/prayer-times/rollover": {
      post: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Create a missing year from the latest earlier timetable, corrected for clock-change dates",
        security: [{ bearerAuth: [] }],
        responses: {
          "201": { description: "Timetable created" },
          "409": { description: "That year already has a timetable" },
        },
      },
    },
    "/mosques/{mosqueId}/prayer-times/check": {
      get: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Likely mistakes in the current timetable and whether next year is ready",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "List of issues from today onwards, and the coming year of adhan times" } },
      },
    },
    "/mosques/{mosqueId}/prayer-times/fixing": {
      patch: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Apply floor/ceiling HH:MM clamps and relative offset rules (Fajr before Shuruq, Dhuhr before Asr, Isha after Maghrib)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Fixing rules persisted and applied to timetable" } },
      },
    },
    "/mosques/{mosqueId}/prayer-times/export": {
      get: {
        tags: ["Prayer Timetables & Widget"],
        summary: "Export yearly prayer timetable as CSV",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "text/csv download" } },
      },
    },
    "/mosques/{mosqueId}/announcements": {
      get: {
        tags: ["Announcements, Media & Events"],
        summary: "List mosque announcements in linear sortOrder priority",
        responses: { "200": { description: "Ordered announcements list" } },
      },
      post: {
        tags: ["Announcements, Media & Events"],
        summary: "Create TEXT, IMAGE, or VIDEO announcement with structured details & layout preset",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Announcement created (enforces <=50 total / <=15 active)" } },
      },
    },
    "/mosques/{mosqueId}/media/upload": {
      post: {
        tags: ["Announcements, Media & Events"],
        summary: "Upload binary HD photo (JPG/PNG/WebP/GIF) or video (MP4/WebM/OGG) up to 50 MB",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Uploaded media URL (/api/v1/uploads/...)" } },
      },
    },
    "/mosques/{mosqueId}/events": {
      get: {
        tags: ["Announcements, Media & Events"],
        summary: "List community lectures, classes, Iftar & Eid events",
        responses: { "200": { description: "Events list" } },
      },
      post: {
        tags: ["Announcements, Media & Events"],
        summary: "Schedule a new community event",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Event created" } },
      },
    },
    "/favorites": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "List authenticated user's saved favorite mosques",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Favorite mosques list" } },
      },
      post: {
        tags: ["Engagement & Platform Settings"],
        summary: "Bookmark a mosque as favorite",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Favorite saved" } },
      },
    },
    "/favorites/{mosqueId}": {
      delete: {
        tags: ["Engagement & Platform Settings"],
        summary: "Remove a mosque from user favorites",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Favorite removed" } },
      },
    },
    "/notifications": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "List user's in-app notifications",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Notifications list" } },
      },
    },
    "/notifications/{id}/read": {
      patch: {
        tags: ["Engagement & Platform Settings"],
        summary: "Mark a notification as read",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Notification marked read" } },
      },
    },
    "/notifications/read-all": {
      post: {
        tags: ["Engagement & Platform Settings"],
        summary: "Mark all unread notifications as read",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Unread notifications marked read" } },
      },
    },
    "/mosques/{mosqueId}/subscribe": {
      post: {
        tags: ["Engagement & Platform Settings"],
        summary: "Subscribe authenticated user to mosque timetable, announcement & event notifications",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Subscribed and favorited" } },
      },
    },
    "/settings": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "Read global platform configuration (banner, registration toggle, default method)",
        responses: { "200": { description: "Global settings object" } },
      },
      patch: {
        tags: ["Engagement & Platform Settings"],
        summary: "Update global platform configuration (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Updated global settings" } },
      },
    },
    "/brand": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "Name, logos and browser icon of the site",
        responses: { "200": { description: "Brand; a picture is null while the built-in one is used" } },
      },
      patch: {
        tags: ["Engagement & Platform Settings"],
        summary: "Change the name, or whether it stands next to the logo (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Updated brand" } },
      },
    },
    "/brand/images/{kind}": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "A brand picture: logo-light, logo-dark or favicon",
        responses: { "200": { description: "The picture" }, "404": { description: "The built-in one is used" } },
      },
      put: {
        tags: ["Engagement & Platform Settings"],
        summary: "Send a brand picture as the request body, up to 1 MB (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Updated brand" } },
      },
      delete: {
        tags: ["Engagement & Platform Settings"],
        summary: "Go back to the built-in picture (SUPER_ADMIN)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Updated brand" } },
      },
    },
    "/analytics/overview": {
      get: {
        tags: ["Engagement & Platform Settings"],
        summary: "Sanctuary & platform analytics overview (coverage, 2FA adoption, popular mosques, SSE screens, runtime health)",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Platform analytics snapshot" } },
      },
    },
  },
} as const;

export const openApiSpec = (siteName: string) => ({
  ...SPEC,
  info: { ...SPEC.info, title: `${siteName} ${SPEC.info.title}` },
});
