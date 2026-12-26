import type { GenerateObjectFn } from "../../ports/ai.port.js";
import { pickExpressionAngle } from "./expression-angle.js";
import { buildExpressionPrompt } from "./expression-prompt.js";
import { type Expression, expressionSchema } from "./expression-schema.js";

/** High on purpose: the admin-wide default (0.3) keeps returning the same few classics. */
const EXPRESSION_TEMPERATURE = 0.9;

export interface ExpressionRequest {
  userId: number;
  nativeLang: string;
  learningLangs: readonly string[];
  /** The one language to take it from; without it, any of theirs. */
  only?: string;
  seed: number;
  /** Recently shown expressions, newest first. */
  avoid: readonly string[];
  /** What the learner wants to get better at; then the phrase is about one of these, in a language they learn. */
  topics?: readonly string[];
}

export interface GenerateExpressionDeps {
  generateObjectFn: GenerateObjectFn;
  modelId: string;
}

/** An expression plus the ISO code of the language it is in. */
export type GeneratedExpression = Expression & { lang: string };

export async function generateExpression(
  request: ExpressionRequest,
  deps: GenerateExpressionDeps,
): Promise<GeneratedExpression> {
  const topics = request.learningLangs.length > 0 ? (request.topics ?? []) : [];
  const native = topics.length > 0 ? [] : [request.nativeLang];
  const langs = request.only ? [request.only] : [...new Set([...native, ...request.learningLangs].filter(Boolean))];
  const angle = pickExpressionAngle(request.seed, langs, topics);
  const prompt = buildExpressionPrompt({ angle, nativeLang: request.nativeLang, avoid: request.avoid });

  const result = await deps.generateObjectFn<Expression>(prompt, expressionSchema, deps.modelId, {
    userId: request.userId,
    temperature: EXPRESSION_TEMPERATURE,
  });

  const { translation, ...rest } = result;
  const keepTranslation = angle.lang !== request.nativeLang && translation?.trim();
  return { ...rest, ...(keepTranslation ? { translation } : {}), lang: angle.lang };
}
