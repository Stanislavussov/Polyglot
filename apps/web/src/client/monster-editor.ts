import {
  checkNickname,
  DEFAULT_MONSTER,
  type Monster,
  type MonsterPart,
  type NicknameProblem,
  randomMonster,
} from "@polyglot/core/learner-profile";
import { isApiError } from "../lib/api-error";
import type { MonsterFace } from "../lib/monster-art";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { type OwnMonster, sameMonster } from "./own-monster";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export type PartGroup = "shape" | "face" | "hair" | "extras";
export const PART_GROUPS: Record<PartGroup, readonly MonsterPart[]> = {
  shape: ["body", "ears", "color"],
  face: ["eyes", "brows", "nose", "mouth", "mark"],
  hair: ["hair", "hairColor"],
  extras: ["glasses", "earrings"],
};
export const groupOf = (part: MonsterPart): PartGroup =>
  (Object.keys(PART_GROUPS) as PartGroup[]).find((name) => PART_GROUPS[name].includes(part)) ?? "shape";

const READY_COUNT = 6;
const crowd = () => Array.from({ length: READY_COUNT }, () => randomMonster(Math.random));

export interface MonsterEditorState {
  loaded: boolean;
  draft: Monster;
  past: readonly Monster[];
  /** Made up by chance, to be taken as they are. */
  ready: readonly Monster[];
  part: MonsterPart;
  nickname: string;
  problem: NicknameProblem | "taken" | null;
  face: MonsterFace;
  busy: boolean;
  failed: boolean;
}

export interface MonsterEditor extends Store<MonsterEditorState> {
  load: () => Promise<void>;
  /** The part whose variants are laid out. */
  open: (part: MonsterPart) => void;
  change: (monster: Monster) => void;
  random: () => void;
  undo: () => void;
  moreReady: () => void;
  name: (nickname: string) => void;
  /** Whether there is anything to save. */
  unsaved: () => boolean;
  /** Refused: the name has to be changed, and `problem` says why. */
  save: () => Promise<"saved" | "refused" | "failed">;
}

export function createMonsterEditor(ports: {
  api: Pick<Api, "saveProfile">;
  learner: Pick<Learner, "change" | "get" | "load">;
  ownMonster: Pick<OwnMonster, "choose">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): MonsterEditor {
  const { api, learner, ownMonster, toasts, language } = ports;
  const { get, set, subscribe } = createStore<MonsterEditorState>({
    loaded: false,
    draft: DEFAULT_MONSTER,
    past: [],
    ready: crowd(),
    part: "body",
    nickname: "",
    problem: null,
    face: "calm",
    busy: false,
    failed: false,
  });
  const change = (monster: Monster) => set({ past: [...get().past, get().draft], draft: monster, face: "calm" });

  return {
    get,
    subscribe,
    change,
    async load() {
      const profile = (await learner.load())?.profile;
      set({ loaded: true, ...(profile && { draft: profile.monster, nickname: profile.nickname }) });
    },
    open: (part) => set({ part }),
    random: () => change(randomMonster(Math.random)),
    undo() {
      const { past } = get();
      const previous = past.at(-1);
      if (previous) set({ past: past.slice(0, -1), draft: previous, face: "calm" });
    },
    moreReady: () => set({ ready: crowd() }),
    name: (nickname) => set({ nickname, problem: null }),
    unsaved() {
      const { draft, nickname } = get();
      const kept = learner.get().me?.profile;
      return !kept || nickname.trim() !== kept.nickname || !sameMonster(draft, kept.monster);
    },
    async save() {
      set({ failed: false });
      const check = checkNickname(get().nickname);
      if (!check.ok) {
        set({ problem: check.problem });
        return "refused";
      }
      set({ busy: true });
      try {
        const profile = await api.saveProfile({ nickname: check.nickname, monster: get().draft });
        const { me } = learner.get();
        if (me) learner.change({ ...me, profile });
        ownMonster.choose(profile.monster);
        set({ nickname: profile.nickname, face: "happy" });
        toasts.done(language.t("web.common.saved"));
        return "saved";
      } catch (error) {
        const taken = isApiError(error) && error.code === "nickname_taken";
        set(taken ? { problem: "taken" } : { failed: true });
        return taken ? "refused" : "failed";
      } finally {
        set({ busy: false });
      }
    },
  };
}
