// Opens built tools in a browser and runs their examples. usage: node test.ts [--browser=chrome|firefox|webkit] [tool ...]
// Set SITE to test a published copy.
import { chromium, firefox, webkit, type Page } from "playwright-core";
import { loadTool, toolIds } from "./build.ts";
import { serve } from "./serve.ts";
import type { Engine } from "./src/engine.ts";

declare const engine: Engine; // the page's, from main.ts

const name = process.argv.find(a => a.startsWith("--browser="))?.slice(10) ?? "chrome";
const browser = name === "chrome" ? await chromium.launch({ channel: "chrome" }) : await { firefox, webkit }[name]!.launch();

async function testTool(id: string, site: string) {
  const { name } = await loadTool(id), page = await browser.newPage(), problems: string[] = [], errors: string[] = [], downloads: string[] = [];
  const check = (ok: boolean, what: string) => { if (!ok) problems.push(what); };
  page.on("pageerror", error => problems.push("page error: " + error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", request => downloads.push(request.url()));
  const started = performance.now();
  await page.goto(`${site}${id}/`);
  await page.locator("body[data-ready], #loading [role=alert]").first().waitFor({ state: "attached", timeout: 90_000 });
  if (!(await page.locator("body[data-ready]").count())) problems.push("did not start\n" + errors.join("\n"));
  else {
    const ready = performance.now() - started;
    const extra = downloads.filter(url => /extra\d+\.jar$/.test(url));
    if (extra.length) console.log(`${name}: slow start, because it needs a jar that startJars in tools/${id}/tool.ts does not list`);

    const examples = (await page.locator("#examples option:enabled").allInnerTexts());
    for (const example of examples) {
      await page.selectOption("#examples", example);
      const { status, woven, output } = await run(page);
      check(status.startsWith("Done"), `${example}: ${status}\n${output}`);
      check(woven.trim().length > 10, `${example}: no woven code`);
    }
    // A failing script says why, one that never ends can be stopped, and the page still works after both
    const { source } = await page.evaluate(id => JSON.parse(localStorage.getItem("specs-tools:" + id)!), id);
    const main = (await loadTool(id)).file(source, await optionsOf(page));
    const args = (await loadTool(id)).args?.(await optionsOf(page)) ?? [];
    const direct = (script: string, stopAfter?: number) => page.evaluate(async ({ files, main, args, stopAfter }) => {
      let output = "";
      if (stopAfter) setTimeout(() => engine.stop(), stopAfter);
      return { ...await engine.run({ files, main, args, script: "s.mjs" }, text => { output += text; }), output };
    }, { files: { [main]: source as string, "s.mjs": script }, main, args, stopAfter });
    const failed = await direct(`throw new Error("on purpose");`);
    check(!failed.ok && failed.output.includes("on purpose"), "a failing script does not say why");
    check((await direct("for (;;) {}", 500)).stopped === "Stopped", "Stop does not work");
    const again = await direct(`console.log("fine");`);
    check(again.ok && again.output.includes("fine"), "the page does not work after Stop:\n" + again.output);
    console.log(`${name}: ready in ${(ready / 1000).toFixed(1)} s, ${examples.length} examples`);
  }
  await page.close();
  for (const problem of problems) console.error(`${name}: ${problem}`);
  return problems.length === 0;
}

const optionsOf = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLLabelElement>("#options label")].map(label => {
  const input = label.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!;
  return [label.firstChild === input ? label.lastChild!.textContent! : label.firstChild!.textContent!, input instanceof HTMLSelectElement ? input.value : input.checked];
})));

async function run(page: Page) {
  await page.click("#run");
  await page.waitForFunction(() => /^(Done|Failed|Stopped)/.test(document.getElementById("status")!.textContent!), null, { timeout: 70_000 });
  return { status: await page.innerText("#status"), woven: (await page.locator("#woven-editor .cm-content").textContent()) ?? "", output: (await page.locator("#console-text").textContent()) ?? "" };
}

const asked = process.argv.slice(2).filter(a => !a.startsWith("--")), site = process.env.SITE ?? await serve();
const passed = await Promise.all((asked.length ? asked : toolIds).map(id => testTool(id, site)));
await browser.close();
process.exit(passed.every(Boolean) ? 0 : 1);
