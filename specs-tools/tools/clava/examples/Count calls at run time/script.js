// Adds counters that show how many times each function calls another
import Query from "@specs-feup/lara/api/weaver/Query.js";

const ids = new Map();
for (const { function: $function, call: $call } of Query.search("function").search("call").chain()) {
  const name = `${$function.name} -> ${$call.name}`;
  if (!ids.has(name)) ids.set(name, ids.size);
  $call.insertAfter(`calls[${ids.get(name)}]++;`);
}

for (const $file of Query.search("file")) $file.insertBegin(`int calls[${ids.size}] = {0};`);
for (const $main of Query.search("function", "main"))
  for (const [name, id] of ids) $main.insertReturn(`printf("${name}: %d\\n", calls[${id}]);`);

console.log(ids);
