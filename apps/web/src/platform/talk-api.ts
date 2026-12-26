import { createTalkApi } from "../client/talk-api";
import { server } from "./server";

export const talkApi = createTalkApi(server);
