import { createLearnApi } from "../client/learn-api";
import { server } from "./server";

export const learnApi = createLearnApi(server);
