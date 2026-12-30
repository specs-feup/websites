// Publishes dist/ to Cloudflare. usage: npm run deploy
//
// Cloudflare can serve a new page up to a minute before its files, so this first publishes the new files next to the
// pages that are live, waits for them, and then publishes the new pages. Pages that are already open load their files for
// every run, so the build that was live is kept too. Older builds are deleted here.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toolIds } from "./build.ts";

const site = "https://specs-tools.lmsousa.workers.dev/", dist = join(import.meta.dirname, "dist");
const publish = () => execFileSync("cf", ["deploy", "./dist"], { cwd: import.meta.dirname, stdio: ["ignore", "ignore", "inherit"] });
const buildIn = (html: string) => html.match(/b\/([\da-f]{10})\/main\.js/)?.[1];

const changed: { page: string; next: string; live: string; files: string[] }[] = [];
for (const id of toolIds) {
  const page = join(dist, id, "index.html"), builds = join(dist, id, "b");
  if (!existsSync(page)) throw Error(`dist/${id} is missing. Run: npm run build ${id}`);
  const next = readFileSync(page, "utf8"), live = await (await fetch(`${site}${id}/`)).text(), build = buildIn(next)!;
  for (const old of readdirSync(builds)) if (old !== build && old !== buildIn(live)) rmSync(join(builds, old), { recursive: true });
  console.log(`${id}: ${buildIn(live) ?? "nothing"} -> ${build}`);
  if (buildIn(live) && buildIn(live) !== build)
    changed.push({ page, next, live, files: readdirSync(join(builds, build), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(dist.length + 1)) });
}

if (changed.length) {
  console.log("Publishing the new files");
  try {
    for (const { page, live } of changed) writeFileSync(page, live);
    publish();
  } finally {
    for (const { page, next } of changed) writeFileSync(page, next);
  }
  const waiting = changed.flatMap(c => c.files);
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (let file; (file = waiting.pop());) await served(file);
  }));
}
console.log("Publishing the pages");
publish();
console.log(site);

/** Waits until a file has been there five times in a row, because Cloudflare has many servers. */
async function served(file: string) {
  for (let seen = 0, tries = 0; seen < 5; tries++) {
    if (tries > 200) throw Error(`${file} did not appear. The old pages are still live.`);
    const { ok } = await fetch(site + file.replaceAll("\\", "/"), { method: "HEAD" }).catch(() => ({ ok: false }));
    seen = ok ? seen + 1 : 0;
    if (!ok) await new Promise(resolve => setTimeout(resolve, 1000));
  }
}
