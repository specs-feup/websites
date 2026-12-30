// Adds the headers that shared memory needs, for hosts that do not send them. See isolate() in main.ts.
addEventListener("install", () => skipWaiting());
addEventListener("activate", event => event.waitUntil(clients.claim()));
addEventListener("fetch", event => {
  if (new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    if (!response.status || response.redirected) return response;
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    return new Response([204, 304].includes(response.status) ? null : response.body, { status: response.status, statusText: response.statusText, headers });
  }));
});
