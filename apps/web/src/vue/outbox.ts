import { computed } from "vue";
import { answersStuck as stuck } from "../client/outbox";
import { client } from "./client";

export const answersStuck = computed(() => stuck(client.outbox.get()));
export const flushOutbox = client.outbox.flush;
export const post = client.outbox.post;
