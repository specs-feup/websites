// Measures how long each loop takes
import Query from "@specs-feup/lara/api/weaver/Query.js";
import Timer from "@specs-feup/clava/api/lara/code/Timer.js";

const timer = new Timer();
for (const $loop of Query.search("function").search("loop")) timer.time($loop);
