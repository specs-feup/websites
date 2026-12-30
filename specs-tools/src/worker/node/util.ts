import util from "util/"; // the npm package, with Node's own inspect and format
import { format, formatWithOptions, inspect } from "node-inspect-extracted";
export { format, formatWithOptions, inspect };
export const { promisify, inherits, deprecate, types, isDeepStrictEqual, callbackify } = util;
export default { ...util, format, formatWithOptions, inspect };
