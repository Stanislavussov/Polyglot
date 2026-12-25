import type { AccessId } from "@polyglot/core/paid-features";
import { CircleCheckBig, GraduationCap, Languages } from "lucide-vue-next";

export type ComposerMode = "translate" | "mentor" | "grammar";

// The jobs the translate page's box can do, in menu order. Translate stays first: every visit opens on it.
export const COMPOSER_MODES = [
  { mode: "translate", label: "web.nav.translate", icon: Languages },
  { mode: "mentor", label: "web.learn.mentor", icon: GraduationCap, feature: "mentor" },
  { mode: "grammar", label: "web.learn.grammar", icon: CircleCheckBig, feature: "grammar" },
] as const satisfies readonly { mode: ComposerMode; label: string; icon: typeof Languages; feature?: AccessId }[];

export function composerMode(mode: ComposerMode): (typeof COMPOSER_MODES)[number] {
  return COMPOSER_MODES.find((option) => option.mode === mode) ?? COMPOSER_MODES[0];
}
