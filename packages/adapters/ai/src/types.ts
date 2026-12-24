import type { AIModel, AIRequestLog, GenerateOptions } from "@polyglot/core";

export type { AIModel, AIRequestLog, GenerateOptions };

export type AIRequestMetricSink = (log: AIRequestLog) => void | Promise<void>;
