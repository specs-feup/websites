// Lists the loops, and writes a comment above each assignment with what it uses
import Query from "@specs-feup/lara/api/weaver/Query.js";

for (const loop of Query.search("doConstruct")) console.log(loop.control.code);

for (const assignment of Query.search("assignmentStatement")) {
  const names = new Set([...Query.searchFrom(assignment, "dataRef")].map(reference => reference.code));
  assignment.insertLeadingComment(` Uses ${[...names].join(", ")}`);
}
