// Splits the innermost loops of matrix_mult into blocks of 32 iterations
import Query from "@specs-feup/lara/api/weaver/Query.js";

for (const $loop of Query.search("function", "matrix_mult").search("loop", { isInnermost: true })) {
  const $outer = $loop.parent.parent;
  console.log(`Tiling the loop over ${$loop.controlVar}, line ${$loop.line}`);
  $loop.tile("32", $outer.instanceOf("loop") ? $outer : $loop);
}
