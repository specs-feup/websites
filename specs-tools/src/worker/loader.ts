// Loads the user's scripts as modules, finding what they import the way Node would
import { init, parse } from "es-module-lexer";
import * as fs from "./node/fs.ts";
import { fileURLToPath, pathToFileURL } from "./node/url.ts";

declare const WEAVER: string; // npm name of the tool, filled in by build.ts
declare const NODE_MODULES: string[]; // what src/worker/node has
const build = new URL("./", location.href).href;

/** build.ts makes every import() that has no fixed address call this. */
Object.assign(globalThis, {
  async __import(specifier: unknown) {
    await init;
    return import(resolve(String(specifier), pathToFileURL(process.cwd() + "/").href));
  },
});

function resolve(specifier: string, from: string): string {
  const [, name, module] = specifier.match(/^(?:@specs-feup\/)?(\w+)\/(.+?)(?:\.[jt]s)?$/) ?? [];
  if (name === "lara" || name === "weaver" || name === WEAVER) return `${build}${name === "lara" ? "lara" : "weaver"}/${module}.js`;
  const node = specifier.replace(/^node:/, "");
  if (NODE_MODULES.includes(node)) return `${build}node/${node}.js`;
  if (/^(blob|https?):/.test(specifier)) return specifier;
  if (/^(file:|[./])/.test(specifier)) return load(new URL(specifier, from));
  throw new Error(`Cannot find package '${specifier}'. This page has the tool's own API, Lara's, and some of Node's modules.`);
}

/** Copies a file to an address the browser can import, after doing the same with what the file imports. */
function load(url: URL): string {
  const path = fileURLToPath(url);
  if (!fs.existsSync(path)) throw Object.assign(new Error(`Cannot find module '${path}'`), { code: "ERR_MODULE_NOT_FOUND" });
  const source = fs.readFileSync(path, "utf8"), address = pathToFileURL(path).href;
  let imports: ReturnType<typeof parse>[0] = [], result = "", at = 0;
  try {
    [imports] = parse(source, path);
  } catch { /* the browser reports the syntax error */ }
  for (const i of imports) {
    if (i.type === "import-meta") {
      result += source.slice(at, i.start) + `({url:${JSON.stringify(address)},filename:${JSON.stringify(path)},dirname:${JSON.stringify(path.slice(0, path.lastIndexOf("/")))}})`;
      at = i.end;
    } else if (i.type === "dynamic") {
      result += source.slice(at, i.importStart) + "globalThis.__import(";
      at = i.dynamicStart + 1;
    } else if (i.specifier !== undefined) {
      result += source.slice(at, i.start) + resolve(i.specifier, address);
      at = i.end;
    }
  }
  return URL.createObjectURL(new Blob([result, source.slice(at), `\n//# sourceURL=${path}`], { type: "text/javascript" }));
}
