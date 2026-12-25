import { studyContentRepository } from "@polyglot/adapter-db";
import { contentState, type Exercise, exerciseHash, exerciseRef, marksInForce, modelAnswer } from "@polyglot/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

const hiddenBody = z.object({
  ref: z.string().regex(/^[a-z]{2}\.[a-z]+\.[a-z0-9-]+(#[a-z0-9/]{1,20})?$/),
  hash: z.string().regex(/^[a-z0-9]{1,20}$/),
  hidden: z.boolean(),
});

function textOf(exercise: Exercise): string {
  if (exercise.kind === "order") return exercise.tiles.join(" / ");
  if (exercise.kind === "sort") return exercise.items.map(({ text }) => text).join(" / ");
  return exercise.kind === "join" ? exercise.from.join(" ") : exercise.prompt;
}
function answerOf(exercise: Exercise): string {
  if (exercise.kind !== "sort") return modelAnswer(exercise);
  return exercise.items.map(({ group }) => exercise.groups[group]).join(" / ");
}

async function topicsOf(lang: string) {
  const [rows, marks] = await Promise.all([
    studyContentRepository.topics(lang, "en"),
    studyContentRepository.marks(lang),
  ]);
  const inForce = marksInForce(marks);
  return rows.map((row) => ({
    id: row.topic.id,
    lang,
    hash: row.hash,
    title: row.texts.en?.title ?? row.topic.id,
    state: contentState(row, inForce),
    exercises: [...row.topic.lessons.flatMap(({ exercises }) => exercises), ...row.topic.reserve].map((exercise) => {
      const ref = exerciseRef(row.topic.id, exercise.id);
      const hash = exerciseHash(exercise);
      return { ref, hash, text: textOf(exercise), answer: answerOf(exercise), hidden: inForce.isHidden(ref, hash) };
    }),
  }));
}

/** Lessons come by migration; what the panel can do is take one from learners at once, and put it back. */
export async function studyContentRoutes(app: FastifyInstance) {
  app.get("/study-content", async () => {
    const languages = await studyContentRepository.languages();
    return (await Promise.all(languages.sort().map(topicsOf))).flat();
  });

  app.put("/study-content/hidden", async (request: FastifyRequest, reply: FastifyReply) => {
    const { ref, hash, hidden } = hiddenBody.parse(request.body);
    await studyContentRepository.addMark({
      ref,
      hash,
      mark: hidden ? "hidden" : "shown",
      userId: null,
      note: "admin panel",
    });
    return reply.status(204).send();
  });
}
