// fast-glob's sync(), as Lara's Io uses it
import picomatch from "picomatch";
import { existsSync, readdirSync, statSync } from "./fs.ts";

interface Options { cwd?: string; dot?: boolean; deep?: number; absolute?: boolean; onlyFiles?: boolean; onlyDirectories?: boolean }

export function sync(patterns: string | string[], options: Options = {}): string[] {
  const cwd = options.cwd ?? process.cwd();
  return [patterns].flat().flatMap(pattern => {
    const absolute = pattern.startsWith("/"), full = absolute ? pattern : `${cwd}/${pattern}`;
    const { base, glob } = picomatch.scan(full);
    if (!glob) return existsSync(full) ? [full] : [];
    if (!existsSync(base)) return [];
    const matches = picomatch(glob, { dot: options.dot }), nested = glob.includes("/");
    return readdirSync(base, { recursive: nested || glob.includes("**") })
      .filter(file => matches(file) && (file.split("/").length <= (options.deep ?? Infinity) || (nested && options.deep !== 1)))
      .map(file => `${base}/${file}`)
      .filter(file => {
        const folder = statSync(file).isDirectory();
        return options.onlyDirectories ? folder : options.onlyFiles === false || !folder;
      })
      .map(file => (absolute || options.absolute ? file : file.slice(cwd.length + 1)));
  });
}
export default { sync };
