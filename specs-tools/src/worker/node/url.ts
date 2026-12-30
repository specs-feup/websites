export const pathToFileURL = (path: string) => new URL("file://" + path.split("/").map(encodeURIComponent).join("/"));
export function fileURLToPath(url: string | URL) {
  const { protocol, pathname } = new URL(url);
  return decodeURIComponent(protocol === "file:" ? pathname : "/files/page" + pathname); // the tool's own modules come from the page
}
const { URL } = globalThis;
export { URL };
export default { pathToFileURL, fileURLToPath, URL };
