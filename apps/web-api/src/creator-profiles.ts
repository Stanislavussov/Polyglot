import { fetchChannel } from "@polyglot/adapter-youtube";
import { errorFields, fillCreatorProfiles, logger } from "@polyglot/core";
import type { WebServices } from "./services.js";

/** Once per start, in the background: a picture and a description are extras, so nothing waits for them. */
export function startFillingCreatorProfiles(services: Pick<WebServices, "videoVocabularyRepository">): void {
  fillCreatorProfiles({ channels: { read: fetchChannel }, repository: services.videoVocabularyRepository })
    .then((result) => logger.info(result, "Creators' profiles filled in"))
    .catch((error) => logger.warn(errorFields(error), "Could not fill in creators' profiles"));
}
