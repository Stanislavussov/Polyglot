import { createSaves } from "../client/saves";
import { fieldsOf, useScreen } from "./use-screen";

/** `client/saves.ts` with each of its fields by name. */
export function useSaves(options: { atOnce?: boolean } = {}) {
  const saves = useScreen(createSaves, options);
  return { ...fieldsOf(saves), mark: saves.mark, save: saves.save };
}
