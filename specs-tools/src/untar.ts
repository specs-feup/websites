/** Lists the files of a tar archive. Used by the build, and in the browser. */
export function* untar(tar: Uint8Array): Generator<{ name: string; data: Uint8Array }> {
  const text = (from: number, length: number) => new TextDecoder().decode(tar.subarray(from, from + length)).replace(/\0.*$/s, "");
  let longName: string | undefined;
  for (let at = 0; tar[at];) { // blocks of 512 bytes: a header, then the content
    const size = parseInt(text(at + 124, 12), 8), type = text(at + 156, 1), data = tar.subarray(at + 512, at + 512 + size);
    if (type === "x") longName = text(at + 512, size).match(/\d+ path=(.*)\n/)?.[1]; // for the entry that follows
    else {
      if (type === "0") yield { name: longName ?? [text(at + 345, 155), text(at, 100)].filter(Boolean).join("/"), data };
      longName = undefined;
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
}
