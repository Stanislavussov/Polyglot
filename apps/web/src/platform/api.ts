import { createApi } from "../client/api";
import { server } from "./server";

export const api = createApi(server);
