export { DEFAULT_WORD_EXPLAIN_CONFIG, WORD_EXPLAIN_DAILY_CEILING } from "./config.js";
export { EXPLAIN_ITEMS_PER_GAME, startWordExplain } from "./deal.js";
export {
  type ExplainOutcome,
  type ExplainRequest,
  explainWord,
  type WordExplainDeps,
  wordExplainLimit,
} from "./service.js";
export {
  type ExplainAnswer,
  type ExplainGame,
  type ExplainHelper,
  type ExplainSwap,
  type ExplainWordRef,
  MAX_EXPLANATION_LENGTH,
} from "./types.js";
