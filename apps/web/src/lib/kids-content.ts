// What kids mode teaches, in order. Everything is English and ready-made: nothing comes from the learner's dictionary.

export type KidsKind = "letter" | "word" | "color" | "number" | "feeling" | "action";

export interface KidsItem {
  id: string;
  kind: KidsKind;
  /** Spoken, and shown under the picture. */
  text: string;
  /** Letters only: the word whose picture stands beside the letter. */
  example?: string;
}

/** Words between the pictures the child puts in: `parts[0] slot parts[1] slot`. */
export interface KidsSentence {
  id: string;
  /** The whole sentence as it is spoken. */
  text: string;
  parts: readonly [string, string];
  slots: readonly [string, string];
}

export type KidsLesson =
  | { kind: "items"; items: readonly string[] }
  | { kind: "sentences"; sentences: readonly KidsSentence[] }
  /** Nothing new: what was learned comes back, with a game of pairs in the middle. */
  | { kind: "review" };

/** One lesson a row, by theme, the simplest and most loved first. Three that sound and look nothing alike. */
const WORD_THEMES = `
cat dog fish
apple banana egg
car ball hat
pig cow rabbit
milk bread juice
sun moon star
bird frog duck
bus train plane
house bed key
boy girl baby
bear monkey elephant
strawberry pear orange
shirt dress shoe
horse sheep goat
tree flower leaf
eye nose ear
cake cookie ice-cream
bike boat truck
lion tiger zebra
chair door window
cheese honey pizza
book pencil bag
rain snow rainbow
carrot tomato potato
bee butterfly spider
hand foot mouth
socks gloves scarf
whale dolphin octopus
drum guitar piano
lemon peach pineapple
rocket robot balloon
penguin owl parrot
spoon cup clock
giraffe snake crocodile
corn mushroom watermelon
tractor helicopter taxi
teddy-bear kite gift
soap toothbrush bath
turtle snail crab
fox koala panda
umbrella glasses crown
castle tent mountain
mouse camel kangaroo
candy chocolate popcorn`
  .trim()
  .split("\n")
  .map((row) => row.split(" "));

/** X opens no word a child knows, so its picture ends in the letter. */
const LETTER_WORDS =
  "apple ball cat dog egg fish goat hat ice-cream juice kite lion moon nose orange pig queen rabbit sun tree umbrella van whale fox yo-yo zebra".split(
    " ",
  );

export const KIDS_COLORS = ["red", "blue", "yellow", "green", "pink", "purple"] as const;
export type KidsColor = (typeof KIDS_COLORS)[number];
/** Drawn in any colour, so "a red car" can really be red. */
export const KIDS_THINGS = ["car", "ball", "hat"] as const;
export type KidsThing = (typeof KIDS_THINGS)[number];
export const KIDS_NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] as const;
type KidsNumber = (typeof KIDS_NUMBERS)[number];
const FEELINGS = ["happy", "sad", "angry"] as const;
const ACTIONS = ["run", "swim", "climb", "dance", "sleep", "ski"] as const;

const spoken = (id: string): string => id.replaceAll(/(?<!yo)-/g, " ");
const named = (kind: KidsKind, names: readonly string[]): KidsItem[] =>
  names.map((name) => ({ id: `${kind}-${name}`, kind, text: name }));

const ITEMS: ReadonlyMap<string, KidsItem> = new Map(
  [
    ...[...WORD_THEMES.flat(), ...LETTER_WORDS].map((id): KidsItem => ({ id, kind: "word", text: spoken(id) })),
    ...LETTER_WORDS.map((example, index): KidsItem => {
      const letter = String.fromCharCode(97 + index);
      return { id: `letter-${letter}`, kind: "letter", text: letter.toUpperCase(), example };
    }),
    ...named("color", KIDS_COLORS),
    ...named("number", KIDS_NUMBERS),
    ...named("feeling", FEELINGS),
    ...named("action", ACTIONS),
  ].map((item) => [item.id, item]),
);

export function kidsItem(id: string): KidsItem {
  const item = ITEMS.get(id);
  if (!item) throw new Error(`Unknown kids item: ${id}`);
  return item;
}

