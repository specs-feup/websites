// Node's fs, over the file system that the weaver's Java code uses
import { file } from "../java.ts";
import { fileURLToPath } from "./url.ts";

type Path = string | URL;
const full = (path: Path) => {
  const plain = path instanceof URL || path.startsWith("file:") ? fileURLToPath(path) : path;
  return plain.startsWith("/") ? plain : `${process.cwd()}/${plain}`;
};
const notFound = (operation: string, path: Path) => Object.assign(new Error(`ENOENT: no such file or directory, ${operation} '${path}'`), { code: "ENOENT", path });

export function existsSync(path: Path): boolean {
  try { return file("exists", full(path)); } catch { return false; }
}

export function statSync(path: Path, options?: { throwIfNoEntry?: boolean }) {
  const found: string = file("stat", full(path)); // "d", or "f" and the size
  if (!found && options?.throwIfNoEntry === false) return undefined as never;
  if (!found) throw notFound("stat", path);
  return { isDirectory: () => found[0] === "d", isFile: () => found[0] === "f", isSymbolicLink: () => false, size: Number(found.slice(1)) };
}
export const lstatSync = statSync;

export function readFileSync(path: Path, encoding: string | { encoding: string }): string;
export function readFileSync(path: Path): Uint8Array;
export function readFileSync(path: Path, encoding?: string | { encoding: string }): string | Uint8Array {
  if (!existsSync(path)) throw notFound("open", path);
  const text: string = file("read", full(path));
  return encoding ? text : new TextEncoder().encode(text);
}

export function writeFileSync(path: Path, data: string | Uint8Array) {
  file("write", full(path), typeof data === "string" ? data : new TextDecoder().decode(data));
}
export function appendFileSync(path: Path, data: string) {
  writeFileSync(path, (existsSync(path) ? readFileSync(path, "utf8") : "") + data);
}
export function mkdirSync(path: Path) { file("mkdir", full(path)); }
export function rmSync(path: Path) { file("delete", full(path)); }
export const unlinkSync = rmSync;

export function readdirSync(path: Path, options?: { recursive?: boolean }): string[] {
  if (!existsSync(path)) {
    if (String(path).includes("java-binaries")) return []; // the page loads the jars
    throw notFound("scandir", path);
  }
  const names: string[] = file("list", full(path));
  if (!options?.recursive) return names;
  return names.flatMap(name => {
    const child = `${full(path)}/${name}`;
    return statSync(child).isDirectory() ? [name, ...readdirSync(child, options).map(c => `${name}/${c}`)] : [name];
  });
}

export default { existsSync, statSync, lstatSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, rmSync, unlinkSync, readdirSync };
