import tool from "tool";
import { startEngine, type Engine } from "../engine.ts";
import type { Job } from "../protocol.ts";
import type { Options } from "../tool.ts";
import { Editor } from "./editor.ts";
import { Loading } from "./loading.ts";
import "./style.css";

interface Example { name: string; source: string; script: string }
/** Filled in by build.ts: the examples, and how many bytes the page downloads before it can run */
declare const PAGE: { id: string; examples: Example[]; bytes: number };

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const runButton = get<HTMLButtonElement>("run"), consoleText = get("console-text"), wovenFiles = get<HTMLSelectElement>("woven-files");

// ---- Editors, options and examples. What the user writes stays in the browser between visits. ----

const source = new Editor(get("source-editor"), tool.highlight, { label: tool.language + " source", onChange: save, onRun: run });
const script = new Editor(get("script-editor"), "javascript", { label: "Script", onChange: save, onRun: run });
const woven = new Editor(get("woven-editor"), tool.highlight, { label: "Woven code" });
const inputs = Object.entries(tool.options ?? {}).map(([name, choices]) => {
  const label = document.createElement("label"), input = document.createElement(choices ? "select" : "input");
  if (choices) input.append(...choices.map(choice => new Option(choice)));
  else input.setAttribute("type", "checkbox");
  label.append(...(choices ? [name, input] : [input, name]));
  get("options").append(label);
  input.addEventListener("change", save);
  return { name, input };
});
const options = (): Options => Object.fromEntries(inputs.map(({ name, input }) => [name, input instanceof HTMLSelectElement ? input.value : input.checked]));

const STORAGE = "specs-tools:" + PAGE.id;
function save() {
  localStorage.setItem(STORAGE, JSON.stringify({ source: source.text, script: script.text, options: options() }));
}
function restore() {
  const saved = JSON.parse(localStorage.getItem(STORAGE) ?? "null") as { source: string; script: string; options: Options } | null;
  if (!saved?.source && !saved?.script) return show(PAGE.examples[0]);
  for (const { name, input } of inputs) {
    const value = saved.options[name];
    if (input instanceof HTMLSelectElement) { if ([...input.options].some(o => o.value === value)) input.value = String(value); } else input.checked = value === true;
  }
  show(saved);
}
function show(example: Omit<Example, "name">) {
  // Both are read first, because the first change already saves
  const { source: sourceText, script: scriptText } = example;
  source.text = sourceText;
  script.text = scriptText;
}

const examples = get<HTMLSelectElement>("examples");
examples.append(...PAGE.examples.map(e => new Option(e.name)));
examples.addEventListener("change", () => {
  show(PAGE.examples.find(e => e.name === examples.value)!);
  examples.selectedIndex = 0;
});
for (const [id, editor] of [["source-file", source], ["script-file", script]] as const)
  get<HTMLInputElement>(id).addEventListener("change", async event => {
    const input = event.target as HTMLInputElement;
    if (input.files?.[0]) editor.text = await input.files[0].text();
    input.value = "";
  });

// ---- Running ----

let engine: Engine | undefined, running = false, results: Record<string, string> = {};
runButton.addEventListener("click", () => (running ? engine?.stop() : run()));

async function run() {
  if (!engine || running) return;
  running = true;
  runButton.textContent = "Stop";
  setStatus("Running");
  consoleText.textContent = "";
  showWoven({});
  const main = tool.file(source.text, options());
  const result = await engine.run(job(main, source.text, script.text, options()), text => consoleText.append(text));
  showWoven(result.woven, main);
  setStatus(result.stopped ?? `${result.ok ? "Done" : "Failed"} in ${(result.ms / 1000).toFixed(1)} s`);
  showPane(result.ok && Object.keys(result.woven).length ? "woven" : "console");
  runButton.textContent = "Run";
  running = false;
}

