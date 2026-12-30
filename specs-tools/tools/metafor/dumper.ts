export async function setUp() {}

/** Metafor runs "flang-22 <options> <file>", and "flang-22" alone to check that it is installed. The dumper only takes the file. */
export const toArguments = (command: string[]) => (command.length > 1 ? command.slice(-1) : undefined);
