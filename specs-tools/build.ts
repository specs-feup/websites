// Builds dist/<tool>: a folder with everything one tool needs. usage: node build.ts [tool ...]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { gzipSync, zstdDecompressSync } from "node:zlib";
import { build, type BuildOptions, type Plugin } from "esbuild";
import type { Tool } from "./src/tool.ts";
import { untar } from "./src/untar.ts";

const root = import.meta.dirname, inRoot = (...path: string[]) => join(root, ...path);
export const toolIds = ["clava", "kadabra", "metafor", "alpakka"]; // in the order of the tabs
export const loadTool = async (id: string) => (await import(`./tools/${id}/tool.ts`)).default as Tool;

export async function buildTool(id: string) {
  const tool = await loadTool(id), folder = inRoot("tools", id), work = inRoot(".build", id), out = join(work, "out");
  rmSync(work, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  installPackages(folder);
  const packages = { weaver: join(folder, "node_modules/@specs-feup", id), lara: join(folder, "node_modules/@specs-feup/lara") };
  const { version } = JSON.parse(readFileSync(join(packages.weaver, "package.json"), "utf8"));
  console.log(`${tool.name} ${version}`);

  await buildJava(id, tool, packages.weaver, work, out);
  const loader = tool.dumper && await addDumper(tool.dumper, packages.weaver, work, out);
  await buildScripts(id, packages, out);
  await buildPage(id, folder, loader, out);
  cpSync(inRoot("src/page/partners"), out, { recursive: true });

  // Each build has its own folder, named after its content, so a browser never mixes two builds
  const hash = createHash("sha256");
  for (const file of files(out)) hash.update(file).update(readFileSync(join(out, file)));
  const buildFolder = "b/" + hash.digest("hex").slice(0, 10), site = inRoot("dist", id), target = join(site, buildFolder);
  mkdirSync(join(site, "b"), { recursive: true });
  rmSync(target, { recursive: true, force: true });
  renameSync(out, target);
  cpSync(inRoot("src/page/sw.js"), join(site, "sw.js"));
  cpSync(join(folder, "favicon.ico"), join(site, "favicon.ico"));
  writeFileSync(join(site, "index.html"), fill("src/page/index.html", {
    id, version, build: buildFolder, tabs: await links(id), about: readFileSync(join(folder, "about.html"), "utf8"),
    name: tool.name, language: tool.language, color: tool.color, onColor: tool.onColor, cheerpj: tool.cheerpj,
  }));
  console.log(`  dist/${id}/${buildFolder}`);
}

/** The page that lists the tools, and the headers for Cloudflare */
export async function buildHome() {
  writeFileSync(inRoot("dist/index.html"), fill("src/page/home.html", { tools: await links() }));
  cpSync(inRoot("node_modules/@fontsource/lato/files/lato-latin-400-normal.woff2"), inRoot("dist/lato.woff2"));
  writeFileSync(inRoot("dist/_headers"), "/*\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: require-corp\n");
}

const files = (folder: string) => readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(f => statSync(join(folder, f)).isFile()).sort();
const fill = (template: string, values: Record<string, string>) => readFileSync(inRoot(template), "utf8").replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name]);

async function links(current?: string) {
  const logo = readFileSync(inRoot("src/page/logo.svg"), "utf8").trim();
  return (await Promise.all(toolIds.map(async id => {
    const { name, language, color, onColor } = await loadTool(id);
    if (current) return `<a href="../${id}/"${id === current ? ' aria-current="page"' : ` title="${language}"`}>${logo}<span>${name}</span></a>`;
    return `<a href="${id}/" style="--tool: ${color}; --on-tool: ${onColor}">${logo}<b>${name}</b>${language}</a>`;
  }))).join("\n");
}

function installPackages(folder: string) {
  const installed = join(folder, "node_modules/.package-lock.json"), lock = join(folder, "package-lock.json");
  if (!existsSync(installed) || statSync(installed).mtimeMs < statSync(lock).mtimeMs) execFileSync("npm", ["ci", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: folder, stdio: "inherit", shell: process.platform === "win32" });
}

