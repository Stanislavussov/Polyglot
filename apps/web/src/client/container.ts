import type { Ports } from "./ports";
import { createReview, type Review, type ReviewOptions } from "./review";

/** Every screen, ready to open. An app makes one from its own ports, and its components ask it for their screen. */
export interface Client {
  review: (options?: ReviewOptions) => Review;
}

export function createClient(ports: Ports): Client {
  return {
    review: (options) => createReview(ports, options),
  };
}
