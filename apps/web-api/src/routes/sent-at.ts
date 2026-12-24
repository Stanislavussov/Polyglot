import { z } from "zod";

/** Longer than a phone stays offline in practice; anything older is a wrong clock. */
const OLDEST_MS = 30 * 24 * 60 * 60 * 1000;

/** When something happened on the device. It may arrive days later, and a device's clock may be wrong: then it is now. */
export const sentAt = z.iso
  .datetime()
  .optional()
  .transform((raw) => {
    const at = raw ? Date.parse(raw) : Number.NaN;
    return at <= Date.now() && at >= Date.now() - OLDEST_MS ? new Date(at) : undefined;
  });
