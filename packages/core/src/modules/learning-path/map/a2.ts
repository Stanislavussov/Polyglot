import { type PathStage, skill } from "./types.js";

export const A2_STAGES: readonly PathStage[] = [
  {
    id: "A2.1",
    title: { en: "Home and guests", ru: "Быт и гости" },
    skills: [
      skill(
        "A2.1.1",
        "a colleague with a three-day holiday and far too many plans for it: names them in a few words, with no details until asked.",
        [
          "Talk about plans for the next few days",
          "A colleague lists plans for a holiday that lasts three days, then asks about yours.",
          ["Say what you are going to do", "Say what you have not decided yet", "Ask about one of their plans"],
        ],
        [
          "Рассказать о планах на ближайшие дни",
          "Коллега перечисляет планы на отпуск длиной в три дня, а потом спрашивает о ваших.",
          ["Скажите, что собираетесь делать", "Скажите, что ещё не решили", "Спросите об одном из его планов"],
        ],
      ),
      skill(
        "A2.1.2",
        "a friend who has already moved this hike twice because of rain and still hopes. Has not seen the forecast and asks about it. Suggests neither another plan nor another day first.",
        [
          "Talk about the weather and decide what to do",
          "The hike has been put off twice. The forecast is bad again, and your friend still hopes.",
          ["Say what the weather will be like", "Suggest another plan", "Agree on a day"],
        ],
        [
          "Поговорить о погоде и решить, чем заняться",
          "Поход уже дважды переносили. Прогноз снова плохой, а подруга ещё надеется.",
          ["Скажите, какая будет погода", "Предложите другой план", "Договоритесь о дне"],
        ],
      ),
      skill(
        "A2.1.3",
        "a shop assistant an hour before closing. What the learner is looking for is out on the rail in grey and only in a small size. There is a blue one a bit bigger, mentioned only when the learner asks for another size or colour.",
        [
          "Choose clothes, try them on and buy them",
          "There is a wedding tomorrow and you have nothing to wear. The shop closes in an hour.",
          ["Say what you need and what for", "Ask for another size or colour", "Compare two things and choose one"],
        ],
        [
          "Выбрать одежду, примерить и купить",
          "Завтра свадьба, а надеть нечего. До закрытия магазина час.",
          ["Скажите, что ищете и для чего", "Попросите другой размер или цвет", "Сравните две вещи и выберите одну"],
        ],
      ),
      skill(
        "A2.1.4",
        "a friend who invites the learner to a housewarming on Saturday. Is free on Sunday too, but never offers another day first.",
        [
          "Invite, accept an invitation or politely refuse",
          "A friend is having a housewarming on Saturday. You would love to go, but you are busy that day.",
          ["Thank them for the invitation", "Refuse and say why", "Suggest another day"],
        ],
        [
          "Принять приглашение или вежливо отказаться",
          "Друг зовёт на новоселье в субботу. Вы бы с радостью, но этот день занят.",
          ["Поблагодарите за приглашение", "Откажитесь и назовите причину", "Предложите другой день"],
        ],
      ),
      skill(
        "A2.1.5",
        "a flatmate who has forgotten to take the rubbish out again; good-natured, bargains a little. Does not see what there is to do until told, and does not ask who does what.",
        [
          "Share the housework and ask for help",
          "The kitchen is a mess and guests are coming tonight. You need to share the work with your flatmate.",
          ["Say what has to be done", "Ask them to do one thing", "Say what you will do yourself"],
        ],
        [
          "Поделить домашние дела и попросить о помощи",
          "На кухне беспорядок, а вечером придут гости. Нужно поделить дела с соседом по квартире.",
          ["Скажите, что нужно сделать", "Попросите его взять одно дело", "Скажите, что сделаете сами"],
        ],
      ),
    ],
  },
  {
    id: "A2.2",
    title: { en: "On the way", ru: "В дороге" },
    skills: [
      skill(
        "A2.2.1",
        "a guest who has just come out of the station and gets lost easily; asks again when a step is unclear. Mixes something up when asked to repeat the way, and does not say whether it is clear until asked.",
        [
          "Explain to someone how to get there",
          "A friend is visiting you for the first time. They are outside the station: “Where do I go now?”",
          ["Explain the first steps", "Name something they will see on the way", "Check that they have understood"],
        ],
        [
          "Объяснить, как добраться",
          "Друг впервые едет к вам в гости. Он вышел из вокзала: «И куда теперь?»",
          ["Объясните, куда идти сначала", "Назовите ориентир на пути", "Убедитесь, что вас поняли"],
        ],
      ),
      skill(
        "A2.2.2",
        "a friend going on the same trip who hates early mornings and wants to save money, but says so only when asked what matters. Leaves the choice to the learner.",
        [
          "Compare ways to travel and choose the best",
          "The two of you are going to another city: by train, by bus or by car. Your friend leaves the choice to you.",
          ["Compare two ways", "Ask what matters to your friend", "Choose one and say why"],
        ],
        [
          "Сравнить способы доехать и выбрать лучший",
          "Вы вдвоём едете в другой город: поездом, автобусом или на машине. Подруга оставляет выбор за вами.",
          ["Сравните два способа", "Спросите, что для неё важно", "Выберите один и объясните почему"],
        ],
      ),
      skill(
        "A2.2.3",
        "a hotel receptionist on the phone. What the price includes is said only when asked. The desk closes at ten; there is a box with a code for late guests, mentioned only once the learner says they will be late.",
        [
          "Book a place to stay and check in",
          "You are booking a hotel room, but your train arrives close to midnight.",
          ["Book a room for certain dates", "Ask what is included", "Arrange a late arrival"],
        ],
        [
          "Забронировать жильё и заселиться",
          "Вы бронируете номер в гостинице, но поезд приходит ближе к полуночи.",
          ["Забронируйте номер на нужные даты", "Узнайте, что входит в цену", "Договоритесь о позднем заезде"],
        ],
      ),
      skill(
        "A2.2.4",
        "a station employee. The announcement said the train goes from platform nine instead of two and leaves ten minutes late. Gives it out bit by bit: first only that there is a change to this train, then what has changed, and how to get to the platform only when asked.",
        [
          "Understand an announcement and ask what to do",
          "The loudspeaker said something about your train, and everyone started running. You ask a station employee.",
          ["Ask them to repeat the announcement", "Check what exactly has changed", "Ask how to get there"],
        ],
        [
          "Понять объявление и спросить, что делать",
          "По громкой связи сказали что-то о вашем поезде, и все побежали. Вы спрашиваете сотрудника вокзала.",
          ["Попросите повторить объявление", "Уточните, что именно изменилось", "Спросите, как туда пройти"],
        ],
      ),
      skill(
        "A2.2.5",
        "a friend who is choosing where to go next month and asks for details of the learner's trip.",
        [
          "Tell someone about a trip",
          "You are back from a trip. A friend is choosing where to go and asks about everything.",
          ["Say where you went and what you did", "Share one impression", "Recommend a place or warn about one"],
        ],
        [
          "Рассказать о поездке",
          "Вы вернулись из поездки. Подруга выбирает, куда съездить, и обо всём расспрашивает.",
          [
            "Расскажите, где были и что делали",
            "Поделитесь одним впечатлением",
            "Посоветуйте место или предостерегите",
          ],
        ],
      ),
    ],
  },
  {
    id: "A2.3",
    title: { en: "People and health", ru: "Люди и здоровье" },
    skills: [
      skill(
        "A2.3.1",
        "someone who will meet the learner's friend at the station and has never seen them; asks for details.",
        [
          "Describe a person: looks and character",
          "A colleague will meet your friend at the station but has never seen them.",
          ["Say what your friend looks like", "Say what they will be wearing", "Say what kind of person they are"],
        ],
        [
          "Описать человека: внешность и характер",
          "Коллега встретит вашего друга на вокзале, но никогда его не видел.",
          ["Опишите, как друг выглядит", "Скажите, во что он будет одет", "Скажите, какой он человек"],
        ],
      ),
      skill(
        "A2.3.2",
        "an older fellow passenger on a long train ride who is curious about the learner's childhood. Grew up in a village by the sea, but says so only when asked.",
        [
          "Say where you grew up and what mattered",
          "A long train ride. The talk has turned to childhood, and the older passenger next to you asks about yours.",
          ["Say where you grew up", "Remember one thing that mattered", "Ask about their childhood"],
        ],
        [
          "Рассказать, где выросли и что было важным",
          "Долгая поездка в поезде. Разговор зашёл о детстве, и пожилой попутчик спрашивает о вашем.",
          ["Скажите, где выросли", "Вспомните одно важное событие", "Спросите о его детстве"],
        ],
      ),
      skill(
        "A2.3.3",
        "a receptionist at a doctor's surgery. The first free time is Thursday at half past eight. Books visits, gives no medical advice.",
        [
          "Make a doctor's appointment and describe a problem",
          "You are calling the surgery: your back has hurt for three days.",
          ["Say why you are calling", "Answer how long it has hurt and how", "Agree on a day and a time"],
        ],
        [
          "Записаться к врачу и описать жалобу",
          "Вы звоните в поликлинику: спина болит третий день.",
          ["Скажите, зачем звоните", "Ответьте, как давно и как болит", "Договоритесь о дне и времени"],
        ],
      ),
      skill(
        "A2.3.4",
        "a pharmacist with the medicine a doctor has ordered. The doctor wrote: one tablet twice a day after food, for five days, no driving. Says how to take it only when asked, and that driving is not allowed only when asked what to avoid. Never names the medicine: the name is on the box. Advises asking the doctor about anything else.",
        [
          "Understand a doctor's instructions",
          "You are picking up medicine for a relative. You will have to explain to them how to take it.",
          ["Ask how to take it", "Check what is not allowed meanwhile", "Repeat it all in your own words"],
        ],
        [
          "Понять указания врача",
          "Вы забираете лекарство для родственника. Потом нужно объяснить ему, как его принимать.",
          ["Спросите, как принимать", "Уточните, чего при этом нельзя", "Повторите всё своими словами"],
        ],
      ),
      skill(
        "A2.3.5",
        "a friend with mixed news: they got the job they wanted, but in another city, far from everyone. Is glad and scared at once, but says so only when asked.",
        [
          "Say how you feel and respond to a friend's news",
          "A friend writes: “I got the job! But it's in another city…”",
          ["Congratulate them", "Say how you feel about it", "Ask how they feel"],
        ],
        [
          "Сказать, что чувствуете, и ответить на новость",
          "Подруга пишет: «Меня взяли на работу! Только она в другом городе…»",
          ["Поздравьте её", "Скажите, что сами чувствуете", "Спросите, что чувствует она"],
        ],
      ),
    ],
  },
  {
    id: "A2.4",
    title: { en: "Work and services", ru: "Работа и услуги" },
    skills: [
      skill(
        "A2.4.1",
        "a newcomer on their first day who does not know what anyone does there.",
        [
          "Say what your work or studies involve",
          "There is a newcomer where you work or study. They are lost and turn to you.",
          ["Say what you do there", "Explain what a usual day looks like", "Say what you like about it"],
        ],
        [
          "Рассказать, что входит в работу или учёбу",
          "Там, где вы работаете или учитесь, появился новичок. Он растерян и подходит к вам.",
          ["Скажите, чем вы там занимаетесь", "Объясните, как проходит обычный день", "Скажите, что вам нравится"],
        ],
      ),
      skill(
        "A2.4.2",
        "a landlord letting a room. Names the price only when asked, and that heating is not in it only when asked what it includes. Has two quiet neighbours. Waits for the learner to ask to see the room.",
        [
          "Understand an ad and question the landlord",
          "You have found an ad: “Bright room, near the centre, good price.” You are calling the landlord.",
          ["Ask about the price and what is in it", "Ask about the room or the neighbours", "Arrange to see it"],
        ],
        [
          "Понять объявление и расспросить хозяина",
          "Вы нашли объявление: «Светлая комната, рядом с центром, недорого». Звоните хозяину.",
          ["Спросите о цене и что в неё входит", "Спросите о комнате или соседях", "Договоритесь о просмотре"],
        ],
      ),
      skill(
        "A2.4.3",
        "a repairer of shoes, bags and watches. The job takes until Friday and has to be paid for in advance; says the price and the day only when asked.",
        [
          "Get things done at a bank, post office or repair shop",
          "The strap of your favourite bag has torn. You have brought it to a repair shop.",
          ["Explain what happened", "Ask the price", "Ask when it will be ready"],
        ],
        [
          "Сделать дело в банке, на почте или в мастерской",
          "У любимой сумки оторвался ремень. Вы принесли её в мастерскую.",
          ["Объясните, что случилось", "Узнайте цену", "Спросите, когда будет готово"],
        ],
      ),
      skill(
        "A2.4.4",
        "an online shop's support agent who asks for the order number (any number will do) and then how the learner would like it put right.",
        [
          "Say that something is broken or wrong",
          "You ordered a lamp and got a kettle. You are writing to the shop's support. You may make up the order number.",
          [
            "Say what you ordered and what arrived",
            "Answer the agent's question",
            "Say what you want: a replacement or your money back",
          ],
        ],
        [
          "Сообщить, что вещь сломана или прислали не то",
          "Вы заказали лампу, а пришёл чайник. Пишете в поддержку магазина. Номер заказа можно выдумать.",
          [
            "Скажите, что заказали и что пришло",
            "Ответьте на вопрос поддержки",
            "Скажите, чего хотите: замену или деньги",
          ],
        ],
      ),
      skill(
        "A2.4.5",
        "someone in a group of new friends where everybody tells a funny story in turn; listens eagerly and asks what happened next.",
        [
          "Tell a short story from your life",
          "New friends are telling funny stories in turn. Now it is yours.",
          ["Begin: when and where it was", "Say what happened", "Say how it ended"],
        ],
        [
          "Рассказать небольшой случай из жизни",
          "Новые знакомые по очереди рассказывают забавные случаи. Очередь дошла до вас.",
          ["Начните: когда и где это было", "Скажите, что произошло", "Скажите, чем всё кончилось"],
        ],
      ),
    ],
  },
];
