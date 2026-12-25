// Records the teacher's voice of kids mode into public/kids/audio.
//   op run --env-file=.env -- pnpm --filter @polyglot/web kids:audio
import { fileURLToPath } from "node:url";
import { kidsClips } from "../src/lib/kids-content.ts";
import { recordMissing } from "./teacher-voice.ts";

// Slower than an adult's pace.
await recordMissing(fileURLToPath(new URL("../public/kids/audio", import.meta.url)), kidsClips(), 0.85);
