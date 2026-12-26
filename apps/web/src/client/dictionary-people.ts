import { TEAM_REWARDS } from "@polyglot/core/rewards";
import { isApiError } from "../lib/api-error";
import { MAX_DICTIONARY_PEOPLE, MAX_SHARED_DICTIONARIES } from "../lib/dictionary-limits";
import type { DictionaryInvitation, DictionaryPeople, DictionaryPerson, Friend } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export interface PeopleState {
  /** Null until the server has answered. */
  team: DictionaryPeople | null;
  friends: Friend[];
  failed: boolean;
  busy: boolean;
  /** The member the admin is asked about. An invitation is taken back at once: it can be sent again. */
  leaving: DictionaryPerson | null;
}

export const membersOf = ({ team }: PeopleState): number =>
  team?.people.filter((person) => person.role !== "invited").length ?? 0;

/** The friends who are not in it yet. */
export const friendsToInvite = ({ team, friends }: PeopleState): Friend[] =>
  friends.filter((friend) => !team?.people.some((person) => person.id === friend.id));

export const nextTeamStep = (days: number): number | undefined => TEAM_REWARDS.find((step) => step.days > days)?.days;

export interface People extends Store<PeopleState> {
  open: (dictionaryId: number) => Promise<void>;
  retry: () => Promise<void>;
  invite: (friendId: number) => Promise<boolean>;
  ask: (person: DictionaryPerson) => void;
  keep: () => void;
  /** Takes a person out, or an invitation back; true when it is done. */
  remove: (person: DictionaryPerson) => Promise<boolean>;
}

/** Who keeps a dictionary together. `onShared`: the first invitation has made it a shared one. */
export function createDictionaryPeople(
  {
    api,
    language,
    toasts,
  }: {
    api: Pick<Api, "dictionaryPeople" | "inviteToDictionary" | "removeFromDictionary" | "friends">;
    language: Pick<Language, "t">;
    toasts: Pick<Toasts, "done">;
  },
  onShared: () => void,
): People {
  const { get, set, subscribe } = createStore<PeopleState>({
    team: null,
    friends: [],
    failed: false,
    busy: false,
    leaving: null,
  });
  const { t } = language;
  let dictionaryId = 0;

  async function load(): Promise<void> {
    set({ failed: false, leaving: null, team: null });
    try {
      const [team, list] = await Promise.all([api.dictionaryPeople(dictionaryId), api.friends()]);
      set({ friends: list.items.filter((person) => person.state === "friend"), team });
    } catch {
      set({ failed: true });
    }
  }

  function reason(error: unknown): string {
    const code = isApiError(error) ? error.code : null;
    if (code === "full") return t("web.shared.full", { n: MAX_DICTIONARY_PEOPLE });
    if (code === "too_many") return t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES });
    return t("web.common.error");
  }

  async function change(request: () => Promise<DictionaryPeople>): Promise<boolean> {
    const wasShared = (get().team?.people.length ?? 0) > 0;
    set({ busy: true });
    try {
      set({ team: await request(), leaving: null });
      if (!wasShared) onShared();
      return true;
    } catch (error) {
      toasts.done(reason(error));
      return false;
    } finally {
      set({ busy: false });
    }
  }

  return {
    get,
    subscribe,
    open(id) {
      dictionaryId = id;
      return load();
    },
    retry: load,
    invite: (friendId) => change(() => api.inviteToDictionary(dictionaryId, friendId)),
    ask: (leaving) => set({ leaving }),
    keep: () => set({ leaving: null }),
    remove: (person) => change(() => api.removeFromDictionary(dictionaryId, person.id)),
  };
}

export interface InvitationsState {
  invitations: readonly DictionaryInvitation[];
  /** Accepted on this visit, with the dictionary each one became. */
  joined: ReadonlyMap<number, number>;
  busy: boolean;
}

export interface Invitations extends Store<InvitationsState> {
  /** News while the page is open: the accepted ones are no longer waiting, and keep their link. */
  renew: (waiting: readonly DictionaryInvitation[]) => void;
  /** True when a dictionary was joined. */
  answer: (invitation: DictionaryInvitation, accept: boolean) => Promise<boolean>;
}

/** Friends' shared dictionaries that wait for this learner's yes. */
export function createInvitations(
  {
    api,
    language,
    toasts,
    learner,
  }: {
    api: Pick<Api, "answerDictionaryInvitation">;
    language: Pick<Language, "t">;
    toasts: Pick<Toasts, "done">;
    learner: Learner;
  },
  waiting: readonly DictionaryInvitation[],
): Invitations {
  const { get, set, subscribe } = createStore<InvitationsState>({
    // An answered one leaves the list, or stays with the link to open it.
    invitations: waiting,
    joined: new Map(),
    busy: false,
  });
  const { t } = language;
  const drop = (sharedId: number): void =>
    set({ invitations: get().invitations.filter((invitation) => invitation.sharedId !== sharedId) });

  function reason(status: number): string {
    if (status === 404) return t("web.shared.gone");
    if (status === 409) return t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES });
    return t("web.common.error");
  }

  return {
    get,
    subscribe,
    renew(next) {
      const accepted = get().invitations.filter(
        ({ sharedId }) => get().joined.has(sharedId) && !next.some((invitation) => invitation.sharedId === sharedId),
      );
      set({ invitations: [...accepted, ...next] });
    },
    async answer({ sharedId }, accept) {
      set({ busy: true });
      try {
        const { dictionaryId } = await api.answerDictionaryInvitation(sharedId, accept);
        const { me } = learner.get();
        if (me) learner.change({ ...me, dictionaryInvites: Math.max(0, me.dictionaryInvites - 1) });
        if (dictionaryId === null) {
          drop(sharedId);
          return false;
        }
        set({ joined: new Map([...get().joined, [sharedId, dictionaryId]]) });
        return true;
      } catch (error) {
        const status = isApiError(error) ? error.status : 0;
        if (status === 404) drop(sharedId);
        toasts.done(reason(status));
        return false;
      } finally {
        set({ busy: false });
      }
    },
  };
}
