/** The server names every translation "literal" or "idiomatic_equivalent"; only the second tells a learner something. */
export function isIdiom(expressionType: string | null): boolean {
  return expressionType === "idiomatic_equivalent";
}
