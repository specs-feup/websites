// Prints a message before each method call
import Query from "@specs-feup/lara/api/weaver/Query.js";
import Logger from "@specs-feup/kadabra/api/lara/code/Logger.js";

const logger = new Logger();
for (const { method, call } of Query.search("method").search("call").chain())
  logger.append(`${method.name} calls ${call.name}`).ln().log(call, true);
