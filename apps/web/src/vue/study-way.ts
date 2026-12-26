import { computed } from "vue";
import { client } from "./client";

const { studyWay } = client;
export const hasAscent = computed(studyWay.hasAscent);
export const hasShortRoute = computed(studyWay.hasShortRoute);
export const hasPlan = computed(studyWay.hasPlan);
export const followsPath = computed(studyWay.followsPath);
/** Text key. */
export const pathTitle = computed(studyWay.pathTitle);
export const { pageTitle } = studyWay;
