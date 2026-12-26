export interface Queue {
  /** Begun once everything added before it is done. A job tells of its own failure: it must not reject. */
  add: (job: () => Promise<void>) => Promise<void>;
  /** All that was added so far is done. */
  settled: () => Promise<void>;
}

/** One after another: requests sent side by side could land out of order and store an older choice. */
export function createQueue(): Queue {
  let last: Promise<void> = Promise.resolve();
  return {
    add(job) {
      last = last.then(job);
      return last;
    },
    settled: () => last,
  };
}
