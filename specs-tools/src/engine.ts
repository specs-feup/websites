// Runs the weaver: Java through CheerpJ, the dumper in one worker, and each script in a new worker
import tool from "tool";
import { download, OFFLINE } from "./download.ts";
import { HEADER_BYTES, PART_LENGTH, REPLY_BYTES, TOTAL_LENGTH, WAKE, type FromDumper, type FromScriptWorker, type Job, type Outcome, type Stage, type ToDumper, type ToScriptWorker } from "./protocol.ts";

declare function cheerpjInit(options: object): Promise<void>;
declare function cheerpjRunMain(mainClass: string, classPath: string): Promise<number>;
declare function cheerpOSAddStringFile(path: string, data: Uint8Array): void;

const TIME_LIMIT = 60_000;

export interface Result extends Outcome {
  ms: number;
  stopped?: "Stopped" | "Stopped after a minute";
}

interface Run {
  worker: Worker;
  header: Int32Array;
  data: Uint8Array;
  reply: Uint8Array;
  print(text: string): void;
}

export interface Engine {
  run(job: Job, print: (text: string) => void, onStage?: (stage: Stage) => void): Promise<Result>;
  stop(): void;
}

export async function startEngine(received: (bytes: number) => void): Promise<Engine> {
  let run: Run | undefined; // the active one

  // Requests from the script workers wait here until Java asks for the next one
  type Request = { from: Run; text: string };
  let queue: Request[] = [], serving: Run | undefined, javaIsWaiting: ((request: Request) => void) | undefined;
  function callJava(request: Request) {
    if (!javaIsWaiting) return queue.push(request);
    javaIsWaiting(request);
    javaIsWaiting = undefined;
  }
  function sendReply({ header, data, reply }: Run, from: number) {
    const part = reply.subarray(from, from + data.length);
    data.set(part);
    header[PART_LENGTH] = part.length;
    header[TOTAL_LENGTH] = reply.length;
    Atomics.store(header, WAKE, 1);
    Atomics.notify(header, WAKE);
  }

  const dumper = tool.dumper && startDumper(received);
  const load = async (file: string, count = received) => {
    cheerpOSAddStringFile("/str/" + file, new Uint8Array(await new Response(await download(file, count)).arrayBuffer()));
  };

  // The methods that Host.java and Libraries.java leave to the page
  const natives = {
    async Java_web_Host_exchange(_: unknown, reply: string) {
      if (serving && serving === run) {
        run.reply = new TextEncoder().encode(reply);
        sendReply(run, 0);
      }
      const next = queue.shift() ?? await new Promise<Request>(resolve => { javaIsWaiting = resolve; });
      serving = next.from;
      return next.text;
    },
    async Java_web_Host_print(_: unknown, text: string) { run?.print(text); },
    async Java_web_Host_dump(_: unknown, command: string, files: string) { return dumper!.dump({ command: command.split("\n"), files }); },
    async Java_web_Libraries_fetch(_: unknown, jar: number) {
      try {
        await load(`extra${jar}.jar`, () => {});
        return true;
      } catch {
        run?.print("A library could not be downloaded. Check your connection and run again.\n");
        return false;
      }
    },
  };

  let spare = prepareWorker();
  if (!("cheerpjInit" in globalThis)) throw Error(OFFLINE);
  await cheerpjInit({ version: 17, status: "none", natives, javaProperties: ["user.home=/files", "java.awt.headless=true", "user.dir=/files/work"] });
  await Promise.all(["core.jar", "boot.jar", "packages.txt"].map(file => load(file)));
  void cheerpjRunMain("web.Boot", "/str/boot.jar");
  await Promise.all([dumper?.ready, spare.ready]);

  let stop: ((why: Result["stopped"]) => void) | undefined, runs = 0;
  return {
    stop: () => stop?.("Stopped"),
    async run(job, print, onStage) {
      if (run) throw Error("Already running");
      const { worker, ready } = spare;
      // Every run has its own memory: a stopped worker can still touch it for a moment, and would take the next run's reply
      const memory = new SharedArrayBuffer(HEADER_BYTES + REPLY_BYTES);
      const current: Run = run = { worker, header: new Int32Array(memory, 0, HEADER_BYTES / 4), data: new Uint8Array(memory, HEADER_BYTES), reply: new Uint8Array(), print };
      let started = performance.now(), timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await new Promise<Outcome & Pick<Result, "stopped">>((resolve, reject) => {
          stop = stopped => resolve({ ok: false, woven: {}, stopped }); // also works while the worker is still loading
          ready.then(() => {
            if (run !== current) return;
            started = performance.now();
            timer = setTimeout(() => stop?.("Stopped after a minute"), TIME_LIMIT);
            worker.onerror = e => {
              print(e.message + "\n");
              resolve({ ok: false, woven: {} });
            };
            worker.onmessage = ({ data }: MessageEvent<FromScriptWorker>) => {
              switch (data.type) {
                case "call": callJava({ from: current, text: data.request }); break;
                case "more": sendReply(current, data.from); break;
                case "print": print(data.text); break;
                case "stage": onStage?.(data.name); break;
                case "done": resolve(data); break;
              }
            };
            worker.postMessage({ ...job, memory, folder: `/files/work/${++runs}` } satisfies ToScriptWorker);
          }, reject);
        });
        return { ...result, ms: performance.now() - started };
      } finally {
        clearTimeout(timer);
        worker.onmessage = worker.onerror = null;
        worker.terminate();
        queue = queue.filter(request => request.from !== current);
        run = stop = undefined;
        spare = prepareWorker();
      }
    },
  };
}

function prepareWorker() {
  const worker = new Worker(new URL("./script-worker.js", import.meta.url), { type: "module" });
  const ready = new Promise<void>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<FromScriptWorker>) => { if (data.type === "ready") resolve(); };
    worker.onerror = () => reject(Error(OFFLINE));
  });
  ready.catch(() => {}); // reported by whoever uses the worker
  return { worker, ready };
}

function startDumper(received: (bytes: number) => void) {
  const worker = new Worker(new URL("./dumper-worker.js", import.meta.url), { type: "module" });
  let reply: (text: string) => void;
  const ready = new Promise<void>((resolve, reject) => {
    worker.onerror = () => reject(Error(OFFLINE));
    worker.onmessage = ({ data }: MessageEvent<FromDumper>) => {
      switch (data.type) {
        case "received": received(data.bytes); break;
        case "ready": resolve(); break;
        case "failed": reject(Error(data.message)); break;
        case "reply": reply(data.text); break;
      }
    };
  });
  ready.catch(() => {});
  return { ready, dump: (request: ToDumper) => new Promise<string>(resolve => { reply = resolve; worker.postMessage(request); }) };
}
