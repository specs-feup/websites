# SPeCS tools

Web pages to try Clava, Kadabra, Metafor and Alpakka. Everything runs in the visitor's browser: the result is static files, with no server behind them.

## Update a tool

```sh
npm run update-tool kadabra        # or a version: npm run update-tool kadabra 1.6.0
```

This installs the release from npm, builds the page and tests it in Chrome. If it says that it works, commit `tools/kadabra` and publish.

Each tool has its own folder in `tools/` with its own version, lockfile and settings, and is built into its own folder in `dist/` with everything it needs. Updating one does not change the others.

## Commands

You need Node.js 24 or newer, a JDK 21 or newer, and Chrome for the tests. Run `npm install` once.

| Command | What it does |
|---|---|
| `npm run build [tool ...]` | Builds `dist/<tool>`, or all of them |
| `npm run dev` | Serves `dist/` on http://localhost:8080 |
| `npm test [tool ...]` | Runs the examples in a browser. `-- --browser=firefox` or `webkit` for others, `SITE=<address>` for a published copy |
| `npm run check` | Checks the types |
| `npm run deploy` | Publishes `dist/` to Cloudflare |

## Unreleased packages

Clava 4, a Metafor that reads the current flang-dumper output, and the WebAssembly flang-dumper are not released yet. Until they are, these two tools use files in `unreleased/`, which is not in the repository. Kadabra and Alpakka do not need it.

- Clava: once it is on npm, remove the `overrides` and the `@specs-feup/lara` line from `tools/clava/package.json`, and run `npm run update-tool clava`.
- Metafor: put the address of the flang-dumper release in `tools/metafor/tool.ts`, and run `npm run update-tool metafor`.

A tool that starts a dumper needs a `SpecsSystem` with `setProcessStarter`.

## Add an example

Add a folder to `tools/<tool>/examples`, with a `source` file and a `script.js`. The folder's name is the example's name.

## How it works

| Part | Where |
|---|---|
| The page | `src/page` |
| Java, through [CheerpJ](https://cheerpj.com). `Server.java` answers the script's calls | `src/engine.ts`, `java/web` |
| The script, in a new worker for each run. Its Java calls wait on shared memory | `src/worker` |
| The dumper as WebAssembly, a new instance for each run | `src/dumper-worker.ts`, `tools/*/dumper.ts` |
| What a tool needs from Java before it starts | `tools/*/java/web/Tool.java` |

Shared memory needs two headers, `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. `dist/_headers` sets them on Cloudflare. On other hosts `sw.js` adds them, and the first visit reloads once.

CheerpJ is loaded from its own address, as its free licence asks, and the page must keep the "Built with CheerpJ" link.

## Known limits

- **CheerpJ versions.** Each tool sets its own, because both have bugs. 5.1 breaks Alpakka's parser after about 1,000 lines. On 5.0, Clava hangs in Firefox when a script uses rarely needed libraries after other runs. These only show after many runs, so test well before changing a version.
- Scripts cannot start other programs, and can only import the tool's API, Lara's, and some of Node's modules.
- Alpakka only takes Smali code, not APK files.
