import { type InjectionKey, inject } from "vue";
import type { Client } from "../client/container";

/** Provided once by the app shell. */
export const CLIENT: InjectionKey<Client> = Symbol("client");

export function useClient(): Client {
  const client = inject(CLIENT);
  if (!client) throw new Error("No client is provided above this component");
  return client;
}
