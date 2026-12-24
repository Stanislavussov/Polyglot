// Records the example sentences of the slope into public/slope/audio.
//   op run --env-file=.env -- pnpm --filter @polyglot/web slope:audio
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { WordPair } from "@polyglot/core/slope-pairs";
import { recordMissing } from "./teacher-voice.ts";

const file = new URL("../../../packages/core/src/modules/game-phrases/datasets/slope-pairs.json", import.meta.url);
const pairs = JSON.parse(readFileSync(file, "utf8")) as readonly WordPair[];
const clips = pairs.map(({ id, example }) => ({ id, text: example }));
await recordMissing(fileURLToPath(new URL("../public/slope/audio", import.meta.url)), clips, 0.95);
