// The weaver's dumper as WebAssembly. Like a process, every run gets a fresh instance; the next one is prepared in advance.
import create, { type Dumper } from "dumper";
import { setUp, toArguments } from "tool/dumper.ts";
import { download } from "./download.ts";
import type { FromDumper, ToDumper } from "./protocol.ts";

const post = (message: FromDumper) => postMessage(message);
// Shipped with gzip and unpacked here, so that any host works without compression settings
const unpack = async (file: string, type: string) =>
  new Response((await download(file, bytes => post({ type: "received", bytes }))).pipeThrough(new DecompressionStream("gzip")), { headers: { "Content-Type": type } });

const compiled = WebAssembly.compileStreaming(unpack("dumper.wasm.gz", "application/wasm"));

interface Instance {
  dumper: Dumper;
  stdout: number[];
  stderr: number[];
}

async function prepare(): Promise<Instance> {
  const module = await compiled, stdout: number[] = [], stderr: number[] = [];
  const dumper = await create({
    stdout: byte => stdout.push(byte),
    stderr: byte => stderr.push(byte),
    instantiateWasm(imports, done) {
      void WebAssembly.instantiate(module, imports).then(instance => done(instance, module));
      return {};
    },
  });
  await setUp(dumper.FS, async file => new Uint8Array(await (await unpack(file, "")).arrayBuffer()));
  return { dumper, stdout, stderr };
}

let next = prepare();
next.then(() => post({ type: "ready" }), (e: Error) => post({ type: "failed", message: e.message }));

addEventListener("message", async ({ data: { command, files } }: MessageEvent<ToDumper>) => {
  const args = toArguments(command);
  if (!args) return post({ type: "reply", text: "0\n0\n" }); // the weaver only checks that the program is there
  const { dumper, stdout, stderr } = await next;
  writeFiles(dumper.FS, files);
  let exitCode: number;
  try {
    exitCode = dumper.callMain(args);
  } catch (e) {
    exitCode = 134;
    stderr.push(...new TextEncoder().encode("The parser crashed: " + e));
  }
  const text = (bytes: number[]) => new TextDecoder().decode(new Uint8Array(bytes)), output = text(stdout);
  post({ type: "reply", text: `${exitCode}\n${output.length}\n${output}${text(stderr)}` }); // read by Dumper.java
  next = prepare();
});

/** Files as Dumper.java sends them: path, length and content of each, one after the other */
function writeFiles(fs: Dumper["FS"], files: string) {
  for (let at = 0; at < files.length;) {
    const pathEnd = files.indexOf("\n", at), lengthEnd = files.indexOf("\n", pathEnd + 1);
    const path = files.slice(at, pathEnd), end = lengthEnd + 1 + Number(files.slice(pathEnd + 1, lengthEnd));
    fs.mkdirTree(path.slice(0, path.lastIndexOf("/")));
    fs.writeFile(path, files.slice(lengthEnd + 1, end));
    at = end;
  }
}