const items = (list: readonly string[]): KidsLesson => ({ kind: "items", items: list });
const letters = (from: string): KidsLesson => items([...from].map((letter) => `letter-${letter}`));
const some = (kind: KidsKind, names: readonly string[]): KidsLesson => items(names.map((name) => `${kind}-${name}`));
const sentences = (...list: KidsSentence[]): KidsLesson => ({ kind: "sentences", sentences: list });

/** `I see a | cat | and a | dog.` */
const sentence = (
  id: string,
  parts: readonly [string, string],
  slots: readonly [string, string],
  text?: string,
): KidsSentence => {
  const [first, second] = slots.map((slot) => kidsItem(slot).text);
  return { id, parts, slots, text: text ?? `${[parts[0], first, parts[1], second].filter(Boolean).join(" ")}.` };
};
const see = (a: string, b: string) => sentence(`see-${a}-${b}`, ["I see a", "and a"], [a, b]);
const have = (a: string, b: string) => sentence(`have-${a}-${b}`, ["I have a", "and a"], [a, b]);
const like = (a: string, b: string) => sentence(`like-${a}-${b}`, ["I like", "and"], [a, b]);
const colored = (color: KidsColor, thing: KidsThing) =>
  sentence(`see-${color}-${thing}`, ["I see a", ""], [`color-${color}`, thing]);
const counted = (number: KidsNumber, thing: string) =>
  sentence(
    `see-${number}-${thing}`,
    ["I see", ""],
    [`number-${number}`, thing],
    `I see ${number} ${thing}${number === "one" ? "" : "s"}.`,
  );
const feels = (who: string, feeling: (typeof FEELINGS)[number]) =>
  sentence(`${who}-is-${feeling}`, ["The", "is"], [who, `feeling-${feeling}`]);
const can = (who: string, action: (typeof ACTIONS)[number]) =>
  sentence(`${who}-can-${action}`, ["A", "can"], [who, `action-${action}`]);

/** Everything but words, in turn with them. Each sentence uses only what an earlier lesson taught (a test checks it). */
const BETWEEN: readonly KidsLesson[] = [
  letters("abc"),
  sentences(see("cat", "dog"), see("dog", "fish"), see("fish", "cat")),
  some("color", ["red", "blue", "yellow"]),
  letters("def"),
  sentences(colored("red", "car"), colored("blue", "hat"), colored("yellow", "ball")),
  some("number", ["one", "two", "three"]),
  letters("ghi"),
  sentences(like("milk", "bread"), like("bread", "juice"), like("juice", "milk")),
  some("color", ["green", "pink", "purple"]),
  letters("jkl"),
  sentences(counted("one", "cat"), counted("two", "dog"), counted("three", "pig")),
  some("feeling", FEELINGS),
  letters("mno"),
  sentences(feels("boy", "happy"), feels("girl", "sad"), feels("baby", "angry")),
  sentences(colored("green", "hat"), colored("pink", "car"), colored("purple", "ball")),
  letters("pqr"),
  some("action", ["run", "swim", "climb"]),
  sentences(can("dog", "run"), can("fish", "swim"), can("monkey", "climb")),
  letters("stu"),
  some("number", ["four", "five", "six"]),
  sentences(counted("four", "duck"), counted("five", "cow"), counted("six", "frog")),
  letters("vwx"),
  sentences(see("bike", "boat"), see("truck", "train"), see("bus", "plane")),
  some("action", ["dance", "sleep", "ski"]),
  sentences(can("girl", "dance"), can("baby", "sleep"), can("boy", "ski")),
  letters("yz"),
  sentences(have("book", "pencil"), have("bag", "key"), have("car", "hat")),
  some("number", ["seven", "eight", "nine", "ten"]),
  sentences(see("lion", "zebra"), see("tiger", "bear"), see("bird", "frog")),
  sentences(like("cheese", "honey"), like("honey", "pizza"), like("pizza", "cheese")),
  sentences(have("drum", "guitar"), have("rocket", "robot"), have("spoon", "cup")),
];

/** Words and something else in turn, so no two lessons in a row feel the same. When to repeat is `lessonOf`'s to say. */
function course(): KidsLesson[] {
  const lessons: KidsLesson[] = [];
  const add = (lesson: KidsLesson | undefined): void => {
    if (lesson) lessons.push(lesson);
  };
  // Fewer lessons stand between than there are themes: the last themes would follow each other with nothing between.
  const every = WORD_THEMES.length / BETWEEN.length;
  let placed = 0;
  WORD_THEMES.forEach((theme, index) => {
    add(items(theme));
    if (index + 1 >= Math.ceil((placed + 1) * every)) add(BETWEEN[placed++]);
  });
  return lessons;
}

