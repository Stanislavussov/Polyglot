import { type PathStage, skill } from "./types.js";

export const B1_STAGES: readonly PathStage[] = [
  {
    id: "B1.1",
    title: { en: "Experience and stories", ru: "Опыт и рассказы" },
    skills: [
      skill(
        "B1.1.1",
        "a new acquaintance at dinner who wants to find something you have both done. Has once spent a night in an airport: mentions it in passing and tells the details only when asked.",
        [
          "Share what you have tried and what you have not",
          "At dinner with new people someone suggests a game: find something you have both done.",
          [
            "Name something unusual you have done",
            "Name something you have not tried yet",
            "Ask about their experience in detail",
          ],
        ],
        [
          "Поделиться опытом: что пробовали, а что нет",
          "На ужине с новыми людьми предложили игру: найти то, что делали вы оба.",
          [
            "Назовите необычное, что вы делали",
            "Назовите то, чего ещё не пробовали",
            "Расспросите об опыте собеседника",
          ],
        ],
      ),
      skill(
        "B1.1.2",
        "an old classmate the learner has not seen for ten years, slightly nostalgic.",
        [
          "Say how you used to live and what has changed",
          "You run into a classmate you have not seen for ten years. “So, how have you changed?”",
          ["Say what you used to do", "Say what is different now", "Say what you miss or what you are glad about"],
        ],
        [
          "Рассказать, как жили раньше и что изменилось",
          "Вы встретили одноклассника, которого не видели десять лет. «Рассказывай, что у тебя теперь по-другому!»",
          ["Скажите, что делали раньше", "Скажите, что теперь иначе", "Скажите, по чему скучаете или чему рады"],
        ],
      ),
      skill(
        "B1.1.3",
        "the editor of a travel blog who collects trips that went wrong and always wants the turning point.",
        [
          "Tell the story of a trip that went wrong",
          "A travel blog is collecting trips that did not go to plan. The editor writes to you.",
          ["Set the scene: where and why you went", "Say what went wrong", "Say how it ended"],
        ],
        [
          "Рассказать о поездке, которая пошла не по плану",
          "Блог о путешествиях собирает истории неудачных поездок. Редактор пишет вам.",
          ["Опишите начало: куда и зачем ехали", "Скажите, что пошло не так", "Скажите, чем всё кончилось"],
        ],
      ),
      skill(
        "B1.1.4",
        "a friend choosing a film for tonight, hates sad endings and asks not to spoil the ending.",
        [
          "Retell a film or a book and say what you think",
          "Friends are choosing a film for tonight. You have seen a good one. Or a terrible one.",
          [
            "Introduce the main character",
            "Retell the main point without the ending",
            "Recommend it or talk them out of it",
          ],
        ],
        [
          "Пересказать фильм или книгу и дать оценку",
          "Друзья выбирают фильм на вечер. Вы видели один хороший. Или один ужасный.",
          ["Представьте главного героя", "Перескажите суть, не выдавая конца", "Посоветуйте или отговорите"],
        ],
      ),
      skill(
        "B1.1.5",
        "a foreign friend invited to a family celebration in the learner's country, afraid of doing something wrong. Tells how it is done at home only when asked.",
        [
          "Explain a celebration or a custom",
          "A friend from another country is coming to your family celebration and is afraid of doing something wrong.",
          ["Explain what is celebrated and how", "Warn about one awkward thing", "Ask how it is done where they live"],
        ],
        [
          "Рассказать о празднике или обычае",
          "Друг из другой страны придёт на ваш семейный праздник и боится сделать что-то не так.",
          [
            "Объясните, что и как у вас отмечают",
            "Предупредите об одной неловкости",
            "Спросите, как это бывает у него",
          ],
        ],
      ),
      skill(
        "B1.1.6",
        "a neighbour back after a week away. While they were gone the landlord, a courier and their sister left messages with the learner. Knows neither who came nor what they said, and takes whatever the learner tells.",
        [
          "Pass on what someone else said",
          "Your neighbour was away. The landlord, a courier and the neighbour's sister each asked you to pass something on. Make up what.",
          [
            "Pass on what the landlord said",
            "Pass on what the courier or the sister asked for",
            "Say what you are not sure you understood",
          ],
        ],
        [
          "Передать, что сказал другой человек",
          "Соседа не было дома. Хозяин квартиры, курьер и сестра соседа просили ему что-то передать. Что именно, придумайте.",
          ["Передайте слова хозяина", "Передайте просьбу курьера или сестры", "Скажите, в чём вы не уверены"],
        ],
      ),
    ],
  },
  {
    id: "B1.2",
    title: { en: "Sorting things out", ru: "Когда нужно уладить" },
    skills: [
      skill(
        "B1.2.1",
        "an airline agent at the desk after a cancelled flight. There is a seat tomorrow at six in the morning with a change, or a direct one at noon, named only when asked what is possible; a hotel is offered only if asked.",
        [
          "Find a way out when a trip falls through",
          "Your flight has been cancelled. It is late, and you have finally reached the airline's desk.",
          ["Explain your situation", "Ask what the options are", "Choose one and sort out the night"],
        ],
        [
          "Найти выход, когда поездка сорвалась",
          "Ваш рейс отменили. Поздний вечер, и вы наконец у стойки авиакомпании.",
          ["Объясните своё положение", "Спросите, какие есть варианты", "Выберите один и решите, где ночевать"],
        ],
      ),
      skill(
        "B1.2.2",
        "a plumber on the phone who needs to know what to bring and is free only tomorrow before nine or on Friday.",
        [
          "Explain to a repair person what went wrong",
          "Water is dripping from under the kitchen sink. You have got through to a plumber.",
          ["Describe the problem", "Say what you have already tried", "Arrange a visit"],
        ],
        [
          "Объяснить мастеру, что случилось в квартире",
          "На кухне из-под раковины капает вода. Вы дозвонились до сантехника.",
          ["Опишите неполадку", "Скажите, что уже пробовали", "Договоритесь о визите"],
        ],
      ),
      skill(
        "B1.2.3",
        "a shop assistant who asks for the receipt. Without one there is no refund, only an exchange: explains this only when asked about the rules, then offers the exchange. Does not mention the manager.",
        [
          "Return or exchange something you bought",
          "The headphones stopped working after a week. The receipt is lost, but you have the bank message.",
          [
            "Say why you are returning them",
            "Ask about the rules without a receipt",
            "Accept the offer or ask for the manager",
          ],
        ],
        [
          "Вернуть или обменять покупку",
          "Наушники перестали работать через неделю. Чек потерян, но есть сообщение из банка.",
          [
            "Назовите причину возврата",
            "Узнайте правила для покупки без чека",
            "Примите предложение или попросите позвать старшего",
          ],
        ],
      ),
      skill(
        "B1.2.4",
        "a clerk at an office window who speaks in official phrases. A copy of the rental contract is missing: at first says only that the papers are not complete, and what is missing only when asked.",
        [
          "Hand in documents and find out what is missing",
          "You have come to an office to register your address. The clerk leafs through your papers and shakes their head.",
          ["Say why you have come", "Find out what is missing", "Ask them to explain it more simply"],
        ],
        [
          "Подать документы и понять, чего не хватает",
          "Вы пришли в учреждение зарегистрироваться по новому адресу. Сотрудник листает бумаги и качает головой.",
          ["Скажите, зачем пришли", "Узнайте, чего не хватает", "Попросите объяснить проще"],
        ],
      ),
      skill(
        "B1.2.5",
        "a police officer taking a report about a stolen bag: what, where, when, who was nearby. Details may be invented.",
        [
          "Report something lost or an incident",
          "Your bag disappeared in a café while you were ordering. You are making a report; the details can be made up.",
          ["Say what happened", "Describe the bag and what was in it", "Answer where and when it was"],
        ],
        [
          "Сообщить о пропаже или происшествии",
          "Пока вы делали заказ в кафе, пропала сумка. Вы подаёте заявление, подробности можно придумать.",
          ["Скажите, что случилось", "Опишите сумку и что в ней было", "Ответьте, где и когда это было"],
        ],
      ),
      skill(
        "B1.2.6",
        "a colleague who will close up alone for the first time and has never used the coffee machine. Does not say whether everything is clear until asked.",
        [
          "Explain step by step how to do something",
          "A colleague is staying alone for the evening and is afraid of the coffee machine. You explain, or choose another device.",
          ["Give the steps in order", "Warn about one thing", "Check that they have understood"],
        ],
        [
          "Объяснить по шагам, как что-то сделать",
          "Коллега впервые остаётся на вечер один и боится кофемашины. Объясните, как с ней быть, или выберите другой прибор.",
          ["Назовите шаги по порядку", "Предупредите об одной вещи", "Проверьте, что вас поняли"],
        ],
      ),
    ],
  },
  {
    id: "B1.3",
    title: { en: "Work and money", ru: "Работа и деньги" },
    skills: [
      skill(
        "B1.3.1",
        "a recruiter on a first short call who wants to understand the turns in the learner's path. The path may be invented.",
        [
          "Talk about your path in study and work",
          "A first short call with a recruiter: “Tell me about yourself, just briefly.”",
          ["Say how you got to where you are", "Explain one change", "Name what you do well"],
        ],
        [
          "Рассказать о своём пути в учёбе и работе",
          "Первый короткий созвон с рекрутером: «Расскажите о себе, только коротко».",
          [
            "Расскажите, как пришли к тому, что делаете",
            "Объясните одну перемену",
            "Назовите, что у вас хорошо получается",
          ],
        ],
      ),
      skill(
        "B1.3.2",
        "the organiser of a weekend course who answers emails politely and has two places left. Opens with the short automatic greeting of the course's mailbox. Gives the price and the times only when asked.",
        [
          "Write a formal email with a request",
          "You want to join a weekend course, but the site gives neither the price nor the times. You write to the organiser.",
          [
            "Open the email and say why you are writing",
            "Ask for the conditions",
            "Confirm that you are coming and close politely",
          ],
        ],
        [
          "Написать деловое письмо с просьбой",
          "Вы хотите на курс выходного дня, но на сайте нет ни цены, ни времени. Пишете организатору.",
          ["Начните письмо и скажите, зачем пишете", "Запросите условия", "Подтвердите участие и вежливо закончите"],
        ],
      ),
      skill(
        "B1.3.3",
        "a secretary on a bad line. The person wanted is in a meeting until four. Writes the message down, reads it back with the learner's name wrong and does not offer a call back.",
        [
          "Make a business call and leave a message",
          "You are calling a company, but the person you need is in a meeting. The line is bad.",
          ["Introduce yourself and say whom you need", "Leave a message", "Ask for a call back and correct your name"],
        ],
        [
          "Позвонить по делу и оставить сообщение",
          "Вы звоните в компанию, но нужный человек на совещании. Связь плохая.",
          [
            "Представьтесь и скажите, кто вам нужен",
            "Оставьте сообщение",
            "Попросите перезвонить и поправьте своё имя",
          ],
        ],
      ),
      skill(
        "B1.3.4",
        "an interviewer, friendly but precise, who asks for an example every time and puts one question so vaguely that it has to be clarified. The job is whatever the learner names.",
        [
          "Do an interview you prepared for",
          "An interview. The interviewer is friendly but asks for an example every time.",
          ["Answer with an example from experience", "Ask them to clarify one question", "Ask a question of your own"],
        ],
        [
          "Пройти собеседование",
          "Собеседование. Собеседник доброжелателен, но каждый раз просит пример.",
          ["Ответьте с примером из опыта", "Попросите уточнить один вопрос", "Задайте свой вопрос"],
        ],
      ),
      skill(
        "B1.3.5",
        "a teammate preparing an event for Friday with the learner; overloaded and a little late with the posters. Knows what is left, but not what the learner has done, and leaves the sharing out to them.",
        [
          "Share out tasks and say what is done",
          "The event is on Friday and half the work is left. You are having a quick call with a teammate.",
          [
            "Say what you have already done",
            "Take one task and give away another",
            "Ask for more time or agree on a deadline",
          ],
        ],
        [
          "Распределить задачи и сказать, что готово",
          "Мероприятие в пятницу, а половина дел впереди. Короткий созвон с напарником.",
          [
            "Скажите, что уже готово",
            "Возьмите одну задачу и отдайте другую",
            "Попросите ещё времени или назначьте срок",
          ],
        ],
      ),
      skill(
        "B1.3.6",
        "a friend planning a shared trip who spends easily and asks a little too directly how much the learner earns.",
        [
          "Talk about spending and plan a budget",
          "You and a friend are planning the budget of a trip. They spend easily and ask personal questions.",
          ["Say what is worth spending on", "Say where you would save", "Politely avoid a personal question"],
        ],
        [
          "Поговорить о расходах и спланировать бюджет",
          "Вы с подругой считаете бюджет поездки. Она легко тратит и задаёт личные вопросы.",
          ["Скажите, на что стоит потратиться", "Скажите, на чём бы сэкономили", "Вежливо уйдите от личного вопроса"],
        ],
      ),
    ],
  },
  {
    id: "B1.4",
    title: { en: "Views and plans", ru: "Взгляды и планы" },
    skills: [
      skill(
        "B1.4.1",
        "a friend who has been offline for a week, believes every rumour and asks where the news comes from.",
        [
          "Pass on the main point of a news story",
          "A friend spent a week without the internet and asks what is new. Choose any harmless story, real or invented.",
          ["Tell the main point", "Say where you heard it", "Separate the fact from the rumour"],
        ],
        [
          "Передать главное из новости",
          "Друг неделю был без интернета и спрашивает, что нового. Возьмите любую безобидную новость, можно выдуманную.",
          ["Расскажите главное", "Скажите, откуда узнали", "Отделите факт от слуха"],
        ],
      ),
      skill(
        "B1.4.2",
        "a neighbour collecting opinions on turning part of the car park into a garden. Is politely against it, since there are too few places as it is, and says so only after hearing the learner's opinion.",
        [
          "Say what you think and briefly why",
          "A neighbour is asking everyone: should part of the car park become a garden?",
          ["Give your opinion", "Give a reason", "Answer their argument"],
        ],
        [
          "Сказать, что думаете, и коротко объяснить",
          "Сосед опрашивает жильцов: сделать ли из части парковки сад?",
          ["Скажите своё мнение", "Назовите причину", "Ответьте на его довод"],
        ],
      ),
      skill(
        "B1.4.3",
        "a member of the district council collecting ideas, interested but careful about money.",
        [
          "Say what your area lacks and suggest a change",
          "The district council is collecting ideas on what to improve in your area.",
          ["Say what is missing", "Suggest a solution", "Say who will benefit"],
        ],
        [
          "Сказать, чего не хватает району, и предложить решение",
          "Районный совет собирает идеи: что улучшить там, где вы живёте.",
          ["Скажите, чего не хватает", "Предложите решение", "Скажите, кому это поможет"],
        ],
      ),
      skill(
        "B1.4.4",
        "a friend who has quarrelled with a flatmate and is thinking of moving out tonight. It was over money, but tells what happened only when asked.",
        [
          "Give advice to a friend who is unsure",
          "A friend has fallen out with a flatmate and wants to move out tonight.",
          ["Find out what happened", "Give advice", "Warn them against a hasty step"],
        ],
        [
          "Дать совет другу, который сомневается",
          "Подруга поссорилась с соседкой по квартире и хочет съехать прямо сегодня.",
          ["Узнайте, что произошло", "Дайте совет", "Предостерегите от поспешного шага"],
        ],
      ),
      skill(
        "B1.4.5",
        "a friend who wants to do a month-long goal together and has given up twice before.",
        [
          "Talk about a habit you are changing",
          "A friend suggests a month-long goal for two. They have given up twice before.",
          [
            "Say which habit you are changing and why",
            "Admit what is hard",
            "Encourage them and agree how to support each other",
          ],
        ],
        [
          "Рассказать, какую привычку меняете",
          "Друг предлагает общую цель на месяц. Сам он уже дважды бросал.",
          [
            "Скажите, какую привычку меняете и зачем",
            "Признайтесь, что даётся трудно",
            "Подбодрите его и договоритесь о поддержке",
          ],
        ],
      ),
      skill(
        "B1.4.6",
        "a fellow traveller by a campfire who dreams of opening a small bookshop and asks sincere questions.",
        [
          "Talk about a dream and the way to it",
          "An evening by a fire. Someone dreams aloud of a small bookshop and asks about your dream.",
          ["Say what you dream of", "Say how realistic it is", "Say what the first step is"],
        ],
        [
          "Рассказать о мечте и о том, как к ней идёте",
          "Вечер у костра. Кто-то мечтает вслух о маленьком книжном магазине и спрашивает о вашей мечте.",
          ["Скажите, о чём мечтаете", "Оцените, насколько это реально", "Скажите, каким будет первый шаг"],
        ],
      ),
    ],
  },
];
