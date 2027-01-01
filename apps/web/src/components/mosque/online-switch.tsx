"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { YesNoToggle } from "@/components/ui/toggle";
import { ApprovalBadge } from "@/components/mosque/approval";
import { api } from "@/lib/api";
import { isApproved, type Approval } from "@/lib/approval";
import { cn } from "@/lib/utils";

export interface SwitchedMosque {
  id: string;
  name: string;
  status: string;
  approval?: Approval;
}

/** Whether the public can see a mosque. Until it is approved, its approval stands here instead. */
export function OnlineSwitch({ mosque, className }: { mosque: SwitchedMosque; className?: string }) {
  const queryClient = useQueryClient();
  const online = mosque.status === "ONLINE";
  const change = useMutation({
    mutationFn: () => api.patch(`/mosques/${mosque.id}`, { status: online ? "OFFLINE" : "ONLINE" }),
    onSettled: () => {
      for (const key of ["mosque", "mosque-sidebar"]) queryClient.invalidateQueries({ queryKey: [key, mosque.id] });
      for (const key of ["admin-mosques", "dashboard-mosques", "dashboard-overview-stats"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });

  if (!isApproved(mosque)) return <ApprovalBadge approval={mosque.approval} className={cn("h-9", className)} />;

  const id = `online-${mosque.id}`;
  return (
    <span className={cn("inline-flex min-h-11 items-center gap-2.5", change.isPending && "opacity-60", className)}>
      <YesNoToggle id={id} value={online} onChange={() => !change.isPending && change.mutate()} />
      <label htmlFor={id} className="cursor-pointer py-2.5 text-[15px] font-medium text-foreground">
        {online ? "Online" : "Offline"}
        <span className="sr-only">, {mosque.name}</span>
      </label>
      {change.isError && <span role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">Not changed. Try again.</span>}
    </span>
  );
}
