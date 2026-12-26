import { type PathStage, skill } from "./types.js";

export const B2_STAGES: readonly PathStage[] = [
  {
    id: "B2.1",
    title: { en: "Telling it well", ru: "Рассказывать связно" },
    skills: [
      skill(
        "B2.1.1",
        "a friend on a long drive who asks for a story and wants to know what came before and what happened next.",
        [
          "Tell a story from your life",
          "A long drive and no radio signal. A friend asks: “Tell me something that really happened to you.”",
          ["Set the scene and begin", "Go back to what happened earlier", "Lead up to the ending"],
        ],
        [
          "Рассказать историю из своей жизни",
          "Долгая дорога, радио не ловит. Подруга просит: «Расскажи что-нибудь, что правда с тобой было».",
          ["Опишите обстановку и начните", "Вернитесь к тому, что было раньше", "Подведите к развязке"],
        ],
      ),
      skill(
        "B2.1.2",
        "a clerk at an airport's lost property office who must be sure before handing anything over and asks for a mark nobody else would know.",
        [
          "Describe a thing so that it is recognised",
          "You have lost a suitcase. The clerk has twenty just like it and needs a mark nobody else would know.",
          ["Name the main feature", "Compare it with something familiar", "Add a detail only you would know"],
        ],
        [
          "Описать вещь так, чтобы её узнали",
          "Вы потеряли чемодан. У сотрудника двадцать таких же, и ему нужна примета, которую знает только хозяин.",
          ["Назовите главную примету", "Сравните с чем-то известным", "Добавьте деталь, которую знаете только вы"],
        ],
      ),
      skill(
        "B2.1.3",
        "the host of a small podcast about decisions that changed a life, thoughtful, asks what would have happened otherwise.",
        [
          "Show how one decision changed the rest",
          "A small podcast talks about decisions that changed everything after them. You are the guest.",
          ["Name the turning point", "Link the cause and what came of it", "Say how you see that decision today"],
        ],
        [
          "Показать, как одно решение изменило остальное",
          "Маленький подкаст рассказывает о решениях, после которых всё пошло иначе. Вы в гостях.",
          ["Назовите поворотный момент", "Свяжите причину и следствие", "Скажите, как смотрите на это решение сегодня"],
        ],
      ),
      skill(
        "B2.1.4",
        "a friend who will stay in the learner's flat for a week and wonders why things there are done in such a complicated way.",
        [
          "Explain how something works",
          "A friend will live in your flat for a week. There is one thing there that only you know how to handle.",
          ["Give the order of the steps", "Warn about the tricky part", "Explain what a step is for"],
        ],
        [
          "Объяснить, как что-то устроено",
          "Подруга неделю поживёт в вашей квартире. Есть там одна вещь, с которой умеете обращаться только вы.",
          ["Назовите порядок шагов", "Предупредите о трудном месте", "Объясните, зачем нужен один из шагов"],
        ],
      ),
      skill(
        "B2.1.5",
        "a colleague who missed this morning's meeting and wants to know who said what, and in what tone.",
        [
          "Retell what someone else said",
          "A colleague missed a meeting where the boss was unusually polite. Invent who said what.",
          ["Say who said what", "Separate their words from your opinion", "Pass on the tone it was said in"],
        ],
        [
          "Пересказать, что сказал другой",
          "Коллега пропустил встречу, на которой начальник был подозрительно вежлив. Придумайте, кто что сказал.",
          [
            "Передайте, кто что сказал",
            "Отделите чужие слова от своего мнения",
            "Передайте, каким тоном это прозвучало",
          ],
        ],
      ),
      skill(
        "B2.1.6",
        "a friend who has two minutes and always asks 'so what is the point?'.",
        [
          "Sum up a long article or programme",
          "You have read or watched something long and interesting. Your friend has exactly two minutes.",
          [
            "Name the topic and the main idea",
            "Leave out the details, keep one example",
            "Separate the facts from the author's opinion",
          ],
        ],
        [
          "Кратко изложить длинную статью или передачу",
          "Вы прочли или посмотрели что-то длинное и интересное. У друга ровно две минуты.",
          [
            "Назовите тему и главную мысль",
            "Отбросьте лишнее, оставьте один пример",
            "Отделите факты от мнения автора",
          ],
        ],
      ),
    ],
  },
  {
    id: "B2.2",
    title: { en: "Getting things done", ru: "Решать дела" },
    skills: [
      skill(
        "B2.2.1",
        "a clinic receptionist, polite but vague. Moving a visit is possible only once and only by noon of the day before; says so only when asked precisely.",
        [
          "Make a polite request and clarify",
          "You need to move an appointment. The person at the desk is polite, but the answers are vague.",
          [
            "Start softly and explain the situation",
            "Ask to move the appointment",
            "Ask again when the answer is unclear",
          ],
        ],
        [
          "Вежливо попросить и уточнить",
          "Нужно перенести запись на приём. Администратор вежлив, но отвечает уклончиво.",
          ["Начните мягко и объясните ситуацию", "Попросите перенести запись", "Переспросите, когда ответ неясен"],
        ],
      ),
      skill(
        "B2.2.2",
        "a courier service on the phone, in a hurry, on a line that cuts out, with a message for the learner's flatmate: parcel number, a new time and the sender's surname. Says it all at once, with part of the number and most of the surname lost (“…”). Repeats the number when asked, and spells the surname out only when asked how it is written.",
        [
          "Take a message by phone",
          "Someone is calling for your flatmate, who is out. The caller is in a hurry and speaks fast.",
          ["Ask them to repeat what you missed", "Ask how the name is spelt", "Read back what you have written down"],
        ],
        [
          "Понять ответ по телефону и записать главное",
          "Звонят соседу по квартире, а его нет. Человек на линии спешит и говорит быстро.",
          [
            "Попросите повторить то, что не расслышали",
            "Уточните, как пишется фамилия",
            "Подтвердите то, что записали",
          ],
        ],
      ),
      skill(
        "B2.2.3",
        "an archivist who follows the rules. Opens with the short automatic greeting of the archive's mailbox. The deadline for requests passed last week: waits to see whether the learner says so. Exceptions exist for a good reason, mentioned only when asked for one.",
        [
          "Write a letter that gets an answer",
          "An archive holds a photo of your great-grandfather. The deadline for requests passed a week ago.",
          ["Say what you want in the first line", "Admit that the deadline has passed", "Ask for one specific step"],
        ],
        [
          "Написать письмо, на которое ответят",
          "В архиве хранится фотография вашего прадеда. Срок приёма заявок прошёл неделю назад.",
          ["Назовите цель в первой строке", "Признайте, что срок прошёл", "Попросите об одном конкретном шаге"],
        ],
      ),
      skill(
        "B2.2.4",
        "a support agent of a furniture shop who sees only that the table is late, not what was promised. First offers a 5% discount, then a real solution if the learner stays calm and firm.",
        [
          "Complain and get a solution",
          "The table was promised twice and never came. Support offers you a 5% discount.",
          ["Say what is wrong", "Remind them of what was promised", "Calmly demand a solution and a date"],
        ],
        [
          "Пожаловаться и добиться решения",
          "Стол обещали привезти уже дважды и не привезли. Поддержка предлагает скидку 5%.",
          ["Опишите, что не так", "Напомните об обещанном", "Спокойно потребуйте решения и срока"],
        ],
      ),
      skill(
        "B2.2.5",
        "a landlord who agrees the bathroom needs repairing but wants the learner to pay half and wait until spring. Gives way when given something in return, and leaves the summing up to the learner.",
        [
          "Agree on conditions and deadlines",
          "The bathroom needs repairing. The landlord is not against it, but offers to split the cost and wait until spring.",
          ["Suggest your conditions", "Give way on one point in return for another", "Sum up what you have agreed"],
        ],
        [
          "Договориться об условиях и сроках",
          "Ванной нужен ремонт. Хозяин не против, но предлагает разделить расходы и подождать до весны.",
          ["Предложите свои условия", "Уступите в одном в обмен на другое", "Закрепите, о чём договорились"],
        ],
      ),
      skill(
        "B2.2.6",
        "an interviewer who has noticed a gap of a year in the CV and a change of profession, asks directly but fairly, and once a little too personally. The CV may be invented.",
        [
          "Answer awkward questions about your experience",
          "Everything was going well until the interviewer put a finger on the empty year in your CV. The story may be made up.",
          [
            "Admit the fact without excuses",
            "Turn to what you learned",
            "Politely mark what you would rather not discuss",
          ],
        ],
        [
          "Ответить на неудобные вопросы об опыте",
          "Всё шло хорошо, пока собеседник не ткнул пальцем в пустой год в вашем резюме. Историю можно выдумать.",
          [
            "Признайте факт без оправданий",
            "Поверните к тому, чему научились",
            "Вежливо обозначьте, о чём говорить не хотите",
          ],
        ],
      ),
    ],
  },
  {
    id: "B2.3",
    title: { en: "Arguing and explaining", ru: "Спорить и объяснять" },
    skills: [
      skill(
        "B2.3.1",
        "a friend who is sure that remote work makes people lonely, open to good arguments.",
        [
          "Give an opinion and back it up",
          "A friend is sure that working from home makes people lonely. What do you say?",
          ["State your opinion", "Give an argument", "Support it with an example"],
        ],
        [
          "Высказать мнение и обосновать его",
          "Подруга уверена, что работа из дома делает людей одинокими. А вы?",
          ["Обозначьте своё мнение", "Приведите довод", "Подкрепите его примером"],
        ],
      ),
      skill(
        "B2.3.2",
        "one of two friends who cannot choose between a week by the sea and a week in the mountains; speaks for both and wants somebody to decide.",
        [
          "Compare options, for and against",
          "Friends cannot choose: a week by the sea or a week in the mountains. They ask you to decide.",
          ["Put the options side by side", "Say what they would give up with each", "Sum up and advise"],
        ],
        [
          "Сравнить варианты, назвать за и против",
          "Друзья не могут выбрать: неделя у моря или неделя в горах. Просят вас рассудить.",
          [
            "Поставьте варианты рядом",
            "Скажите, чем придётся пожертвовать в каждом случае",
            "Подведите итог и посоветуйте",
          ],
        ],
      ),
      skill(
        "B2.3.3",
        "a neighbour who wants to ban dogs from the courtyard after one bad morning; reasonable when taken seriously.",
        [
          "Disagree politely",
          "After one unlucky morning a neighbour wants to ban all dogs from the yard. You will go on living side by side.",
          ["Admit where they are right", "Object", "Suggest something else"],
        ],
        [
          "Вежливо не согласиться",
          "После одного неудачного утра сосед хочет запретить во дворе всех собак. А вам ещё жить рядом.",
          ["Признайте, в чём он прав", "Возразите", "Предложите другое"],
        ],
      ),
      skill(
        "B2.3.4",
        "a chatty neighbour just out of a house meeting, retelling who was for and against a new lift and mixing up names. Says that the vote ended differently from how it began, but not that one person changed their mind, until asked. The argument was really about who pays: lets this show in what people said, but never states it.",
        [
          "Follow an argument and see who thinks what",
          "You missed the house meeting about the new lift. A neighbour retells it, jumping from one person to another.",
          [
            "Check whose idea that was",
            "Find out who changed their mind and why",
            "Say what the argument was really about",
          ],
        ],
        [
          "Понять в споре, кто за что",
          "Вы пропустили собрание о новом лифте. Соседка пересказывает, перескакивая с одного на другого.",
          ["Уточните, чья это была мысль", "Узнайте, кто передумал и почему", "Скажите, о чём на самом деле спорили"],
        ],
      ),
      skill(
        "B2.3.5",
        "the building manager who hears complaints all day and listens only to those who bring a cause and a solution. Names neither.",
        [
          "Take a problem apart: causes, effects, a way out",
          "The bins in your yard are always overflowing. The manager listens only to those who bring a solution.",
          ["Name the problem and what it leads to", "Say what you think causes it", "Suggest a measure"],
        ],
        [
          "Разобрать проблему: причины, последствия, выход",
          "Во дворе вечно переполнены баки. Управляющий слушает только тех, кто приходит с решением.",
          ["Назовите проблему и к чему она ведёт", "Назовите возможную причину", "Предложите меру"],
        ],
      ),
      skill(
        "B2.3.6",
        "a friend in the middle of a quarrel with another friend, Sam, over who should have booked the tickets. Tells their own side and, crossly, what Sam says. Both still want to go, which comes out only when asked.",
        [
          "Help people come to an agreement",
          "Two of your friends have quarrelled over tickets nobody booked. One of them is writing to you now.",
          ["Retell both sides neutrally", "Find what they agree on", "Suggest the next step"],
        ],
        [
          "Помочь людям договориться",
          "Двое ваших друзей поссорились из-за билетов, которые никто не купил. Один из них сейчас пишет вам.",
          ["Перескажите обе стороны без оценки", "Найдите, в чём они согласны", "Предложите следующий шаг"],
        ],
      ),
    ],
  },
  {
    id: "B2.4",
    title: { en: "Speaking freely", ru: "Говорить свободно" },
    skills: [
      skill(
        "B2.4.1",
        "a fellow passenger who jumps from topic to topic, answers briefly if not asked anything and once asks something that takes a moment to think about.",
        [
          "Keep a conversation going and steer it back",
          "A fellow passenger is pleasant but jumps from one topic to another. The two of you still have an hour to go.",
          ["Pick up their topic", "Win a moment to think", "Bring the conversation back"],
        ],
        [
          "Поддержать беседу и вернуть её к теме",
          "Попутчик приятный, но скачет с темы на тему. Ехать вам ещё час.",
          ["Подхватите его тему", "Выиграйте время, чтобы подумать", "Верните разговор назад"],
        ],
      ),
      skill(
        "B2.4.2",
        "a close friend who says 'I'm fine' but is hurt that their birthday was forgotten.",
        [
          "Talk about feelings and shades of them",
          "A close friend writes “I'm fine”. But yesterday was their birthday, and you forgot.",
          ["Name what you feel yourself", "Say it again, stronger or softer", "Respond to theirs"],
        ],
        [
          "Говорить о чувствах и оттенках",
          "Близкая подруга пишет: «Всё нормально». Но вчера был её день рождения, а вы о нём забыли.",
          ["Назовите, что чувствуете сами", "Скажите то же сильнее или мягче", "Отзовитесь на её чувство"],
        ],
      ),
      skill(
        "B2.4.3",
        "a friend who went on the same failed trip and enjoys imagining how it could have gone.",
        [
          "Talk about what might have been",
          "You and a friend are remembering a trip that failed completely. What if you had done it differently?",
          ["Suppose how it could have gone", "Carry on their supposition", "Come back to how it really is"],
        ],
        [
          "Рассуждать о том, что было бы",
          "Вы с другом вспоминаете поездку, которая провалилась целиком. А если бы вы поступили иначе?",
          [
            "Предположите, как всё могло сложиться",
            "Продолжите его предположение",
            "Вернитесь к тому, как есть на самом деле",
          ],
        ],
      ),
      skill(
        "B2.4.4",
        "a friend who writes in lively spoken language, with everyday idioms and half-finished phrases, about a plan for the weekend. Explains a word only when asked, and wants the plan passed on to a third friend.",
        [
          "Understand fast everyday speech and pass it on",
          "A friend writes the way they speak: fast, in idioms, without finishing phrases. It is about the weekend.",
          ["Ask about a word you do not know", "Check your guess", "Sum up what you agreed, for a third friend"],
        ],
        [
          "Понять живую речь и передать суть",
          "Друг пишет так, как говорит: быстро, поговорками и не заканчивая фраз. Речь о выходных.",
          ["Спросите о незнакомом слове", "Проверьте свою догадку", "Изложите суть для третьего друга"],
        ],
      ),
      skill(
        "B2.4.5",
        "a friend from another country who took 'come round for tea sometime' as a real invitation and feels fooled. Says that they came and nobody was in, but not what they had thought.",
        [
          "Clear up a cultural misunderstanding",
          "You said “Drop in for tea some time”. A friend from another country came the next day, and you were out.",
          ["Suppose how they understood it", "Explain your side", "Suggest how to understand it next time"],
        ],
        [
          "Сгладить культурное недоразумение",
          "Вы сказали: «Заходи как-нибудь на чай». Знакомый из другой страны пришёл назавтра, а вас не было.",
          ["Предположите, как он это понял", "Объясните свою сторону", "Предложите, как понимать это впредь"],
        ],
      ),
      skill(
        "B2.4.6",
        "a listener at a club evening where people talk about their hobby. Gives the learner the floor, and asks one easy and one tricky question only after hearing them out.",
        [
          "Give a short talk and take questions",
          "A club evening: everyone talks about their hobby for a few minutes. You have the floor.",
          [
            "Say what you will talk about and in what order",
            "Move on to the next part",
            "Answer a question you have no exact answer to",
          ],
        ],
        [
          "Выступить с коротким сообщением",
          "Вечер в клубе: каждый несколько минут рассказывает о своём увлечении. Слово вам.",
          [
            "Скажите, о чём и в каком порядке расскажете",
            "Перейдите к следующей части",
            "Ответьте на вопрос, на который нет точного ответа",
          ],
        ],
      ),
    ],
  },
];
