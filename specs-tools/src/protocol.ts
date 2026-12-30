/** Messages between the page and its workers. */
export interface Job {
  files: Record<string, string>;
  main: string;
  script: string;
  args: string[];
}

export interface Outcome {
  ok: boolean;
  woven: Record<string, string>;
}

export type ToScriptWorker = Job & { memory: SharedArrayBuffer; folder: string };

export type FromScriptWorker =
  | { type: "ready" }
  | { type: "stage"; name: Stage }
  | { type: "print"; text: string }
  | { type: "call"; request: string } // a Java call; the reply comes through the shared memory
  | { type: "more"; from: number } // the next part of a reply that did not fit
  | ({ type: "done" } & Outcome);

/** Steps of a run, in order */
export type Stage = "files" | "setup" | "parse" | "script" | "write";

export interface ToDumper {
  command: string[];
  files: string;
}

export type FromDumper = { type: "received"; bytes: number } | { type: "ready" } | { type: "failed"; message: string } | { type: "reply"; text: string };

/** Shared memory for the replies: three numbers, then data. The worker sleeps while the first number is 0. */
export const HEADER_BYTES = 16;
export const REPLY_BYTES = 8 << 20;
export const [WAKE, PART_LENGTH, TOTAL_LENGTH] = [0, 1, 2];