const job = (main: string, source: string, script: string, options: Options): Job =>
  ({ files: { [main]: source, "script.js": script }, main, script: "script.js", args: tool.args?.(options) ?? [] });

function showWoven(files: Record<string, string>, first?: string) {
  results = files;
  const names = Object.keys(files).sort((a, b) => Number(b === first) - Number(a === first) || a.localeCompare(b));
  wovenFiles.replaceChildren(...names.map(name => new Option(name)));
  wovenFiles.hidden = names.length < 2;
  get("download").hidden = !names.length;
  woven.text = files[names[0]] ?? "";
}
wovenFiles.addEventListener("change", () => { woven.text = results[wovenFiles.value]; });
get("download").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([results[wovenFiles.value]]));
  link.download = wovenFiles.value.split("/").at(-1)!;
  link.click();
  URL.revokeObjectURL(link.href);
});

function setStatus(text: string) { get("status").textContent = text; }

// ---- Layout: drag the lines between the panes; on a phone, one pane at a time ----

const app = get("app"), panes = document.querySelectorAll<HTMLInputElement>("#pane-tabs input");
function showPane(name: string) {
  app.dataset.pane = name;
  for (const input of panes) input.checked = input.value === name;
}
for (const input of panes) input.addEventListener("change", () => showPane(input.value));

for (const divider of document.querySelectorAll<HTMLElement>("[role=separator]")) {
  const sideways = divider.getAttribute("aria-orientation") === "vertical", property = sideways ? "--left" : "--top";
  const move = (percent: number) => {
    const value = Math.round(Math.min(85, Math.max(15, percent)));
    app.style.setProperty(property, value + "%");
    divider.setAttribute("aria-valuenow", String(value));
  };
  divider.addEventListener("pointerdown", event => { divider.setPointerCapture(event.pointerId); event.preventDefault(); });
  divider.addEventListener("pointermove", event => {
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const area = get("panes").getBoundingClientRect();
    move(100 * (sideways ? (event.clientX - area.left) / area.width : (event.clientY - area.top) / area.height));
  });
  divider.addEventListener("keydown", event => {
    const step = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2 }[event.key];
    if (!step) return;
    move(Number(divider.getAttribute("aria-valuenow")) + step);
    event.preventDefault();
  });
}

const about = get<HTMLDialogElement>("about");
get("open-about").addEventListener("click", () => about.showModal());
about.addEventListener("click", event => { if (event.target === about) about.close(); });

// ---- Start ----

const loading = new Loading(get("loading"), app, PAGE.bytes);
try {
  await isolate();
  restore();
  const started = await startEngine(bytes => loading.received(bytes));
  // Weave something small while the user reads: Java gets faster with use, and this shows whether everything works
  const main = tool.file(tool.warmUp, options()), output: string[] = [];
  const result = await started.run(job(main, tool.warmUp, `import Query from "@specs-feup/lara/api/weaver/Query.js"; Query.root().code; console.log("warm");`, options()), text => output.push(text), stage => loading.stage(stage));
  if (!result.ok) {
    console.error(output.join(""));
    throw Error("The first run failed. Reload to try again.");
  }
  engine = started;
  Object.assign(globalThis, { engine }); // for the tests
  runButton.disabled = false;
  setStatus("Ready");
  document.body.dataset.ready = "";
  loading.done();
} catch (error) {
  console.error(error);
  loading.failed(tool.name + " could not start", (error as Error).message);
}

/** The workers share memory, which browsers only allow with two headers. Where the host does not send them, sw.js adds them. */
async function isolate() {
  if (crossOriginIsolated) return sessionStorage.removeItem("reloaded");
  if (navigator.serviceWorker && !sessionStorage.getItem("reloaded")) {
    await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
    sessionStorage.setItem("reloaded", "yes");
    location.reload();
    await new Promise(() => {});
  }
  throw Error("This browser cannot run the tool. Try a current version of Chrome, Firefox or Safari.");
}
