import { createClient } from "../client/container";
import { followLaunches } from "./launch";
import { webPorts } from "./web-ports";

/** The site's one client. Components get their screens by `useScreen` (`vue/use-screen.ts`). */
export const client = createClient(webPorts);

followLaunches();
