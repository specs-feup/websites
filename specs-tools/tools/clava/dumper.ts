import type { FileSystem } from "dumper";
import { untar } from "../../src/untar.ts";

type Unpack = (file: string) => Promise<Uint8Array>;
let archive: Promise<Uint8Array> | undefined;
let includes: string[] = [];

/** Adds the standard headers. Their package lists its folders and the flag for each. */
export async function setUp(fs: FileSystem, unpack: Unpack) {
  archive ??= unpack("headers.tar.gz");
  for (const { name, data } of untar(await archive)) {
    const path = "/include/" + name;
    fs.mkdirTree(path.slice(0, path.lastIndexOf("/")));
    fs.writeFile(path, data);
  }
  const folders: [flag: string, folder: string][] = JSON.parse(fs.readFile("/include/entrypoints.json", { encoding: "utf8" }));
  includes = folders.flatMap(([flag, folder]) => [flag, "/include/" + folder]);
}

export function toArguments([, ...args]: string[]) {
  const compiler = args.indexOf("--") + 1;
  return compiler ? args.toSpliced(compiler, 0, "-nostdinc", ...includes) : args;
}
