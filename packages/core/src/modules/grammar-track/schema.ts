/** What a file or a row must look like to be taken for a topic. Not for the browser: zod stays on the server. */
import { z } from "zod";
import { CEFR_LEVELS } from "../../shared/cefr.js";
import { GRAMMAR_GROUPS, type GrammarTexts, type GrammarTopic } from "./types.js";

const text = z.string().trim().min(1);
const base = { id: text, reason: text };
const accept = z.array(text).min(1);

const exercise = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base,
    kind: z.literal("choose"),
    prompt: text,
    answer: text,
    wrong: z.array(text).min(1).max(3),
  }),
  z.strictObject({ ...base, kind: z.literal("form"), prompt: text, base: text, accept }),
  z.strictObject({ ...base, kind: z.literal("order"), tiles: z.array(text).min(3).max(10), accept }),
  z.strictObject({
    ...base,
    kind: z.literal("sort"),
    groups: z.tuple([text, text]),
    items: z
      .array(z.strictObject({ text, group: z.union([z.literal(0), z.literal(1)]) }))
      .min(4)
      .max(6),
  }),
  z.strictObject({ ...base, kind: z.literal("fix"), prompt: text, accept }),
  z.strictObject({
    ...base,
    kind: z.literal("join"),
    from: z.array(text).min(1).max(3),
    use: text.optional(),
    start: text.optional(),
    accept,
  }),
]);

export const grammarTopicSchema: z.ZodType<GrammarTopic> = z.strictObject({
  id: z.string().regex(/^[a-z]{2}\.(verb|noun|sent|link|mix)\.[a-z0-9-]+$/),
  kind: z.enum(["topic", "mix"]),
  lang: z.string().length(2),
  group: z.enum(GRAMMAR_GROUPS),
  level: z.enum(CEFR_LEVELS),
  form: text,
  variety: text,
  sources: z.array(z.strictObject({ url: z.url(), section: text, reasons: z.array(text), readOn: z.iso.date() })),
  prerequisites: z.array(text).max(3),
  related: z.array(text),
  forms: z.array(z.array(z.string()).max(4)),
  reasons: z.array(text).min(1).max(6),
  examples: z.array(text),
  lessons: z
    .array(
      z.strictObject({
        n: z.number().int().positive(),
        place: z.string().regex(/^(A1|A2|B1|B2|C1)\.[1-4]\.[1-6]\/[246]$/),
        notice: z
          .strictObject({
            text,
            questions: z.array(z.strictObject({ id: text, answer: text, wrong: z.array(text).length(2) })).length(2),
          })
          .optional(),
        exercises: z.array(exercise),
        samples: z.tuple([text, text]),
      }),
    )
    .min(1),
  reserve: z.array(exercise),
}) as z.ZodType<GrammarTopic>;

const texts = z.record(z.string(), text);
export const grammarTextsSchema: z.ZodType<GrammarTexts> = z.strictObject({
  title: text,
  can: text,
  about: text,
  rule: text,
  extra: texts,
  choice: text,
  native: text.optional(),
  labels: texts,
  reasons: texts,
  examples: z.array(text),
  notice: texts,
  own: texts,
}) as z.ZodType<GrammarTexts>;
