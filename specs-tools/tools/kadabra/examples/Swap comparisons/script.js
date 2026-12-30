// Changes every < into <=, as a mutation testing tool would
import Query from "@specs-feup/lara/api/weaver/Query.js";

for (const operation of Query.search("binaryExpression")) {
  if (operation.operator !== "<") continue;
  console.log(`Line ${operation.line}: ${operation.code}`);
  operation.operator = "<=";
}
