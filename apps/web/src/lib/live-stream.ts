import { useEffect, useRef } from "react";

export interface StreamMessage {
  type?: string;
  message?: string;
  announcementId?: string;
}

interface StreamHandlers {
  onMessage: (message: StreamMessage) => void;
  /** The connection is back after a break, so something may have been missed. */
  onReconnect: () => void;
}

const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 60_000;

/**
 * Listens for live updates from the server. Browsers reconnect after a dropped connection, but
 * give up for good after an error reply (a server restarting, for example), so this keeps trying.
 */
export function openStream(url: string, { onMessage, onReconnect }: StreamHandlers): () => void {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let connectedBefore = false;
  let wait = FIRST_RETRY_MS;

  const connect = () => {
    source = new EventSource(url);
    source.onopen = () => {
      if (connectedBefore) onReconnect();
      connectedBefore = true;
      wait = FIRST_RETRY_MS;
    };
    source.onmessage = (event) => {
      let message: StreamMessage;
      try {
        message = JSON.parse(event.data) as StreamMessage;
      } catch {
        return; // A damaged message. The regular check for changes still runs.
      }
      onMessage(message);
    };
    source.onerror = () => {
      if (source.readyState !== EventSource.CLOSED) return;
      timer = setTimeout(connect, wait);
      wait = Math.min(wait * 2, LONGEST_RETRY_MS);
    };
  };

  connect();
  return () => {
    clearTimeout(timer);
    source.close();
  };
}

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

/** Live updates for one mosque's screens. The latest handlers are always the ones called. */
export function useMosqueStream(mosqueId: string, handlers: StreamHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(
    () =>
      openStream(`${API}/mosques/${mosqueId}/stream`, {
        onMessage: (message) => latest.current.onMessage(message),
        onReconnect: () => latest.current.onReconnect(),
      }),
    [mosqueId]
  );
}
