import { type PathStage, skill } from "./types.js";

export const C1_STAGES: readonly PathStage[] = [
  {
    id: "C1.1",
    title: { en: "Reading between the lines", ru: "Слышать между строк" },
    skills: [
      skill(
        "C1.1.1",
        "a client who does not want to continue the project but only hints: 'let's see how the quarter goes'. Admits it only when given a graceful way out.",
        [
          "Catch what was meant but not said",
          "A client writes: “A very interesting proposal. Let's see how the quarter goes.” What does that mean?",
          ["Test your guess gently", "Show that you have caught the hint", "Leave them a graceful way out"],
        ],
        [
          "Уловить то, что не сказано прямо",
          "Заказчик пишет: «Очень интересное предложение. Посмотрим, как пойдёт квартал». Что это значит?",
          ["Осторожно проверьте догадку", "Дайте понять, что намёк услышан", "Оставьте человеку достойный выход"],
        ],
      ),
      skill(
        "C1.1.2",
        "a company director who starts very formally, then suddenly jokes and turns familiar, as with an old friend, then turns formal again. Uses the learner's name only if they have given it.",
        [
          "Change your tone to suit the person",
          "You have to cancel a meeting with a director who switches between formal and friendly without warning.",
          ["Cancel the meeting in the right tone", "Shorten the distance when they do", "Return to a formal tone"],
        ],
        [
          "Менять тон под собеседника",
          "Нужно отменить встречу с директором, который без предупреждения переходит от официального тона к дружескому и обратно.",
          ["Отмените встречу в верном тоне", "Сократите расстояние вслед за ним", "Верните официальность"],
        ],
      ),
      skill(
        "C1.1.3",
        "an estate agent proud of an advert that calls a dark ground-floor room 'an intimate space with character'.",
        [
          "Notice an author's attitude in their words",
          "A letting agent sends an advert: “An intimate space with character, steps from lively nightlife.”",
          ["Point out a loaded word", "Say what it hides", "Suggest a neutral replacement"],
        ],
        [
          "Замечать отношение автора по выбору слов",
          "Риелтор прислал объявление: «Камерное пространство с характером, в двух шагах от бурной ночной жизни».",
          ["Укажите на слово, которое приукрашивает", "Скажите, что за ним скрыто", "Предложите нейтральную замену"],
        ],
      ),
      skill(
        "C1.1.4",
        "a retired engineer who tells a long story about bridges, wanders off to their dog and never states the conclusion: small savings cause big failures.",
        [
          "Follow a long talk with no signposts",
          "A retired engineer is telling you about bridges, and somehow about a dog as well. There is a point somewhere.",
          [
            "Note where they have wandered off",
            "Link two distant parts",
            "Put into words the conclusion they did not state",
          ],
        ],
        [
          "Следить за длинной речью без подсказок",
          "Инженер на пенсии рассказывает о мостах, а заодно почему-то и о собаке. Мысль где-то есть.",
          [
            "Отметьте, где он отвлёкся",
            "Свяжите две далёкие части рассказа",
            "Сформулируйте вывод, которого он не назвал",
          ],
        ],
      ),
      skill(
        "C1.1.5",
        "a colleague who shows the learner an angry message they are about to send to their boss and asks for help with it.",
        [
          "Soften and strengthen on purpose",
          "A colleague is about to send the boss this: “Your plan is a disaster and everyone knows it.” Save them.",
          ["Tone the judgement down", "Stress the one thing that matters", "Say it firmly but without pressure"],
        ],
        [
          "Намеренно смягчать и усиливать сказанное",
          "Коллега вот-вот отправит начальнику: «Ваш план — катастрофа, и все это знают». Спасайте.",
          ["Приглушите оценку", "Подчеркните то одно, что важно", "Скажите твёрдо, но без нажима"],
        ],
      ),
      skill(
        "C1.1.6",
        "a colleague in a work chat mourning the broken coffee machine as if it were a hero; one joke goes a little too far about an absent colleague.",
        [
          "Understand irony and answer in kind",
          "The office coffee machine has died. Colleagues are writing its obituary in the chat.",
          ["Pick up the joke", "Joke about yourself", "Show that one joke has gone too far"],
        ],
        [
          "Понимать иронию и отвечать в тон",
          "В офисе умерла кофемашина. Коллеги сочиняют в чате некролог.",
          ["Подхватите шутку", "Пошутите над собой", "Дайте понять, что одна шутка зашла далеко"],
        ],
      ),
    ],
  },
  {
    id: "C1.2",
    title: { en: "Building a thought", ru: "Выстраивать мысль" },
    skills: [
      skill(
        "C1.2.1",
        "a curious student at a careers evening who interrupts with side questions.",
        [
          "Speak at length to a clear plan",
          "A careers evening. You explain how your profession or field works, and a student keeps interrupting.",
          ["Lay out the plan of your talk", "Put a question off and come back to it", "Round off"],
        ],
        [
          "Вести длинную речь по ясному плану",
          "Вечер профессий. Вы объясняете, как устроено ваше дело, а студент всё время перебивает.",
          ["Обозначьте строение рассказа", "Отложите вопрос и вернитесь к нему", "Закруглите мысль"],
        ],
      ),
      skill(
        "C1.2.2",
        "a friend who wants to put all their savings into a café and asks for an honest opinion, hoping to hear 'yes'.",
        [
          "Sound exactly as sure as you are",
          "A friend wants to put all their savings into a café and asks for an honest opinion.",
          [
            "Separate what you know from what you suppose",
            "Set the limits of your judgement",
            "Decline to draw a hasty conclusion",
          ],
        ],
        [
          "Говорить ровно с той уверенностью, какая есть",
          "Подруга хочет вложить все сбережения в кофейню и просит честного мнения.",
          [
            "Отделите известное от предполагаемого",
            "Оговорите границы своей оценки",
            "Откажитесь от поспешного вывода",
          ],
        ],
      ),
      skill(
        "C1.2.3",
        "a teammate who calls everything 'done' and likes to find exceptions to definitions.",
        [
          "Define a tricky concept",
          "Your team keeps arguing about what “finished work” means. A teammate finds an exception to everything.",
          ["Give a definition", "Draw the line with something similar", "Test it on a hard example"],
        ],
        [
          "Определить сложное понятие",
          "Команда спорит, что считать «готовой работой». Напарник находит исключение из всего.",
          ["Дайте определение", "Проведите границу с похожим", "Проверьте его трудным примером"],
        ],
      ),
      skill(
        "C1.2.4",
        "an editor who has read three articles on daytime naps: one praises them, one warns, one says it depends on length. Asks for one honest paragraph.",
        [
          "Bring several sources together",
          "Three articles on daytime naps: one praises them, one warns against them, one says it depends. The editor wants a single conclusion.",
          ["Set the sources side by side", "Note where they disagree", "Generalise in your own words"],
        ],
        [
          "Свести несколько источников воедино",
          "Три статьи о дневном сне: одна хвалит, другая предостерегает, третья говорит «зависит». Редактору нужен один вывод.",
          ["Сопоставьте источники", "Отметьте, где они расходятся", "Обобщите своими словами"],
        ],
      ),
      skill(
        "C1.2.5",
        "an experienced teacher convinced that school marks are necessary. Hears the learner out first, then brings one really strong argument: without marks parents notice problems too late.",
        [
          "Argue a debatable point and meet objections",
          "“Schools don't need marks.” Defend this in front of a teacher with thirty years behind them who is sure of the opposite.",
          ["Anticipate an objection", "Admit the other side's strong point", "Strengthen your conclusion"],
        ],
        [
          "Доказать спорную мысль",
          "«Оценки в школе не нужны». Защитите эту мысль в споре с учителем, который за тридцать лет убедился в обратном.",
          ["Предвосхитите возражение", "Признайте сильное место противника", "Усильте свой вывод"],
        ],
      ),
      skill(
        "C1.2.6",
        "a librarian who wrote the rules: 'Items borrowed hereunder shall be returned no later than the date indicated, failing which access may be suspended.' Worries that simple means inaccurate.",
        [
          "Make a heavy text clear",
          "A library rule reads: “Items borrowed hereunder shall be returned no later than the date indicated, failing which access may be suspended.”",
          ["Cut what is not needed", "Unfold what is compressed", "Check that the meaning has survived"],
        ],
        [
          "Сделать тяжёлый текст ясным",
          "Правило библиотеки: «Полученные издания подлежат возврату не позднее указанной даты, в противном случае доступ может быть приостановлен».",
          ["Уберите лишнее", "Раскройте сжатое", "Проверьте, что смысл цел"],
        ],
      ),
    ],
  },
  {
    id: "C1.3",
    title: { en: "Working as equals", ru: "Работать на равных" },
    skills: [
      skill(
        "C1.3.1",
        "plays three people in a meeting, naming each before their line: Kim talks too much, Lee says nothing until given the floor and then has a real point, Robin has half an idea.",
        [
          "Run a meeting and develop others' ideas",
          "You are running a meeting. Kim is talking for everyone, Lee is silent, Robin has half an idea.",
          ["Give the silent one the floor", "Link two people's ideas", "Stop what has dragged on"],
        ],
        [
          "Вести встречу и развивать чужие мысли",
          "Вы ведёте встречу. Ким говорит за всех, Ли молчит, у Робин есть половина мысли.",
          ["Дайте слово молчащему", "Свяжите две чужие мысли", "Остановите затянувшееся"],
        ],
      ),
      skill(
        "C1.3.2",
        "a manager who wants to announce 'our customers are happy' on the strength of a survey of thirty people, twenty of whom liked the service.",
        [
          "Present data and admit its limits",
          "Twenty of the thirty people asked liked your service. The manager is ready to announce: “Our customers are happy.”",
          ["Describe the result", "Interpret it", "Say what the data does not prove"],
        ],
        [
          "Представить данные и назвать их пределы",
          "Из тридцати опрошенных двадцати понравился ваш сервис. Руководитель готов объявить: «Клиенты довольны».",
          ["Опишите результат", "Истолкуйте его", "Скажите, чего данные не доказывают"],
        ],
      ),
      skill(
        "C1.3.3",
        "a beginner designer, nervous, showing their first poster: a strong idea and unreadable text. Says at once what the poster is for and what it shows, but not that the text is hard to read.",
        [
          "Review someone's work so that they accept it",
          "A beginner shows you their first poster. The idea is strong, the text is impossible to read.",
          ["Start from what they were after", "Point to the weak spot", "Suggest rather than order"],
        ],
        [
          "Разобрать чужую работу так, чтобы отзыв приняли",
          "Новичок показывает первый плакат. Замысел сильный, а текст прочесть невозможно.",
          ["Начните с замысла автора", "Укажите на слабое место", "Предложите, а не прикажите"],
        ],
      ),
      skill(
        "C1.3.4",
        "a client who wants everything twice as fast for the same money. The reason is a presentation to investors on the tenth, told only when asked tactfully.",
        [
          "Negotiate when interests are hidden",
          "A client wants it twice as fast for the same money. They are not telling you why.",
          ["Feel out the reason", "Make a conditional promise", "Give way without losing face"],
        ],
        [
          "Вести переговоры со скрытыми интересами",
          "Заказчик просит вдвое быстрее за те же деньги. Почему, не говорит.",
          ["Прощупайте причину", "Дайте условное обещание", "Отступите без потери лица"],
        ],
      ),
      skill(
        "C1.3.5",
        "a landlord's representative defending a contract clause: 'The tenant shall bear the cost of any repairs'. Ready to change it for a clear wording. This is language practice, not legal advice.",
        [
          "Find what matters in a contract",
          "The contract says: “The tenant shall bear the cost of any repairs.” It is an hour before you sign.",
          ["Point to the clause", "Say how it can be read", "Ask for a change with your wording"],
        ],
        [
          "Найти в договоре то, что важно",
          "В договоре аренды: «Наниматель несёт расходы на любой ремонт». До подписания час.",
          ["Укажите на пункт", "Скажите, как его можно понять", "Запросите правку со своей формулировкой"],
        ],
      ),
      skill(
        "C1.3.6",
        "a member of a commission who is against the learner's idea from the start. Lets them open, then breaks in with the most awkward question.",
        [
          "Speak before a demanding audience",
          "You are defending an idea of your own before a commission. One of its members is against it from the start.",
          ["Catch their attention at once", "Leave your plan when you have to", "Answer the awkward question"],
        ],
        [
          "Выступить перед требовательной публикой",
          "Вы защищаете свой замысел перед комиссией. Один из её членов против заранее.",
          ["Захватите внимание с первой фразы", "Отойдите от плана, когда понадобится", "Ответьте на неудобный вопрос"],
        ],
      ),
    ],
  },
  {
    id: "C1.4",
    title: { en: "Being yourself in another language", ru: "Быть собой на чужом языке" },
    skills: [
      skill(
        "C1.4.1",
        "the host of a storytelling evening who hates morals at the end and asks what the people in the story said, word for word.",
        [
          "Tell a story people will remember",
          "A storytelling evening. The host has one rule: no moral at the end.",
          [
            "Hold back the ending",
            "Bring the scene to life with someone's words",
            "Leave the conclusion to the listener",
          ],
        ],
        [
          "Рассказать историю, которую запомнят",
          "Вечер устных историй. У ведущей одно правило: никакой морали в конце.",
          ["Задержите развязку", "Оживите сцену чьей-нибудь репликой", "Оставьте вывод слушателю"],
        ],
      ),
      skill(
        "C1.4.2",
        "a friend who does not know yet that their old dog's illness cannot be treated; the vet asked the learner to tell them.",
        [
          "Speak gently about hard things",
          "The vet has called you: your friend's old dog cannot be cured. Your friend does not know yet.",
          ["Prepare them for the news", "Show that you feel for them", "Offer help without pressing"],
        ],
        [
          "Бережно говорить о тяжёлом",
          "Ветеринар позвонил вам: старую собаку вашей подруги не вылечить. Она ещё не знает.",
          ["Подготовьте её к новости", "Выразите участие", "Предложите помощь без давления"],
        ],
      ),
      skill(
        "C1.4.3",
        "plays two neighbours, naming each before their line: Max, who works nights and cannot sleep, and Nina, a cellist who must practise.",
        [
          "Mediate when a conversation turns sharp",
          "Max works nights and sleeps by day. Upstairs Nina practises the cello. Both have come to you.",
          ["Name the tension", "Rephrase something harsh", "Bring them back to what they share"],
        ],
        [
          "Быть посредником в остром разговоре",
          "Макс работает ночами и спит днём. Этажом выше Нина репетирует на виолончели. Оба пришли к вам.",
          ["Назовите напряжение вслух", "Переформулируйте резкое", "Верните к общему интересу"],
        ],
      ),
      skill(
        "C1.4.4",
        "a guest who does not know the learner's culture and has caught only a word or two of a grandmother's saying, enough to be alarmed. Asks what she said and never names the saying or the words caught; takes it literally and asks where it comes from.",
        [
          "Carry a meaning over together with the culture",
          "At the table a grandmother has said a proverb in your language (choose any). The guest has caught a word or two and is alarmed.",
          ["Say what the words literally mean", "Explain what stands behind them", "Find an equivalent expression"],
        ],
        [
          "Передать смысл вместе с культурой",
          "За столом бабушка сказала пословицу на вашем языке (выберите любую). Гость уловил пару слов и встревожился.",
          ["Скажите, что значат сами слова", "Объясните, что за ними стоит", "Найдите равноценное выражение"],
        ],
      ),
      skill(
        "C1.4.5",
        "a book club member who read the same story as the learner names and is sure it is about loneliness.",
        [
          "Talk about subtext and style",
          "A book club. Someone is sure that the book you chose is about loneliness. You read it differently.",
          ["Offer your reading", "Lean on a detail", "Leave room for another reading"],
        ],
        [
          "Говорить о подтексте и стиле",
          "Книжный клуб. Кто-то уверен, что выбранная вами книга об одиночестве. Вы прочли её иначе.",
          ["Предложите своё прочтение", "Обопритесь на деталь", "Оставьте место другому толкованию"],
        ],
      ),
      skill(
        "C1.4.6",
        "a magazine editor who wants a column about something tiny and sends back everything that sounds like anyone could have written it.",
        [
          "Write in your own voice",
          "A magazine wants a column about something tiny: a key, a queue, a teaspoon. The editor sends back anything that could be anyone's.",
          ["Play against expectation", "Work in a reference", "End on a line that stays"],
        ],
        [
          "Писать своим голосом",
          "Журналу нужна колонка о мелочи: о ключе, очереди, чайной ложке. Редактор возвращает всё, что мог бы написать кто угодно.",
          ["Обманите ожидание", "Вплетите отсылку", "Закончите фразой, которая остаётся"],
        ],
      ),
    ],
  },
];
