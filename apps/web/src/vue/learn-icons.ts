import {
  AudioLines,
  Baby,
  BookOpenText,
  Candy,
  Laugh,
  ListChecks,
  MessageSquareQuote,
  MessagesSquare,
  MonitorPlay,
  MountainSnow,
  Newspaper,
  Presentation,
  Rabbit,
  RadioReceiver,
  Speech,
  SpellCheck2,
  Vault,
  WandSparkles,
  Worm,
} from "lucide-vue-next";
import type { Component } from "vue";
import type { LearnMode } from "../lib/learn-modes";

/** The picture of each game and activity, wherever its name stands. */
export const MODE_ICON: Readonly<Record<LearnMode["page"], Component>> = {
  run: Rabbit,
  snake: Worm,
  feed: Candy,
  explain: Speech,
  slope: MountainSnow,
  // A safe, not a lock: a lock beside a name reads as "paid".
  lock: Vault,
  radio: RadioReceiver,
  pick: WandSparkles,
  expressions: MessageSquareQuote,
  videos: MonitorPlay,
  articles: Newspaper,
  rules: BookOpenText,
  talk: AudioLines,
  lesson: Presentation,
  grammar: SpellCheck2,
  mentor: MessagesSquare,
  mistakes: ListChecks,
  memes: Laugh,
  kids: Baby,
};
