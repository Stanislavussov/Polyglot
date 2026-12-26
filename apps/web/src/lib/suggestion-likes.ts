import { ref } from "vue";
import { learnApi } from "../platform/learn-api";
import { t } from "../vue/i18n";
import { toastFailure } from "../vue/toast";

/** Given or taken back on this page; they stand before what the server said when the page asked. */
const given = ref(new Map<string, boolean>());
/** One target's changes go out one after another: a quick like and its undoing must not arrive swapped. */
const sending = new Map<string, Promise<void>>();

/** `id`: YouTube's own, of a video or a channel; `known`: what the server told. */
export function isLiked(id: string, known: boolean): boolean {
  return given.value.get(id) ?? known;
}

/** Shown at once, taken back with a message when it could not be kept. */
export function toggleLike(id: string, known: boolean): Promise<void> {
  const before = isLiked(id, known);
  const next = !before;
  given.value.set(id, next);
  const sent = (sending.get(id) ?? Promise.resolve())
    .then(() => learnApi.likeVideo(id, next))
    .catch(() => {
      if (given.value.get(id) !== next) return;
      given.value.set(id, before);
      toastFailure(t("web.learn.videos.like.failed"));
    });
  sending.set(id, sent);
  return sent;
}
