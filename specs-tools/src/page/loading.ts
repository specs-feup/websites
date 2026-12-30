import type { Stage } from "../protocol.ts";

/** How far the start-up run is after each stage. Measured. */
const AFTER: Partial<Record<Stage, number>> = { files: 0.25, setup: 0.6, parse: 0.96, write: 1 };

/**
 * The loading dialog. Half of the bar is the download, in real bytes. The other half is Java starting, which only has
 * stages: the bar moves towards the next one, and never past it.
 */
export class Loading {
  #bar: HTMLElement;
  #number: HTMLElement;
  #received = 0;
  #reached = 0;
  #since = performance.now();
  #timer = setInterval(() => this.#draw(), 200);

  #dialog: HTMLElement;
  #page: HTMLElement;
  #bytes: number;

  constructor(dialog: HTMLElement, page: HTMLElement, bytes: number) {
    this.#dialog = dialog;
    this.#page = page;
    this.#bytes = bytes;
    this.#bar = dialog.querySelector("[role=progressbar]")!;
    this.#number = dialog.querySelector("output")!;
  }

  received(bytes: number) {
    this.#received += bytes;
    this.#since = performance.now();
  }

  stage(stage: Stage) {
    this.#reached = AFTER[stage] ?? this.#reached;
    this.#since = performance.now();
  }

  #shown = 0;
  #draw() {
    const downloaded = Math.min(1, this.#received / this.#bytes), next = Object.values(AFTER).find(at => at > this.#reached) ?? 1;
    const guess = downloaded < 1 ? 0 : (next - this.#reached) * 0.9 * (1 - Math.exp((this.#since - performance.now()) / 2500));
    this.#shown = Math.max(this.#shown, Math.floor(50 * downloaded + 50 * (this.#reached + guess)));
    this.#bar.style.setProperty("--part", String(this.#shown / 100));
    this.#bar.setAttribute("aria-valuenow", String(this.#shown));
    this.#number.textContent = this.#shown + "%";
  }

  done() {
    clearInterval(this.#timer);
    this.#page.inert = false;
    this.#dialog.classList.add("done");
    setTimeout(() => this.#dialog.remove(), 300);
  }

  failed(title: string, message: string) {
    clearInterval(this.#timer);
    this.#dialog.querySelector("h1")!.textContent = title;
    this.#number.textContent = "";
    const reason = document.createElement("p");
    reason.role = "alert";
    reason.textContent = message;
    this.#bar.replaceWith(reason);
  }
}
