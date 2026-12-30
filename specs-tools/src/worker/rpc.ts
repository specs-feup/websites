// Blocking calls to Java. The page forwards each request and wakes this worker with the reply.
import { HEADER_BYTES, PART_LENGTH, TOTAL_LENGTH, WAKE, type FromScriptWorker } from "../protocol.ts";

let header: Int32Array, data: Uint8Array;
const decoder = new TextDecoder();

export function connect(memory: SharedArrayBuffer) {
  header = new Int32Array(memory, 0, HEADER_BYTES / 4);
  data = new Uint8Array(memory, HEADER_BYTES);
}

export function request(text: string): string {
  let part = ask({ type: "call", request: text });
  const total = header[TOTAL_LENGTH];
  if (part.length === total) return decoder.decode(part);
  const reply = new Uint8Array(total);
  for (let at = 0; ;) {
    reply.set(part, at);
    at += part.length;
    if (at === total) return decoder.decode(reply);
    part = ask({ type: "more", from: at });
  }
}

function ask(message: FromScriptWorker) {
  Atomics.store(header, WAKE, 0);
  postMessage(message);
  Atomics.wait(header, WAKE, 0);
  return data.slice(0, header[PART_LENGTH]);
}
