// Moves the first loop of demo into its own function
import Query from "@specs-feup/lara/api/weaver/Query.js";
import Outliner from "@specs-feup/clava/api/clava/code/Outliner.js";

const $loop = Query.search("function", "demo").search("loop").first();
new Outliner().outlineWithName($loop, $loop, "kernel_loop");
