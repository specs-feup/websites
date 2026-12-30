// Runs one script. The page starts a new worker for every run.
import "./globals.ts";
await import("./run.ts"); // imported like this so that the globals exist before anything else runs
