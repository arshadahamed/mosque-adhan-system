// Runs the site for real screens: builds it, then serves the finished build. start-adhan.bat uses this.
// An edit in this folder reaches the screens only when this starts again, and only if everything builds.
// Otherwise the last good version runs.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const root = path.resolve(import.meta.dirname, "..");
const api = path.join(root, "apps", "api");
const web = path.join(root, "apps", "web");
const apiPort = process.env.PORT ?? "4000";
const webPort = process.env.WEB_PORT ?? "3300";

const env = {
  ...process.env,
  NODE_ENV: "production",
  LIVE: "1",
  PORT: apiPort,
  API_INTERNAL_URL: `http://127.0.0.1:${apiPort}`,
  // Visitors reach the API through the site. "localhost:4000" would be their own device.
  NEXT_PUBLIC_API_URL: "/api/v1",
};
const tsc = createRequire(path.join(api, "package.json")).resolve("typescript/bin/tsc");
const next = createRequire(path.join(web, "package.json")).resolve("next/dist/bin/next");

const builds = [api, web].map((dir) => ({ now: path.join(dir, ".live"), last: path.join(dir, ".live-last") }));
const remove = (dir) => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

/** Marks a build that went through to the end. A start that was cut off leaves one without it. */
const mark = (dir) => path.join(dir, "complete");

/** A ".live-last" that is still there was put aside by a start that never finished: it is the good one. */
function putAside() {
  if (!builds.every(({ now }) => existsSync(mark(now)))) builds.forEach(({ now }) => remove(now));
  const unfinished = builds.some(({ last }) => existsSync(last));
  for (const { now, last } of builds) {
    if (unfinished && existsSync(last)) remove(now);
    else if (!unfinished && existsSync(now)) renameSync(now, last);
  }
}

function bringBack() {
  if (!builds.every(({ last }) => existsSync(last))) return false;
  for (const { now, last } of builds) {
    remove(now);
    renameSync(last, now);
  }
  return true;
}

const succeeds = (cwd, args) => spawnSync(process.execPath, args, { cwd, env, stdio: "inherit" }).status === 0;

/** Starts a program, and starts it again if it stops by itself. */
function keepRunning(name, cwd, args) {
  let child;
  let wanted = true;
  const start = () => {
    child = spawn(process.execPath, args, { cwd, env, stdio: "inherit" });
    child.once("exit", async (code) => {
      if (!wanted) return;
      console.log(`${name} stopped (code ${code}). Starting it again...`);
      await wait(3000);
      if (wanted) start();
    });
  };
  start();
  return async () => {
    wanted = false;
    if (child.exitCode !== null) return;
    child.kill();
    await new Promise((done) => child.once("exit", done));
  };
}

const startApi = () => keepRunning("The API", api, [path.join(".live", "src", "server.js")]);

async function apiAnswers() {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${env.API_INTERNAL_URL}/api/v1/health`).catch(() => null);
    if (res?.ok) return true;
    await wait(500);
  }
  return false;
}

console.log("Building the newest version. This takes about a minute...");
putAside();
let stopApi = async () => {};
let ready = succeeds(api, [tsc, "-p", ".", "--outDir", ".live", "--noEmitOnError"]);
if (ready) {
  // The pages take the brand and the list of mosques from the API while they are built.
  stopApi = startApi();
  ready = (await apiAnswers()) && succeeds(web, [next, "build"]);
}
if (ready) {
  for (const { now, last } of builds) {
    writeFileSync(mark(now), "");
    remove(last);
  }
} else {
  await stopApi();
  if (!bringBack()) {
    console.log("\nThe site could not be built, and there is no earlier version. The reason is above.");
    process.exit(1);
  }
  console.log("\nTHE NEWEST VERSION HAS A MISTAKE (see above). The last good version runs instead.\n");
  startApi();
  await apiAnswers();
}
keepRunning("The site", web, [next, "start", "-p", webPort]);
