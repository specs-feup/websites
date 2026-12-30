import type { Options, Tool } from "../../src/tool.ts";

const standard = (options: Options) => String(options.Standard);

export default {
  name: "Clava",
  language: "C/C++",
  highlight: "cpp",
  color: "#a54a4b",
  onColor: "#fff",
  cheerpj: "5.1", // on 5.0, Firefox hangs when a script uses the libraries that are not in startJars after other runs
  options: { Standard: ["c++11", "c++98", "c++03", "c++14", "c++17", "c++20", "gnu++98", "gnu++11", "gnu++14", "c89", "c90", "c99", "c11", "c17", "gnu90", "gnu99", "gnu11", "cl1.0", "cl1.2", "cl2.0"] },
  file: (_, options) => "input." + (standard(options).startsWith("cl") ? "cl" : standard(options).includes("++") ? "cpp" : "c"),
  args: options => ["-std", standard(options), "-lib", "builtin"],
  warmUp: "int twice(int x) { return x * 2; }\n",
  startJars: "ClangAstParser ClavaAst ClavaWeaver commons-cli commons-lang3 CommonsLangPlus GitPlus gson guava jOptions LARAI LaraUtils mxparser SpecsUtils WeaverInterface xmlpull xstream XStreamPlus",
  dumper: {
    tag: "clang-dumper-release.tag",
    archives: ["wasm-wasm32", "linux-x64-includes"].map(part => `https://github.com/specs-feup/clang-dumper/releases/download/{tag}/clang-dumper-${part}.tar.zst`),
  },
} satisfies Tool;
