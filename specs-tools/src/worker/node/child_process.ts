const unavailable = () => new Error("Starting other programs is not available on this page");
const refuse = (): never => { throw unavailable(); };
export { refuse as spawn, refuse as exec, refuse as execSync, refuse as execFileSync, refuse as fork };
/** As in Node when a program is not installed */
export const spawnSync = () => ({ pid: 0, status: null, signal: null, output: null, stdout: null, stderr: null, error: unavailable() });
export class ChildProcess {}
export default { spawn: refuse, exec: refuse, execSync: refuse, execFileSync: refuse, fork: refuse, spawnSync, ChildProcess };
