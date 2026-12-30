import { Weaver } from "@specs-feup/lara/code/Weaver.js";
import { weaverConfig } from "weaver/code/WeaverConfiguration.js";
import type { FromScriptWorker, Stage, ToScriptWorker } from "../protocol.ts";
import java, { forgetLastRun } from "./java.ts";
import { format } from "./node/util.ts";
import * as fs from "./node/fs.ts";
import { connect } from "./rpc.ts";
import "./loader.ts";

const post = (message: FromScriptWorker) => postMessage(message);

// The API loads after the weaver starts, because Lara 3 calls Java while it loads. Some weavers give file paths here,
// which are different in the browser.
const config = { ...weaverConfig, importForSideEffects: weaverConfig.importForSideEffects?.map(f => f.replace(/^.*\/(?=(api|code)\/[^/]+$)/, "weaver/")) };

for (const level of ["log", "info", "warn", "error", "debug"] as const)
  console[level] = (...args: unknown[]) => post({ type: "print", text: format(...args.map(withMessage)) + "\n" });

/** Firefox and Safari leave the message out of an error's stack. Node and Chrome include it. */
function withMessage(value: unknown) {
  if (value instanceof Error && !(value.stack ?? "").includes(value.message))
    Object.defineProperty(value, "stack", { value: `${value.name}: ${value.message}\n${value.stack ?? ""}`, configurable: true });
  return value;
}

addEventListener("message", async ({ data: { memory, folder, files, main, script, args } }: MessageEvent<ToScriptWorker>) => {
  const woven: Record<string, string> = {}, stage = (name: Stage) => post({ type: "stage", name });
  let ok = false;
  try {
    connect(memory);
    forgetLastRun();
    for (const [name, text] of Object.entries(files)) {
      const path = `${folder}/${name}`;
      fs.mkdirSync(path.slice(0, path.lastIndexOf("/")));
      fs.writeFileSync(path, text);
    }
    process.chdir(folder);
    stage("files");
    const weaverArgs = { scriptFile: `${folder}/${script}`, configClassic: [`${folder}/${script}`, "-p", `${folder}/${main}`, "-o", `${folder}/out`, ...args] };
    await Weaver.setupWeaver(weaverArgs, config);
    java.import("web.Server").logToPage();
    stage("setup");
    Weaver.start();
    stage("parse");
    try {
      ok = await Weaver.executeScript(weaverArgs, config);
      stage("script");
    } finally {
      Weaver.shutdown();
      stage("write");
    }
    const output = `${folder}/out/woven_code`;
    if (fs.existsSync(output))
      for (const file of fs.readdirSync(output, { recursive: true }))
        if (fs.statSync(`${output}/${file}`).isFile()) woven[file] = fs.readFileSync(`${output}/${file}`, "utf8");
  } catch (e) {
    try {
      console.error((withMessage(e) as Error)?.stack ?? String(e));
    } catch { // the script may have broken the built-ins that formatting needs
      post({ type: "print", text: `The script failed: ${e}\n` });
    }
  }
  post({ type: "done", ok, woven });
});
post({ type: "ready" });
