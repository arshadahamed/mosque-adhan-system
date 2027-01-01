import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RAMADAN_PICTURES } from "../ramadan-scene";

describe.each(Object.entries(RAMADAN_PICTURES))("the picture of the %s", (_, address) => {
  const file = readFileSync(join(__dirname, "../../../public", address.split("?")[0]));

  it("has a see-through background, so it can hang in any sky", () => {
    // An extended WebP file names what it holds in its 21st byte; this bit stands for transparency.
    expect(file.toString("latin1", 8, 16)).toBe("WEBPVP8X");
    expect(file[20] & 0x10).toBe(0x10);
  });

  it("is small enough for a weak connection", () => {
    expect(file.length).toBeLessThan(150 * 1024);
  });
});
