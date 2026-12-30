import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { fortran } from "@codemirror/legacy-modes/mode/fortran";
import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";
import { EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import type { Tool } from "../tool.ts";

const smali = simpleMode({
  start: [
    { regex: /#.*/, token: "comment" },
    { regex: /"(?:[^\\"]|\\.)*"?/, token: "string" },
    { regex: /\.(end )?[a-z-]+/, token: "keyword" },
    { regex: /:[\w$]+/, token: "labelName" },
    { regex: /\[*L[\w$/-]+;/, token: "typeName" },
    { regex: /\b[vp]\d+\b/, token: "variableName" },
    { regex: /-?\b(0x[\da-f]+|\d+)\b/i, token: "number" },
    { regex: /\b(public|private|protected|static|final|abstract|constructor|synthetic|native|interface|enum)\b/, token: "modifier" },
    { regex: /[a-z][\w-]*(\/[\w-]+)*/, token: "atom" },
  ],
});

const languages: Record<Tool["highlight"] | "javascript", () => Extension> = {
  cpp, java, javascript,
  fortran: () => StreamLanguage.define(fortran),
  smali: () => StreamLanguage.define(smali),
};

export class Editor {
  #view: EditorView;

  constructor(parent: HTMLElement, language: keyof typeof languages, options: { label: string; onChange?: () => void; onRun?: () => void }) {
    const { label, onChange, onRun } = options;
    this.#view = new EditorView({
      parent,
      extensions: [
        Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => { onRun?.(); return true; } }])),
        basicSetup,
        syntaxHighlighting(classHighlighter),
        languages[language](),
        EditorView.contentAttributes.of({ "aria-label": label }),
        EditorView.updateListener.of(update => { if (update.docChanged) onChange?.(); }),
        onChange ? [] : [EditorState.readOnly.of(true)],
      ],
    });
  }

  get text() { return this.#view.state.doc.toString(); }

  /** Can be undone */
  set text(text: string) {
    this.#view.dispatch({ changes: { from: 0, to: this.#view.state.doc.length, insert: text }, selection: { anchor: 0 }, scrollIntoView: true });
  }
}
