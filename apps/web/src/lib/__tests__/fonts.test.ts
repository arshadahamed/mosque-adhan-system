import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(__dirname, "../..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" });
const read = (file: string) => readFileSync(path.join(src, file), "utf8");

describe("fonts", () => {
  // Google now and then answers with an address that Next.js cannot read, and then the whole build fails.
  it("come from this project and never from Google", () => {
    const asking = files
      .filter((file) => /\.(tsx?|css)$/.test(file) && !file.includes("__tests__"))
      .filter((file) => /next\/font\/google|fonts\.(googleapis|gstatic)\.com/.test(read(file)));
    expect(asking).toEqual([]);
  });

  it("are all used, and no file is missing", () => {
    const inFolder = files.filter((file) => file.endsWith(".woff2")).map((file) => path.basename(file));
    const used = [...read("fonts/index.ts").matchAll(/"\.\/([\w-]+\.woff2)"/g)].map(([, file]) => file);
    expect(used.length).toBeGreaterThan(0);
    expect(inFolder.sort()).toEqual(used.sort());
  });
});
