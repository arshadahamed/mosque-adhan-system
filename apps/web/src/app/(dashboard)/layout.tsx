import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AuthGuard } from "@/components/auth/auth-guard";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    // Outside the guard, so that the page is in its colours while the sign-in is checked.
    <div className="admin-theme min-h-dvh">
      <AuthGuard>
        <DashboardShell>{children}</DashboardShell>
      </AuthGuard>
    </div>
  );
}
