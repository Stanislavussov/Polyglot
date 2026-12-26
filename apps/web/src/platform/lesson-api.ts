import { createLessonApi } from "../client/lesson-api";
import { server } from "./server";

export const lessonApi = createLessonApi(server);
