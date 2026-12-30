// Node globals that Lara and its libraries expect
let folder = "/files/work";
const print = (text: string) => postMessage({ type: "print", text });
const now = () => performance.now();

Object.assign(globalThis, {
  global: globalThis,
  process: {
    argv: ["node", "/browser"], env: {}, platform: "linux", arch: "x64", version: "v26.0.0", versions: { node: "26.0.0" }, execPath: "node", pid: 1,
    cwd: () => folder,
    chdir(to: string) { folder = to; },
    exit(code = 0) { throw new Error(`process.exit(${code})`); },
    on() {}, once() {}, emitWarning() {},
    nextTick: (task: (...args: unknown[]) => void, ...args: unknown[]) => queueMicrotask(() => task(...args)),
    stdout: { write: print, isTTY: false },
    stderr: { write: print, isTTY: false },
    hrtime: Object.assign(() => [Math.floor(now() / 1000), Math.floor((now() % 1000) * 1e6)], { bigint: () => BigInt(Math.round(now() * 1e6)) }),
  },
});
