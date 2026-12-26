import type { Services } from "../client/container";
import type { Haptics } from "../client/ports";
import { client } from "./client";

/** For what only the component knows of: a thumb sliding along a bar, a dial turned. */
export const haptic: Haptics["play"] = (pattern) => client.open(({ haptics }: Services) => haptics).play(pattern);
