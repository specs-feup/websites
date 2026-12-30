// Updates one tool to a release on npm, builds it and tests it. usage: node update.ts <tool> [version]
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { toolIds } from "./build.ts";

const [id, version = "latest"] = process.argv.slice(2);
if (!toolIds.includes(id)) throw Error(`usage: npm run update-tool <${toolIds.join("|")}> [version]`);
const run = (command: string, args: string[], cwd = import.meta.dirname) => execFileSync(command, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });

try {
  run("npm", ["install", "--save-exact", "--no-audit", "--no-fund", `@specs-feup/${id}@${version}`], join(import.meta.dirname, "tools", id));
  run(process.execPath, ["build.ts", id]);
  run(process.execPath, ["test.ts", id]);
  console.log(`Works. Commit tools/${id}, then: npm run deploy`);
} catch {
  console.error(`\nThis version does not work yet; the reason is above. To go back: git checkout tools/${id} && npm run build ${id}`);
  process.exitCode = 1;
}
