import { createClient } from "../client/container";
import { webPorts } from "./web-ports";

/** The site's one client. Components get it by `useClient()`; only the old modules of `lib/` that hand it on import it. */
export const client = createClient(webPorts);
