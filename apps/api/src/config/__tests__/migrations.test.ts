import { readdirSync, readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

const folder = new URL("../../../prisma/migrations/", import.meta.url);
const sql = readdirSync(folder)
  .filter((name) => !name.endsWith(".toml"))
  .map((name) => readFileSync(new URL(`${name}/migration.sql`, folder), "utf8"))
  .join("\n");

/** All statements about one table or type. */
const statements = (kind: "TABLE" | "TYPE", name: string) =>
  sql.match(new RegExp(`(?:CREATE|ALTER) ${kind} "${name}"[^;]*`, "g"))?.join("\n") ?? "";

const columnsOf = (table: string) =>
  [...statements("TABLE", table).matchAll(/(?:\n\s+|ADD COLUMN\s+(?:IF NOT EXISTS\s+)?)"(\w+)"/g)].map((m) => m[1]);

// The live database is changed by hand, so nobody notices there when a file is forgotten.
describe("a new database made from the migration files", () => {
  const { models, enums } = Prisma.dmmf.datamodel;

  it("has every column the app uses", () => {
    const missing = models.flatMap(({ name, fields }) => {
      const made = columnsOf(name);
      return fields.filter((f) => f.kind !== "object" && !made.includes(f.name)).map((f) => `${name}.${f.name}`);
    });
    expect(missing).toEqual([]);
  });

  it("has every choice the app uses", () => {
    const missing = enums.flatMap(({ name, values }) => {
      const made = statements("TYPE", name);
      return values.filter((v) => !made.includes(`'${v.name}'`)).map((v) => `${name}.${v.name}`);
    });
    expect(missing).toEqual([]);
  });
});
