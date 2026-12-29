import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openStream } from "../live-stream";

class FakeSource {
  static CLOSED = 2;
  static all: FakeSource[] = [];
  readyState = 0;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onerror?: () => void;
  constructor(public url: string) {
    FakeSource.all.push(this);
  }
  close() {
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  /** `final`: the browser gave up, as it does after an error reply such as 502. */
  fail(final: boolean) {
    this.readyState = final ? 2 : 0;
    this.onerror?.();
  }
}
const sources = FakeSource.all;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", FakeSource);
  sources.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("openStream", () => {
  const start = () => {
    const onMessage = vi.fn();
    const onReconnect = vi.fn();
    return { onMessage, onReconnect, close: openStream("/stream", { onMessage, onReconnect }) };
  };

  it("passes on messages and ignores damaged ones", () => {
    const { onMessage } = start();
    sources[0].onmessage?.({ data: '{"type":"refresh"}' });
    sources[0].onmessage?.({ data: "{oops" });
    expect(onMessage.mock.calls).toEqual([[{ type: "refresh" }]]);
  });

  it("catches up after a reconnect, but not on the first connection", () => {
    const { onReconnect } = start();
    sources[0].open();
    expect(onReconnect).not.toHaveBeenCalled();
    sources[0].fail(false); // the browser retries this one by itself
    vi.advanceTimersByTime(120_000);
    expect(sources).toHaveLength(1);
    sources[0].open();
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it("opens a new connection when the browser has given up, waiting longer each time", () => {
    const { onReconnect } = start();
    sources[0].open();
    sources[0].fail(true);
    vi.advanceTimersByTime(5_000);
    expect(sources).toHaveLength(2);
    sources[1].fail(true);
    vi.advanceTimersByTime(5_000);
    expect(sources).toHaveLength(2);
    vi.advanceTimersByTime(5_000);
    expect(sources).toHaveLength(3);
    sources[2].open();
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it("stops for good when the screen closes", () => {
    const { close } = start();
    sources[0].fail(true);
    close();
    vi.advanceTimersByTime(120_000);
    expect(sources).toHaveLength(1);
  });
});
