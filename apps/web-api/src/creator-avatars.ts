import { searchVideos } from "@polyglot/adapter-youtube";
import { errorFields, fillCreatorAvatars, logger } from "@polyglot/core";
import type { WebServices } from "./services.js";

/** Once per start, in the background: a picture is an extra, so nothing waits for it or fails with it. */
export function startFillingCreatorAvatars(services: Pick<WebServices, "videoVocabularyRepository">): void {
  fillCreatorAvatars({ search: { search: searchVideos }, repository: services.videoVocabularyRepository })
    .then((result) => logger.info(result, "Creators' pictures filled in"))
    .catch((error) => logger.warn(errorFields(error), "Could not fill in creators' pictures"));
}
