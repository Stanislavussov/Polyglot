import { createApi } from "../client/api";
import { server } from "./server";

export { ApiError } from "../client/api-error";
export const api = createApi(server);
