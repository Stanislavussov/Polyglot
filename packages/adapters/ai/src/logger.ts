/**
 * AI Request Logger
 *
 * Logs every AI request with: model, tokens, cost_usd, duration_ms, success.
 * Uses core's Logger interface — injected at startup via setLogger().
 */

import type { Logger } from "@polyglot/core";
import { getLogger, getTraceContext, logEvent, traceChannel } from "@polyglot/core";
import type { AIRequestLog, AIRequestMetricSink } from "./types.js";

let requestMetricSink: AIRequestMetricSink | null = null;

/**
 * Get the current logger (injected at composition root).
 */
function getAiLogger(): Logger {
  return getLogger();
}

export function setAIRequestMetricSink(sink: AIRequestMetricSink | null): void {
  requestMetricSink = sink;
}

function persistMetric(log: AIRequestLog, logger: Logger): void {
  if (!requestMetricSink) {
    return;
  }

  try {
    const result = requestMetricSink(log);
    if (result instanceof Promise) {
      result.catch((error: unknown) => {
        logger.warn({ error }, "AI request metric sink failed");
      });
    }
  } catch (error) {
    logger.warn({ error }, "AI request metric sink failed");
  }
}

/** Read when the call ends, on the trace it began in, so no call site has to name its feature. */
function withTrace(log: AIRequestLog): AIRequestLog {
  const trace = getTraceContext();
  const channel = traceChannel();
  const userId = log.userId ?? trace?.userId;
  return {
    ...log,
    ...(userId !== undefined && { userId }),
    ...(trace?.feature !== undefined && { feature: trace.feature }),
    ...(trace?.plan !== undefined && { plan: trace.plan }),
    ...(channel !== undefined && { channel }),
  };
}

/**
 * Log a completed AI request (success or failure).
 */
export function logRequest(request: AIRequestLog): void {
  const log = withTrace(request);
  const { model, requestKind, tokens, cost_usd, duration_ms, success, userId, error, budgetMs, timedOut } = log;
  const logger = getAiLogger();

  const base = {
    model,
    requestKind,
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    cost_usd: Number(cost_usd.toFixed(6)),
    duration_ms,
    ...(userId !== undefined && { userId }),
    // The budget is logged next to the duration because the pair is what makes
    // an aborted call diagnosable — a duration alone cannot say whether the
    // provider was slow or the budget was set wrong (the "NaNms" outage class).
    ...(budgetMs !== undefined && { budgetMs }),
  };

  if (success) {
    logEvent("ai.request.completed", base);
  } else {
    logEvent("ai.request.failed", { ...base, error, timedOut: timedOut === true }, "error");
  }

  persistMetric(log, logger);
}
