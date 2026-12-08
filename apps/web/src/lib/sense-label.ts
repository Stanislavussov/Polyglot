/**
 * A meaning's hint with its kind of use split off: the model ends a slang, figurative or connoted meaning with that
 * kind in brackets ("great (slang)"), and the card sets it apart the way a dictionary sets off its usage labels.
 */
export function splitUsageNote(label: string): { text: string; note: string | null } {
  const match = /^(.*\S)\s*\(\s*([^()]*?)\s*\)\s*$/.exec(label.trim());
  return match?.[1] && match[2] ? { text: match[1].trim(), note: match[2] } : { text: label.trim(), note: null };
}
