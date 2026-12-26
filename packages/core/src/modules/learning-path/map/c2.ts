import { type PathStage, skill } from "./types.js";

/** Beyond the map of @docs/tasks/102-big-path, which ends at C1: four scenes, so nobody above C1 finds an empty page. */
export const C2_STAGES: readonly PathStage[] = [
  {
    id: "C2.1",
    title: { en: "Like at home", ru: "Как дома" },
    skills: [
      skill(
        "C2.1.1",
        "a radio host live on air whose guest has not come; gives the learner an unexpected topic: why people queue.",
        [
          "Speak on any topic without preparation",
          "Live radio. The guest has not come, and the host turns to you: “Tell us why people like to queue.”",
          ["Start at once, without excuses", "Turn the topic to an unexpected side", "Finish with a clear thought"],
        ],
        [
          "Говорить на любую тему без подготовки",
          "Прямой эфир. Гость не пришёл, и ведущий поворачивается к вам: «Расскажите, почему люди любят очереди».",
          ["Начните сразу, без оправданий", "Поверните тему неожиданной стороной", "Закончите ясной мыслью"],
        ],
      ),
      skill(
        "C2.1.2",
        "a busy minister's assistant who needs a complex report in three sentences and checks every nuance. Reads it back with one nuance wrong.",
        [
          "Retell something complex briefly and exactly",
          "You have read a complex report on a topic you know. A minister's assistant will pass on exactly three sentences.",
          [
            "Give the point in one sentence",
            "Keep the main reservation",
            "Correct a paraphrase that is not quite right",
          ],
        ],
        [
          "Коротко и точно пересказать сложное",
          "Вы прочли сложный доклад на знакомую тему. Помощник министра передаст ему ровно три фразы.",
          ["Дайте суть одной фразой", "Сохраните главную оговорку", "Поправьте неточный пересказ"],
        ],
      ),
      skill(
        "C2.1.3",
        "a speechwriter who asks for the same idea in the style of a legal notice, a bedtime story and a toast.",
        [
          "Change your style to suit the occasion",
          "“Please don't be late.” A speechwriter bets you cannot say it as a notice, as a fairy tale and as a toast.",
          ["Say it as an official notice", "Say it as a fairy tale", "Say it as a toast"],
        ],
        [
          "Менять стиль под случай",
          "«Пожалуйста, не опаздывайте». Спичрайтер спорит, что вы не скажете это как объявление, как сказку и как тост.",
          ["Скажите это официальным объявлением", "Скажите это сказкой", "Скажите это тостом"],
        ],
      ),
      skill(
        "C2.1.4",
        "an old fisherman who speaks in a regional, colloquial way, with sayings and understatement; amused by the learner and explains if asked nicely. Hides one piece of real advice in a saying, and says it plainly only when asked.",
        [
          "Understand regional and colloquial speech",
          "A harbour far from the big cities. An old fisherman talks the way people talk only here, and seems to be teasing you.",
          ["Work out a local saying and check it", "Answer his teasing in kind", "Find out what he really advises"],
        ],
        [
          "Понимать местную и разговорную речь",
          "Гавань вдали от больших городов. Старый рыбак говорит так, как говорят только здесь, и, кажется, подшучивает.",
          [
            "Разгадайте местную поговорку и проверьте себя",
            "Ответьте на шутку в тон",
            "Выясните, что он на самом деле советует",
          ],
        ],
      ),
    ],
  },
];
