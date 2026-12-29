import type { Metadata } from "next";
import { ApiDocsClient } from "./api-docs-client";

export const metadata: Metadata = {
  title: "OpenAPI 3.1 reference",
  description:
    "Interactive REST & Server-Sent Events (SSE) API documentation for prayer schedules, 4K TV displays, mobile portals, and RBAC.",
};

export default function ApiDocsPage() {
  return <ApiDocsClient />;
}
