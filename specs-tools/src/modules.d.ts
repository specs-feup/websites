// Modules that build.ts fills in for each tool
declare module "tool" {
  const tool: import("./tool.ts").Tool;
  export default tool;
}
declare module "tool/about.html" {
  const html: string;
  export default html;
}
declare module "tool/dumper.ts" {
  import type { FileSystem } from "dumper";
  /** Prepares a new instance. unpack gives a file of the build, without its gzip. */
  export function setUp(fs: FileSystem, unpack: (file: string) => Promise<Uint8Array>): Promise<void>;
  /** The weaver's command as arguments for the dumper; undefined if there is nothing to run. */
  export function toArguments(command: string[]): string[] | undefined;
}
declare module "dumper" {
  export interface FileSystem {
    mkdirTree(path: string): void;
    writeFile(path: string, data: string | Uint8Array): void;
    readFile(path: string, options: { encoding: "utf8" }): string;
  }
  export interface Dumper {
    FS: FileSystem;
    callMain(args: string[]): number;
  }
  export default function create(options: {
    stdout(byte: number): void;
    stderr(byte: number): void;
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void): object;
  }): Promise<Dumper>;
}

// The part of the weaver's npm packages that the page uses. Written by hand, because every tool has its own version.
declare module "weaver/code/WeaverConfiguration.js" {
  export const weaverConfig: { importForSideEffects?: string[] };
}
declare module "@specs-feup/lara/code/Weaver.js" {
  type Args = { scriptFile: string; configClassic: string[] };
  type Config = { importForSideEffects?: string[] };
  export class Weaver {
    static setupWeaver(args: Args, config: Config): Promise<void>;
    static start(): void;
    static executeScript(args: Args, config: Config): Promise<boolean>;
    static shutdown(): void;
  }
}

declare module "*.css";
declare module "path-browserify";
declare module "assert/";
declare module "events/";
declare module "util/";
