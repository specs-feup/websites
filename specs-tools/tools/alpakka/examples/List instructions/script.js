// Shows what each method does, one instruction per line
import Query from "@specs-feup/lara/api/weaver/Query.js";

for (const method of Query.search("method")) {
  console.log(method.name);
  for (const instruction of Query.searchFrom(method, "instruction")) console.log("  " + instruction.code);
}
