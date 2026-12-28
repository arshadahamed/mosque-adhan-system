import type { Response } from "express";

const clients = new Map<string, Set<Response>>();

export function addClient(mosqueId: string, res: Response): void {
  if (!clients.has(mosqueId)) clients.set(mosqueId, new Set());
  clients.get(mosqueId)!.add(res);
}

export function removeClient(mosqueId: string, res: Response): void {
  clients.get(mosqueId)?.delete(res);
  if (clients.get(mosqueId)?.size === 0) clients.delete(mosqueId);
}

export function getConnectedClientCount(mosqueId: string): number {
  return clients.get(mosqueId)?.size ?? 0;
}

export function getTotalConnectedClients(): number {
  let total = 0;
  for (const set of clients.values()) total += set.size;
  return total;
}

export function notifyMosque(
  mosqueId: string,
  payload: Record<string, unknown> = { type: "config-updated" }
): number {
  const conns = clients.get(mosqueId);
  if (!conns?.size) return 0;
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  let delivered = 0;
  for (const res of conns) {
    try {
      res.write(msg);
      delivered += 1;
    } catch {
      // ignore stale socket
    }
  }
  return delivered;
}