/** Compiles the page's Java code against the weaver's jars, and packs it all for the browser. */
async function buildJava(id: string, tool: Tool, weaver: string, work: string, out: string) {
  const jars = join(weaver, "java-binaries"), classes = join(work, "classes"), sources = globSync([inRoot("java/web/*.java"), inRoot("tools", id, "java/**/*.java")]);
  for (const patch of tool.patches ?? []) sources.push(await patchLibrary(patch, jars, work));
  if (existsSync(inRoot("tools", id, "resources"))) cpSync(inRoot("tools", id, "resources"), classes, { recursive: true });
  const classPath = [...new Set(globSync(join(jars, "**/*.jar")).map(dirname))].map(f => join(f, "*")).join(process.platform === "win32" ? ";" : ":");
  execFileSync("javac", ["--release", "17", "-nowarn", "-Xlint:none", "-cp", classPath, "-d", classes, ...sources], { stdio: "inherit" });
  execFileSync("java", [inRoot("java/Pack.java"), out, classes, jars, tool.startJars ?? ""], { stdio: "inherit" });
}

async function patchLibrary(patch: NonNullable<Tool["patches"]>[number], jars: string, work: string) {
  const [group, name] = patch.library.split(":"), jar = globSync(join(jars, `**/${name}-*.jar`))[0];
  const version = basename(jar, ".jar").slice(name.length + 1), sources = join(work, name + "-sources.jar"), target = join(work, "patched");
  writeFileSync(sources, await fetchFile(`https://repo1.maven.org/maven2/${group.replaceAll(".", "/")}/${name}/${version}/${name}-${version}-sources.jar`));
  mkdirSync(target);
  execFileSync("jar", ["--extract", "--file", sources, patch.file], { cwd: target });
  const file = join(target, patch.file), text = readFileSync(file, "utf8");
  if (!text.includes(patch.replace)) throw Error(`${name} ${version} no longer has the text that tools/*/tool.ts replaces in ${patch.file}`);
  writeFileSync(file, text.replace(patch.replace, patch.with));
  return file;
}

/** Adds the dumper's files. Returns its JavaScript loader. */
async function addDumper({ archives, tag }: NonNullable<Tool["dumper"]>, weaver: string, work: string, out: string) {
  const release = tag && findInJars(join(weaver, "java-binaries"), tag, work);
  if (release) console.log("  dumper " + release);
  let loader = "";
  for (const archive of archives) {
    const tar = zstdDecompressSync(await fetchFile(archive.replace("{tag}", release ?? "")));
    if (archive.includes("includes")) {
      writeFileSync(join(out, "headers.tar.gz"), gzipSync(tar, { level: 9 }));
      continue;
    }
    for (const { name, data } of untar(tar)) {
      if (name.endsWith(".wasm")) writeFileSync(join(out, "dumper.wasm.gz"), gzipSync(data, { level: 9 }));
      else if (name.endsWith(".mjs")) writeFileSync((loader = join(work, name)), data);
      else {
        mkdirSync(join(out, dirname(name)), { recursive: true }); // licenses
        writeFileSync(join(out, name), data);
      }
    }
  }
  return loader;
}

function findInJars(jars: string, file: string, work: string) {
  for (const jar of globSync(join(jars, "**/*.jar"))) {
    execFileSync("jar", ["--extract", "--file", jar, file], { cwd: work });
    if (existsSync(join(work, file))) return readFileSync(join(work, file), "utf8").trim();
  }
  throw Error(`No jar has ${file}`);
}

/** Downloads an address, or reads a file. Downloads are kept, because released files do not change. */
async function fetchFile(address: string) {
  if (!address.startsWith("https:")) return readFileSync(inRoot(address));
  const kept = inRoot(".build/downloads", address.replace(/[^\w.-]+/g, "_"));
  if (!existsSync(kept)) {
    const response = await fetch(address);
    if (!response.ok) throw Error(`${response.status} for ${address}`);
    mkdirSync(dirname(kept), { recursive: true });
    writeFileSync(kept, new Uint8Array(await response.arrayBuffer()));
  }
  return readFileSync(kept);
}

const common: BuildOptions = { bundle: true, format: "esm", target: "es2024", minify: true, keepNames: true, logLevel: "warning", nodePaths: [inRoot("node_modules")] };

