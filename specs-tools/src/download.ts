export const OFFLINE = "Some files could not be downloaded. Check your connection and reload.";

/** Downloads a file from this build's folder. Calls received with the size of each piece. */
export async function download(file: string, received: (bytes: number) => void): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const response = await fetch(new URL(file, import.meta.url)).catch(() => undefined);
  if (!response?.ok || !response.body) throw Error(OFFLINE);
  return response.body.pipeThrough(new TransformStream({
    transform(piece, out) {
      received(piece.length);
      out.enqueue(piece);
    },
  }));
}
