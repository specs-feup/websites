import type { Tool } from "../../src/tool.ts";

export default {
  name: "Kadabra",
  language: "Java",
  highlight: "java",
  color: "#d7b112",
  onColor: "#2b2325",
  cheerpj: "5.0", // 5.1 has no messages for null pointer errors
  options: { "Incomplete classpath": false },
  file: source => (source.match(/\b(class|interface|enum|record)\s+(\w+)/)?.[2] ?? "Main") + ".java",
  args: options => ["-WF", ...(options["Incomplete classpath"] ? ["--Xignore"] : [])],
  warmUp: "class Warm { int twice(int x) { return x * 2; } }\n",
  startJars: "JavaWeaver KadabraAPI LARAI LanguageSpecification LaraUtils SpecsUtils WeaverInterface XStreamPlus jOptions GuiHelper JadxPlus tdrcLibrary commons-cli commons-lang3 commons-io commons-compress gson guava jackson-annotations jackson-core jackson-databind ecj org.eclipse.jdt.core spoon-core slf4j-api jsap mxparser xmlpull xstream",
  patches: [{
    // Spoon learns a lambda's type from the stack trace of a failed cast. The browser's Java gives those no stack trace,
    // and Spoon then throws instead of using the fallback it has for such runtimes. This makes it use the fallback.
    library: "fr.inria.gforge.spoon:spoon-core",
    file: "spoon/reflect/visitor/chain/CtQueryImpl.java",
    replace: 'throw new SpoonException("Spoon cannot detect index of caller of lambda expression in stack trace.", e);',
    with: "return -1;",
  }],
} satisfies Tool;
