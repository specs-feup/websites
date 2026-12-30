/** What is different between the tools. Each one has its own tools/<name>/tool.ts. */
export interface Tool {
  name: string;
  /** Input language, as shown to people */
  language: string;
  highlight: "cpp" | "java" | "fortran" | "smali";
  /** The logo's colour, and a text colour that is readable on it */
  color: string;
  onColor: string;
  /** Version of the browser's Java. Test the tool well before changing it; see the README. */
  cheerpj: "5.0" | "5.1";
  /** Shown above the editors: a list of choices, or a checkbox that starts off */
  options?: Record<string, string[] | false>;
  /** Name for the source file */
  file(source: string, options: Options): string;
  /** Extra arguments for the weaver's command line */
  args?(options: Options): string[];
  /** Source to weave once while the page loads, so that the first real run is fast */
  warmUp: string;
  /** Jars needed to start, without versions. The others are downloaded on first use. Default: all are needed. */
  startJars?: string;
  /** Archives (.tar.zst) with the dumper: addresses or files. {tag} is the content of a file in the weaver's jars. */
  dumper?: { archives: string[]; tag?: string };
  /** Changes to a library's source code. The build stops if the text is not there. */
  patches?: { library: string; file: string; replace: string; with: string }[];
}

export type Options = Record<string, string | boolean>;
