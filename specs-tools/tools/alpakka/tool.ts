import type { Tool } from "../../src/tool.ts";

export default {
  name: "Alpakka",
  language: "Smali",
  highlight: "smali",
  color: "#3ddc84",
  onColor: "#17261d",
  cheerpj: "5.0", // 5.1 breaks the Smali parser after about 1,000 lines
  file: () => "input.smali",
  warmUp: ".class public LWarm;\n.super Ljava/lang/Object;\n\n.method public static main()V\n    .registers 1\n    return-void\n.end method\n",
  startJars: "AlpakkaAst AlpakkaParser AlpakkaWeaver LARAI LanguageSpecification LaraUtils SpecsUtils WeaverInterface XStreamPlus jOptions GuiHelper tdrcLibrary antlr-runtime commons-cli commons-lang3 gson guava smali smali-util smali-dexlib2 mxparser xmlpull xstream",
} satisfies Tool;
