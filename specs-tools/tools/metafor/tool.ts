import type { Tool } from "../../src/tool.ts";

export default {
  name: "Metafor",
  language: "Fortran",
  highlight: "fortran",
  color: "#734f96",
  onColor: "#fff",
  cheerpj: "5.0", // 5.1 has no messages for null pointer errors
  file: () => "input.f90",
  warmUp: "program warm\n  print *, 'warm'\nend program warm\n",
  // Not released yet: https://github.com/specs-feup/flang-dumper/pull/37. Replace with the release's address.
  dumper: { archives: ["unreleased/flang-dumper-wasm-wasm32.tar.zst"] },
} satisfies Tool;