export const KIDS_LESSONS: readonly KidsLesson[] = course();

/** A new one for every finished lesson, reviews too, until all are collected. None is a word taught here, so a sticker is always a surprise. */
export const KIDS_STICKERS: readonly string[] =
  "unicorn snowman trophy lollipop cupcake sauropod hedgehog lobster peacock flamingo swan racing-car otter party-popper sloth skunk squirrel raccoon flying-saucer hippopotamus gorilla llama rooster ferris-wheel hatching-chick turkey seal shrimp magic-wand jellyfish blowfish beaver bison fire-engine ladybug cricket sunflower cactus ringed-planet palm-tree cherry-blossom rose four-leaf-clover volcano maple-leaf spiral-shell glowing-star comet dragon desert-island roller-coaster carousel-horse circus-tent astronaut police-car motorcycle kick-scooter satellite t-rex parachute anchor speedboat ship crystal-ball canoe skateboard roller-skate medal fireworks gem confetti-ball puzzle-piece mammoth bowling baseball basketball tennis nesting-dolls bullseye flying-disc violin saxophone dodo accordion maracas banjo microphone doughnut bell cherries grapes kiwi taco avocado pancakes waffle pretzel treasure custard pie croissant popsicle ninja hot-dog hamburger lantern telescope ribbon top-hat squid camera compass world-map scorpion volleyball softball".split(
    " ",
  );

/** Pictures that fly up at a right answer. */
export const KIDS_TREATS = ["candy", "balloon", "ice-cream", "cookie", "gift"] as const;

export const KIDS_PRAISE = ["yum", "woo-hoo", "high-five", "yes-yes", "super"] as const;
/** Silly noises behind the praise, in turn, so a right answer never sounds quite the same; the last one ends a lesson. */
export const KIDS_SOUNDS = ["boing", "giggle", "xylophone", "babble", "whistle", "bubbles", "fanfare"] as const;
/** The monster yawns, and a little lullaby: enough for today. */
export const KIDS_GOODNIGHT = "goodnight";
export type KidsSound = (typeof KIDS_SOUNDS)[number] | typeof KIDS_GOODNIGHT;
/** Tunes to play behind the lessons, a different one each time. */
export const KIDS_TUNES = ["bounce", "jungle", "disco", "space"] as const;
export type KidsTune = (typeof KIDS_TUNES)[number];
/** Drawn by `scripts/kids-music.ts` to repeat after exactly this long. */
export const KIDS_TUNE_SECONDS: Record<KidsTune, number> = { bounce: 34, jungle: 38, disco: 32, space: 42 };
/** The monster's own lines, the same few every time: a child soon says them along. */
const MONSTER_LINES: Record<string, string> = {
  yum: "Yum, yum, yum!",
  "woo-hoo": "Woo-hoo!",
  "high-five": "High five!",
  "yes-yes": "Yes, yes, yes!",
  super: "Wow! Super!",
  oops: "Oopsie! Try again!",
  "lets-play": "Hello, hello! Let's play!",
  "you-did-it": "Hooray! You did it!",
  "find-pairs": "Peekaboo! Find two the same!",
};

/** Every recording the mode needs: `public/kids/audio/<id>.mp3` says `text`. */
export function kidsClips(): { id: string; text: string; monster?: true }[] {
  return [
    ...[...ITEMS.values()].map(({ id, text }) => ({ id, text })),
    ...KIDS_LESSONS.flatMap((lesson) => (lesson.kind === "sentences" ? lesson.sentences : [])).map(({ id, text }) => ({
      id,
      text,
    })),
    ...Object.entries(MONSTER_LINES).map(([id, text]) => ({ id, text, monster: true as const })),
  ];
}

/** Pictures that are files; letters, colours, numbers and the things of any colour are drawn by `KidsPicture`. */
export function kidsPictureFiles(): string[] {
  const things: readonly string[] = KIDS_THINGS;
  const filed: readonly KidsKind[] = ["word", "feeling", "action"];
  const pictured = [...ITEMS.values()].filter(({ id, kind }) => filed.includes(kind) && !things.includes(id));
  return [...pictured.map(({ id }) => id), ...KIDS_STICKERS];
}
