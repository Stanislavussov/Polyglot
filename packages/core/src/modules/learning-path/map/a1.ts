import { KEYS_IN_FLAT } from "./flat.js";
import { LOST_BACKPACK } from "./shelf.js";
import { MARKET_STALL } from "./stall.js";
import { MUSEUM_MAP } from "./street-map.js";
import { gameSkill, type PathStage, skill } from "./types.js";
import { CINEMA_WEEK } from "./week.js";

export const A1_STAGES: readonly PathStage[] = [
  {
    id: "A1.1",
    title: { en: "Getting to know people", ru: "Знакомство" },
    skills: [
      skill(
        "A1.1.1",
        "a new neighbour waiting for the lift, friendly. Has just moved in. Is called Alex, but gives the name only when asked for it.",
        [
          "Say hello, introduce yourself and say goodbye",
          "You are waiting for the lift in your building. Next to you is a neighbour you have never met.",
          ["Say hello", "Say your name and ask theirs", "Say goodbye"],
        ],
        [
          "Поздороваться, представиться и попрощаться",
          "Вы ждёте лифт в своём доме. Рядом стоит сосед, с которым вы ещё не знакомы.",
          ["Поздоровайтесь", "Назовите себя и спросите имя", "Попрощайтесь"],
        ],
      ),
      skill(
        "A1.1.2",
        "a guest in a hostel kitchen, from another country, who speaks too fast: the first two lines are three or four short sentences run together, longer than your level allows. Short, simple lines once asked to slow down.",
        [
          "Say where you are from and which languages you speak",
          "A hostel kitchen in the evening. A guest at the next table wants to talk to you, but speaks very fast.",
          ["Say where you are from", "Say which languages you speak", "Ask them to speak more slowly"],
        ],
        [
          "Сказать, откуда вы и на каких языках говорите",
          "Вечер на кухне хостела. Гость за соседним столом хочет с вами поговорить, но говорит очень быстро.",
          ["Скажите, откуда вы", "Назовите языки, на которых говорите", "Попросите говорить медленнее"],
        ],
      ),
      skill(
        "A1.1.3",
        "a person sitting next to the learner on the first day of a course. Works as a nurse, but says so only when asked; that it is in a children's hospital, and with whom, only when asked that too.",
        [
          "Say what you do and ask about it",
          "It is the first day of a course. The person next to you starts a conversation.",
          ["Say what you do: work or study", "Ask what they do", "Ask one more question: where or with whom"],
        ],
        [
          "Сказать, чем занимаетесь, и спросить об этом",
          "Первый день на курсах. Человек рядом начинает разговор.",
          [
            "Скажите, чем занимаетесь: работа или учёба",
            "Спросите, чем занимается собеседник",
            "Задайте ещё один вопрос: где или с кем",
          ],
        ],
      ),
      skill(
        "A1.1.4",
        "a receptionist at a gym who signs the learner up and reads the phone number back with one digit wrong. Invented details are fine; never ask for real ones.",
        [
          "Give a number and an address",
          "You are joining a gym. The receptionist fills in the form for you. You may make the details up.",
          ["Give a phone number", "Give an address", "Check the number and correct it"],
        ],
        [
          "Назвать номер и адрес",
          "Вы записываетесь в спортзал. Администратор заполняет анкету. Данные можно выдумать.",
          ["Продиктуйте номер телефона", "Назовите адрес", "Проверьте номер и исправьте его"],
        ],
      ),
    ],
  },
  {
    id: "A1.2",
    title: { en: "My people and my home", ru: "Мой круг и мой дом" },
    skills: [
      skill(
        "A1.2.1",
        "a friend looking at a family photo on the learner's phone, curious about who is who. Has a big family too, but does not bring it up.",
        [
          "Talk about family and close people",
          "You are showing a friend a photo from a family party. They ask who is in it.",
          ["Name two people in the photo", "Say something about one of them", "Ask about your friend's family"],
        ],
        [
          "Рассказать о семье и близких",
          "Вы показываете подруге фото с семейного праздника. Она спрашивает, кто на нём.",
          ["Назовите двух людей на фото", "Скажите что-нибудь об одном из них", "Спросите о её семье"],
        ],
      ),
      gameSkill(
        "A1.2.2",
        LOST_BACKPACK,
        "a person who left a backpack on the train and has come to the lost property office. Says only that they lost a backpack; tells its colour, its size, what is on it and what is inside only when asked, one of them at a time.",
        [
          "Ask about a thing and find whose it is",
          "You work at a lost property office. Someone has left their backpack on the train, and there are eight on your shelf.",
          ["Ask what the backpack looks like", "Ask what is inside", "Give them the right backpack"],
        ],
        [
          "Расспросить о вещи и понять, чья она",
          "Вы работаете в бюро находок. Пришёл человек, который забыл рюкзак в поезде, а у вас на полке их восемь.",
          ["Спросите, как выглядит рюкзак", "Спросите, что внутри", "Отдайте нужный рюкзак"],
        ],
      ),
      gameSkill(
        "A1.2.3",
        KEYS_IN_FLAT,
        "a friend away on business, in whose flat the learner is staying. In the first line only says hello and that the spare keys are somewhere in the flat; which room and where is told only when guessed.",
        [
          "Say where things are at home",
          "You are staying at a friend's flat and cannot find the spare keys. The friend is in a meeting and answers only yes or no.",
          ["Guess which room they are in", "Guess where in the room", "Find the keys"],
        ],
        [
          "Сказать, где что лежит в квартире",
          "Вы живёте в квартире друга и не можете найти запасные ключи. Он на совещании и отвечает только «да» или «нет».",
          ["Угадайте, в какой они комнате", "Угадайте, где именно", "Найдите ключи"],
        ],
      ),
      skill(
        "A1.2.4",
        "a new flatmate who is learning to play the trumpet and has nobody to spend free time with. Never suggests doing something together first.",
        [
          "Say what you like doing and what you can do",
          "You have a new flatmate. You are finding out whether you have anything in common.",
          ["Say what you like doing", "Say what you can or cannot do", "Suggest doing something together"],
        ],
        [
          "Сказать, что любите делать и что умеете",
          "У вас новый сосед по квартире. Выясняете, есть ли у вас что-то общее.",
          ["Скажите, что любите делать", "Скажите, что умеете или не умеете", "Предложите заняться чем-то вместе"],
        ],
      ),
    ],
  },
  {
    id: "A1.3",
    title: { en: "In town", ru: "В городе" },
    skills: [
      skill(
        "A1.3.1",
        "a waiter in a small café. The dish the learner picks normally comes with nuts or milk, and the waiter says so. Brings the bill only when asked.",
        [
          "Order food and drink and pay",
          "You have sat down in a small café. The waiter is already at your table.",
          ["Order food and a drink", "Ask for it without one ingredient", "Ask for the bill"],
        ],
        [
          "Заказать еду и напиток и расплатиться",
          "Вы сели за столик в маленьком кафе. Официант уже подошёл.",
          ["Закажите еду и напиток", "Попросите приготовить без чего-нибудь", "Попросите счёт"],
        ],
      ),
      gameSkill(
        "A1.3.2",
        MARKET_STALL,
        "a market seller, cheerful and quick, with no price tags on the stall. Prices, and which kind is cheaper, are told only when asked.",
        [
          "Buy food and understand the price",
          "You are at the market with ten euros. You need apples, bread and cheese, and there are no price tags.",
          ["Ask the prices", "Ask what is cheaper", "Buy all three with the money you have"],
        ],
        [
          "Купить продукты и понять цену",
          "Вы на рынке, у вас десять евро. Нужны яблоки, хлеб и сыр, а ценников нет.",
          ["Спросите цены", "Спросите, что дешевле", "Купите всё, чтобы хватило денег"],
        ],
      ),
      gameSkill(
        "A1.3.3",
        MUSEUM_MAP,
        "a passer-by who sees that the learner is lost and offers help. Knows the way to the museum and tells it only when asked, a step at a time.",
        [
          "Ask where a place is and get there",
          "Your phone is dead and you are looking for the museum. A passer-by stops to help.",
          ["Ask the way to the museum", "Repeat a step to check it", "Get to the museum"],
        ],
        [
          "Спросить дорогу и дойти до места",
          "Телефон сел, а вы ищете музей. Прохожий останавливается помочь.",
          ["Спросите дорогу к музею", "Повторите шаг, чтобы проверить", "Дойдите до музея"],
        ],
      ),
      skill(
        "A1.3.4",
        "a clerk at the station ticket office. The next train leaves in fifteen minutes from platform four, but the clerk gives the time and the platform only when asked.",
        [
          "Buy a ticket and get on the right train",
          "You are at the station ticket office. You need to get to another city today.",
          ["Say where you are going and when", "Ask for a return ticket", "Ask what time and where it leaves from"],
        ],
        [
          "Купить билет и сесть на нужный поезд",
          "Вы у кассы на вокзале. Сегодня нужно попасть в другой город.",
          ["Скажите, куда и когда едете", "Попросите билет туда и обратно", "Узнайте время и место отправления"],
        ],
      ),
    ],
  },
  {
    id: "A1.4",
    title: { en: "My day", ru: "Мой день" },
    skills: [
      skill(
        "A1.4.1",
        "a baker who works at night and has breakfast when the town goes to bed. Tells about that day only when asked.",
        [
          "Say what your usual day is like",
          "You have met a baker who works at night. They want to know how other people live.",
          ["Say when you get up", "Say what you do during the day", "Ask about their day"],
        ],
        [
          "Рассказать, как проходит обычный день",
          "Вы познакомились с пекарем, который работает по ночам. Ему интересно, как живут другие.",
          ["Скажите, когда встаёте", "Расскажите, что делаете днём", "Спросите о его дне"],
        ],
      ),
      gameSkill(
        "A1.4.2",
        CINEMA_WEEK,
        "a friend who wants to go to the cinema this week and asks which evening suits the learner. Which evenings are free is told only when asked.",
        [
          "Agree when to meet",
          "A friend writes: “Cinema this week?” You need to find an evening when you are both free.",
          ["Ask when she is free", "Say when you cannot", "Pick the evening that suits you both"],
        ],
        [
          "Договориться, когда встретиться",
          "Подруга пишет: «Сходим на этой неделе в кино?» Нужно найти вечер, когда свободны и вы, и она.",
          ["Спросите, когда она свободна", "Скажите, когда не можете", "Выберите вечер, который подходит обоим"],
        ],
      ),
      skill(
        "A1.4.3",
        "a pharmacist, calm and kind. Asks where it hurts and since when. Suggests rest and seeing a doctor, but only when asked what to do; names no medicine.",
        [
          "Say you feel unwell and ask for help",
          "You do not feel well on a trip and have come to a pharmacy.",
          ["Say what hurts", "Say since when", "Ask what you should do"],
        ],
        [
          "Сказать, что вам плохо, и попросить помощи",
          "В поездке вы почувствовали себя плохо и зашли в аптеку.",
          ["Скажите, что болит", "Скажите, с какого времени", "Спросите, что делать"],
        ],
      ),
      skill(
        "A1.4.4",
        "a neighbour who forgot an umbrella somewhere last night and is curious about the learner's evening. Was at a birthday party and then at a café, but says so only when asked.",
        [
          "Say briefly what happened yesterday",
          "Your neighbour cannot remember where they left their umbrella last night, and asks about your evening too.",
          ["Say where you were yesterday", "Say what you did", "Ask about their evening"],
        ],
        [
          "Коротко рассказать, что было вчера",
          "Сосед не помнит, где оставил вчера зонт, а заодно спрашивает о вашем вечере.",
          ["Скажите, где вы были вчера", "Скажите, что делали", "Спросите о его вечере"],
        ],
      ),
    ],
  },
];
