// Serves dist/ with the headers that the page needs. usage: node serve.ts [port]
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";

const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };

/** Returns the address. isolated: false leaves the headers out, like a plain web server. */
export async function serve({ port = 0, isolated = true } = {}) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, "http://localhost");
    const file = join(import.meta.dirname, "dist", normalize(decodeURIComponent(pathname)), pathname.endsWith("/") ? "index.html" : "");
    const size = statSync(file, { throwIfNoEntry: false });
    if (!size?.isFile()) return response.writeHead(404).end();
    if (isolated) response.setHeaders(new Map([["Cross-Origin-Opener-Policy", "same-origin"], ["Cross-Origin-Embedder-Policy", "require-corp"]]));
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Content-Length": size.size });
    createReadStream(file).pipe(response);
  });
  await new Promise<void>(ready => server.listen(port, ready));
  return `http://localhost:${(server.address() as AddressInfo).port}/`;
}

if (import.meta.main) console.log(await serve({ port: Number(process.argv[2] ?? 8080) }));