/** The worker that runs scripts, and one file for each module that a script can import */
async function buildScripts(id: string, packages: { weaver: string; lara: string }, out: string) {
  const nodeModules = readdirSync(inRoot("src/worker/node")).map(f => basename(f, ".ts")), entryPoints: Record<string, string> = { "script-worker": inRoot("src/worker/main.ts") };
  for (const name of nodeModules) entryPoints["node/" + name] = inRoot("src/worker/node", name + ".ts");
  for (const [name, folder] of Object.entries(packages))
    for (const file of globSync(["api/**/*.{js,ts}", "code/{Weaver,WeaverConfiguration,sideEffects}.{js,ts}"], { cwd: folder }))
      if (!/\.(d|test|config)\.[jt]s$/.test(file)) entryPoints[`${name}/${file.slice(0, -3)}`] = join(folder, file);

  const resolve: Plugin = {
    name: "weaver",
    setup(build) {
      build.onResolve({ filter: /^(weaver|@specs-feup\/\w+)\// }, ({ path }) => {
        const [, name, module] = path.match(/^(?:@specs-feup\/)?(\w+)\/(.+?)(?:\.[jt]s)?$/)!, file = join(name === "lara" ? packages.lara : packages.weaver, module);
        return { path: existsSync(file + ".ts") && !existsSync(file + ".js") ? file + ".ts" : file + ".js" };
      });
      // Node's modules come from src/worker/node, except for the packages that those files wrap
      build.onResolve({ filter: /^(node:)?[a-z_-]+$/ }, ({ path, importer }) => {
        const name = path.replace("node:", "");
        if (nodeModules.includes(name) && !importer.startsWith(inRoot("src/worker/node"))) return { path: inRoot("src/worker/node", name + ".ts") };
      });
      // The API imports the user's files with import(variable), which only the page's loader can find
      build.onLoad({ filter: /@specs-feup[\\/]\w+[\\/](api|code)[\\/].*\.[jt]s$/ }, ({ path }) => ({
        loader: "ts", contents: readFileSync(path, "utf8").replace(/(?<![.\w])import\((?=\s*[^"'`\s])/g, "globalThis.__import("),
      }));
    },
  };
  await build({ ...common, nodePaths: [...common.nodePaths!, inRoot("tools", id, "node_modules")], entryPoints, outdir: out, splitting: true, chunkNames: "chunks/[hash]", plugins: [resolve], define: { WEAVER: JSON.stringify(id), NODE_MODULES: JSON.stringify(nodeModules) } });
}

/** The page, and the worker for its dumper */
async function buildPage(id: string, folder: string, loader: string | undefined, out: string) {
  const examples = readdirSync(join(folder, "examples")).map(name => {
    const text = (pattern: string) => readFileSync(globSync(join(folder, "examples", name, pattern))[0], "utf8");
    return { name, source: text("source.*"), script: text("script.*") };
  });
  const bytes = ["core.jar", "boot.jar", "packages.txt", "dumper.wasm.gz", "headers.tar.gz"].map(f => join(out, f)).filter(existsSync).reduce((sum, f) => sum + statSync(f).size, 0);
  const resolve: Plugin = {
    name: "tool",
    setup(build) {
      build.onResolve({ filter: /^tool(\/|$)/ }, ({ path }) => ({ path: join(folder, path === "tool" ? "tool.ts" : path.slice(5)) }));
      build.onResolve({ filter: /^dumper$/ }, () => ({ path: loader! }));
    },
  };
  const entryPoints: Record<string, string> = { main: inRoot("src/page/main.ts") };
  if (loader) entryPoints["dumper-worker"] = inRoot("src/dumper-worker.ts");
  await build({ ...common, entryPoints, outdir: out, plugins: [resolve], external: ["module", "node:*"], loader: { ".woff": "file", ".woff2": "file" }, assetNames: "[name]", define: { PAGE: JSON.stringify({ id, examples, bytes }) } });
}

if (import.meta.main) {
  const ids = process.argv.length > 2 ? process.argv.slice(2) : toolIds;
  for (const id of ids) await buildTool(id);
  await buildHome();
}
