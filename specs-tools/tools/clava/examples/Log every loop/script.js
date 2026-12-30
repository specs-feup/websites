// Prints a message before each loop runs
import Query from "@specs-feup/lara/api/weaver/Query.js";
import Logger from "@specs-feup/clava/api/lara/code/Logger.js";

const logger = new Logger();
for (const $function of Query.search("function"))
  for (const $loop of Query.searchFrom($function, "loop"))
    logger
      .text(`Starting loop in function ${$function.name}, line ${$loop.line}`)
      .ln()
      .log($loop, true);
