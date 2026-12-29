import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRAYER_CFG } from "@/components/display/kiosk-theme";
import { adhanScene } from "../adhan-scene";

const fileAt = (address: string) => readFileSync(join(__dirname, "../../../public", address.split("?")[0]));

/** The parts an MP4 file is made of, in order. */
function partsOf(file: Buffer) {
  const names: string[] = [];
  for (let at = 0; at < file.length; at += file.readUInt32BE(at)) names.push(file.toString("latin1", at + 4, at + 8));
  return names;
}

/** What a player needs to be able to do. This stands in the film's description of its pictures. */
function demandsOf(file: Buffer) {
  const at = file.indexOf("avc1", file.indexOf("stsd"));
  const settings = file.indexOf("avcC", at);
  return { width: file.readUInt16BE(at + 28), height: file.readUInt16BE(at + 30), level: file[settings + 7] / 10 };
}

describe.each(PRAYER_CFG.map((p) => p.key))("the 3D scene of the %s adhan", (prayer) => {
  const { film, still } = adhanScene(prayer);

  it("is a film that a simple TV box can play", () => {
    const { width, height, level } = demandsOf(fileAt(film));
    // The smallest H.264 players stop at 1920 x 1088.
    expect(width).toBe(height);
    expect(height).toBeLessThanOrEqual(1088);
    expect(level).toBeLessThanOrEqual(4);
  });

  it("starts to play before all of it has arrived", () => {
    const parts = partsOf(fileAt(film));
    expect(parts).toContain("moov");
    expect(parts.indexOf("moov")).toBeLessThan(parts.indexOf("mdat"));
  });

  it("has no sound, so no browser keeps it from starting", () => {
    expect(fileAt(film).includes("mp4a")).toBe(false);
  });

  it("is small enough for a weak connection", () => {
    expect(fileAt(film).length).toBeLessThan(8 * 1024 * 1024);
    expect(fileAt(still).length).toBeLessThan(200 * 1024);
  });
});
