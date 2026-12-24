import { NICKNAME_MAX, NICKNAME_MIN } from "./rules.js";

/**
 * Ready nicknames in every interface language: a word pair ("Fluffy Bagel"), or the plain thing.
 *
 * Where adjectives agree with nouns, every noun is masculine, so any pair is grammatical. Every word is kind: a name
 * is given to a person at random.
 */
interface NicknameWords {
  /** Romance languages put the quality after the thing. */
  nounFirst?: true;
  qualities: string;
  things: string;
}

const WORDS: Record<string, NicknameWords> = {
  en: {
    qualities:
      "Fluffy Cosmic Merry Brave Sunny Sleepy Speedy Cheeky Lucky Happy Jolly Clever Curious Golden Minty Bouncy Cozy Dreamy Fancy Gentle Humble Magic Mighty Nimble Peppy Quiet Royal Shiny Snappy Sparkly Spicy Starry Swift Velvet Warm Wise Witty Zesty Breezy Crispy",
    things:
      "Bagel Muffin Waffle Pretzel Cookie Biscuit Noodle Pancake Dumpling Pickle Pumpkin Peanut Walnut Mango Lemon Kiwi Panda Otter Badger Hedgehog Penguin Puffin Falcon Fox Lynx Moose Koala Llama Rabbit Raccoon Hamster Beaver Dolphin Turtle Gecko Sparrow Owl Comet Rocket Pebble Button Teapot Marble Pixel Wizard Pirate Captain Acorn Cactus Clover",
  },
  ru: {
    qualities:
      "Пушистый Весёлый Храбрый Сонный Шустрый Хитрый Бодрый Мудрый Добрый Тихий Звёздный Лунный Солнечный Мятный Лимонный Медовый Ванильный Сырный Бархатный Золотой Морской Лесной Снежный Тёплый Ловкий Смелый Важный Скромный Задорный Озорной Уютный Быстрый Яркий Шумный Верный Мягкий Волшебный Полосатый Румяный Хрустящий",
    things:
      "Бублик Пончик Кексик Пирожок Крендель Сухарик Вареник Пельмень Рогалик Батон Пряник Зефир Сырник Блинчик Огурчик Арбуз Лимон Кокос Орешек Персик Ёжик Енот Барсук Равлик Бобёр Лисёнок Котик Щенок Пингвин Тюлень Дельфин Филин Воробей Снегирь Совёнок Медвежонок Кролик Тигрёнок Жираф Краб Кактус Фонарик Чайник Колобок Пират Капитан Волшебник Космонавт Метеор Кораблик",
  },
  uk: {
    qualities:
      "Пухнастий Веселий Хоробрий Сонний Прудкий Хитрий Бадьорий Мудрий Добрий Тихий Зоряний Місячний Сонячний Ягідний Лимонний Медовий Ванільний Сирний Оксамитовий Золотий Морський Лісовий Сніжний Теплий Спритний Сміливий Поважний Скромний Завзятий Грайливий Затишний Швидкий Яскравий Гучний Вірний Ніжний Чарівний Смугастий Рожевий Хрусткий",
    things:
      "Бублик Пончик Кексик Пиріжок Крендель Сухарик Вареник Рогалик Батон Пряник Зефір Сирник Млинчик Огірочок Кавун Лимон Кокос Горішок Персик Деруник Їжачок Єнот Борсук Равлик Бобер Котик Песик Пінгвін Тюлень Дельфін Пугач Горобець Снігур Кролик Ведмедик Жираф Краб Лелека Кактус Ліхтарик Чайник Колобок Пірат Капітан Чарівник Космонавт Метеор Кораблик Козак Журавлик",
  },
  cs: {
    qualities:
      "Chlupatý Veselý Statečný Ospalý Hbitý Chytrý Čilý Moudrý Hodný Tichý Hvězdný Měsíční Slunečný Mátový Citronový Medový Vanilkový Sýrový Sametový Zlatý Mořský Lesní Sněžný Teplý Šikovný Smělý Vážený Skromný Rozverný Hravý Útulný Rychlý Zářivý Hlučný Věrný Měkký Kouzelný Pruhovaný Křupavý Zvědavý",
    things:
      "Rohlík Knedlík Koláček Preclík Perník Dortík Závin Lívanec Chlebíček Oříšek Kokos Meloun Citron Ananas Hrášek Ježek Mýval Jezevec Křeček Bobr Lišák Kocourek Pejsek Tučňák Tuleň Delfín Výr Vrabec Hýl Králíček Medvídek Tygřík Krab Krtek Datel Kaktus Lampion Čajník Knoflík Pirát Kapitán Kouzelník Kosmonaut Meteor Parník Vodník Balónek Oblázek Kamínek Čmelák",
  },
  pl: {
    qualities:
      "Puszysty Wesoły Dzielny Senny Zwinny Sprytny Rześki Mądry Dobry Cichy Gwiezdny Słoneczny Miętowy Cytrynowy Miodowy Waniliowy Serowy Aksamitny Złoty Morski Leśny Śnieżny Ciepły Zręczny Śmiały Ważny Skromny Radosny Figlarny Przytulny Szybki Jasny Głośny Wierny Miękki Magiczny Pasiasty Rumiany Chrupiący Ciekawski",
    things:
      "Pączek Obwarzanek Rogalik Pierożek Naleśnik Piernik Sernik Sucharek Placuszek Precel Ogórek Arbuz Orzeszek Kokos Ananas Groszek Jeżyk Szop Borsuk Chomik Bóbr Lisek Kotek Piesek Pingwin Delfin Puchacz Wróbel Gil Królik Miś Tygrysek Krab Krecik Dzięcioł Żubr Bocian Kaktus Lampion Czajnik Guzik Pirat Kapitan Czarodziej Kosmonauta Meteor Stateczek Balonik Kamyk Trzmiel",
  },
  de: {
    qualities:
      "Flauschiger Lustiger Mutiger Müder Flinker Schlauer Munterer Weiser Lieber Leiser Kosmischer Sonniger Minziger Goldener Samtiger Fröhlicher Warmer Tapferer Kühner Edler Frecher Netter Schneller Heller Lauter Treuer Weicher Magischer Bunter Knuspriger Neugieriger Süßer Kluger Wilder Sanfter Heiterer Kecker Pfiffiger Flotter Stolzer",
    things:
      "Keks Krapfen Kuchen Knödel Pfannkuchen Zwieback Lebkuchen Strudel Kürbis Apfel Pfirsich Igel Waschbär Dachs Hamster Biber Fuchs Kater Pinguin Seehund Delfin Uhu Spatz Falke Hase Bär Tiger Krebs Maulwurf Specht Storch Elch Otter Panda Koala Kaktus Lampion Knopf Pirat Kapitän Zauberer Kosmonaut Komet Dampfer Ballon Kiesel Kobold Drache Kompass Rucksack",
  },
  es: {
    nounFirst: true,
    qualities:
      "Peludo Alegre Valiente Veloz Astuto Sabio Bueno Tranquilo Estelar Lunar Soleado Dorado Marino Nevado Cálido Audaz Modesto Travieso Rápido Brillante Fiel Suave Mágico Rayado Crujiente Curioso Dulce Listo Noble Feliz Risueño Cósmico Amable Sereno Genial Picante Saltarín Bailarín Soñador Simpático",
    things:
      "Churro Bizcocho Buñuelo Panecillo Pepino Melón Limón Coco Mango Kiwi Cacahuete Erizo Mapache Tejón Hámster Castor Zorro Gatito Perrito Pingüino Delfín Búho Gorrión Halcón Conejo Osito Tigre Cangrejo Topo Alce Panda Koala Lince Pato Loro Cactus Farol Botón Pirata Capitán Mago Cosmonauta Cometa Barquito Globo Duende Dragón Tambor Trébol Pulpo",
  },
  fr: {
    nounFirst: true,
    qualities:
      "Joyeux Brave Rapide Malin Sage Gentil Calme Lunaire Doré Marin Neigeux Modeste Coquin Brillant Loyal Doux Magique Croquant Curieux Noble Heureux Rieur Cosmique Aimable Serein Génial Sauteur Danseur Rêveur Sympa Vaillant Rigolo Agile Futé Solaire Velouté Câlin Hardi Vif Radieux",
    things:
      "Biscuit Croissant Beignet Macaron Bretzel Cornichon Melon Citron Coco Abricot Kiwi Radis Potiron Hérisson Blaireau Hamster Castor Renard Chaton Chiot Pingouin Dauphin Hibou Moineau Faucon Lapin Ourson Tigre Crabe Panda Koala Lynx Canard Perroquet Lutin Cactus Lampion Bouton Pirate Capitaine Magicien Cosmonaute Ballon Dragon Tambour Trombone Caillou Poulpe Écureuil Papillon",
  },
  it: {
    nounFirst: true,
    qualities:
      "Allegro Coraggioso Veloce Furbo Saggio Buono Calmo Stellare Lunare Solare Dorato Marino Nevoso Caldo Audace Modesto Birichino Rapido Brillante Fedele Morbido Magico Croccante Curioso Dolce Nobile Felice Cosmico Gentile Sereno Geniale Piccante Simpatico Vivace Agile Buffo Radioso Peloso Sognatore Saltellante",
    things:
      "Biscotto Cornetto Gnocco Raviolo Panino Cannolo Tortino Grissino Cetriolo Melone Limone Cocco Mango Kiwi Riccio Procione Tasso Criceto Castoro Gattino Cagnolino Pinguino Delfino Gufo Passero Falco Coniglio Orsetto Tigrotto Granchio Alce Panda Koala Pappagallo Cactus Lampione Bottone Pirata Capitano Mago Cosmonauta Pallone Folletto Drago Tamburo Trifoglio Polpo Scoiattolo Bradipo Sassolino",
  },
  pt: {
    nounFirst: true,
    qualities:
      "Alegre Valente Veloz Esperto Bondoso Calmo Estelar Lunar Solar Dourado Marinho Nevado Quentinho Audaz Modesto Travesso Rápido Brilhante Fiel Macio Mágico Listrado Crocante Curioso Doce Nobre Feliz Risonho Cósmico Gentil Sereno Genial Picante Simpático Vivaz Ágil Radiante Peludo Sonhador Saltitante",
    things:
      "Biscoito Brigadeiro Pastel Bolinho Pepino Melão Limão Coco Kiwi Abacaxi Caju Amendoim Guaxinim Texugo Hamster Castor Gatinho Cachorrinho Pinguim Golfinho Pardal Falcão Coelho Ursinho Tigre Caranguejo Alce Panda Coala Lince Pato Papagaio Tucano Cacto Lampião Botão Pirata Capitão Mago Cosmonauta Cometa Barquinho Balão Duende Dragão Tambor Trevo Polvo Esquilo Tatu",
  },
  kk: {
    qualities:
      "Көңілді Батыл Ұйқышыл Жылдам Айлакер Сергек Дана Мейірімді Тынық Жұлдызды Шуақты Балды Алтын Теңіз Орман Қарлы Жылы Епті Ержүрек Маңызды Кішіпейіл Ойнақы Жарқын Адал Жұмсақ Сиқырлы Жолақты Қытырлақ Тәтті Ақылды Бақытты Күлегеш Ғарыштық Сабырлы Керемет Секіргіш Арманшыл Сүйкімді Қызық Сәнді",
    things:
      "Бауырсақ Тоқаш Құрт Самса Қарбыз Қауын Лимон Жаңғақ Алма Өрік Шабдалы Кірпі Жанат Борсық Құндыз Түлкі Мысық Күшік Пингвин Дельфин Үкі Торғай Сұңқар Қоян Аю Жолбарыс Барыс Бұлан Бота Құлын Лақ Қозы Тиін Аққу Қарлығаш Бүркіт Кактус Шам Шәйнек Түйме Қарақшы Капитан Сиқыршы Ғарышкер Метеор Кеме Шар Айдаһар Асық Домбыра",
  },
};

/** Every ready nickname of a language; English for a language without its own words. */
export function nicknamePresets(lang: string): string[] {
  const { qualities, things, nounFirst } = WORDS[lang] ?? (WORDS.en as NicknameWords);
  const nouns = things.split(" ");
  const pairs = qualities
    .split(" ")
    .flatMap((quality) => nouns.map((noun) => (nounFirst ? `${noun} ${quality}` : `${quality} ${noun}`)));
  return [...nouns, ...pairs].filter((name) => name.length >= NICKNAME_MIN && name.length <= NICKNAME_MAX);
}

/** Up to `count` different names; `random` returns [0, 1). */
export function randomNicknames(lang: string, count: number, random: () => number): string[] {
  const names = nicknamePresets(lang);
  const picked: string[] = [];
  while (picked.length < count && names.length > 0) {
    picked.push(...names.splice(Math.floor(random() * names.length), 1));
  }
  return picked;
}
