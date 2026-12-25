/** A small riddle told in sentences: three dials of four words, and one combination that fits everything said. */
export const STORIES = ["home", "station", "doctor", "work"] as const;
export type Story = (typeof STORIES)[number];

export const STORY_OPTIONS = 4;
type Dial = 0 | 1 | 2;
type Options = readonly number[];

/** What a sentence says: a dial is one of these words, or it is so only when another dial is one of those. */
interface Rule {
  dial: Dial;
  is: Options;
  when?: { dial: Dial; is: Options };
}

export interface StoryClue {
  kind: "story";
  story: Story;
  /** The number of the sentence, the same in every language's book; from `CLUES_PER_STORY` on, see `denied`. */
  id: number;
}

const only = (dial: Dial, ...is: number[]): Rule => ({ dial, is });
const given = (dial: Dial, ...is: number[]) => ({
  then: (then: Dial, ...options: number[]): Rule => ({ dial: then, is: options, when: { dial, is } }),
});

export const CLUES_PER_STORY = 24;
/** Where the sentences of each level begin: short statements, then choices and simple rules, then subordinate clauses. */
export const LEVEL_STARTS = { easy: 0, medium: 12, hard: 18 } as const;

/**
 * The meaning of every sentence in `books/*.json`, in the same order; the English one stands beside it.
 * A rule about one word ("the boss never …") is true whoever the answer is, so it may be said in any riddle it does not break.
 */
export const RULES: Record<Story, readonly Rule[]> = {
  // Who: grandmother, grandfather, daughter, son. What: apple, cake, letter, book. Where: kitchen, bedroom, garden, garage.
  home: [
    only(0, 0, 2), // It was a woman or a girl.
    only(0, 1, 3), // It was a man or a boy.
    only(0, 2, 3), // It was a child.
    only(0, 0, 1), // It was not a child.
    only(1, 0, 1), // You can eat it.
    only(1, 2, 3), // You can read it.
    only(1, 2), // It came by post.
    only(1, 0), // It grew on a tree.
    only(2, 0), // People cook there.
    only(2, 1), // There is a bed there.
    only(2, 2, 3), // The hiding place is not in the house.
    only(2, 2), // Flowers grow there.
    only(1, 1, 3), // It is either the cake or the book.
    only(2, 1, 3), // The hiding place is neither the kitchen nor the garden.
    only(0, 0, 1, 3), // The daughter was at school all day, so it was not her.
    only(2, 3), // It smells of petrol there.
    given(0, 1).then(2, 2), // The grandfather was only in the garden.
    given(1, 0, 1).then(2, 0, 2, 3), // Nobody takes food into the bedroom.
    given(0, 3).then(2, 3), // If it was the son, he was in the garage.
    given(0, 2).then(1, 0, 1, 2), // The daughter would never hide a book.
    given(2, 0).then(1, 1), // Whoever was in the kitchen took the cake.
    given(0, 0).then(2, 0, 1, 3), // The grandmother cannot have been in the garden, because her leg hurts.
    given(1, 2).then(2, 0, 1), // The letter is still in the house, even if nobody can find it.
    given(1, 2, 3).then(0, 0, 1), // If you can read the thing, it was not a child who took it.
  ],
  // Who: teacher, doctor, musician, cook. Where to: sea, mountains, capital, village. How: train, bus, plane, car.
  station: [
    only(0, 0), // This person works at a school.
    only(0, 1), // This person helps sick people.
    only(0, 0, 2, 3), // This person does not work in a hospital.
    only(0, 2), // This person has a guitar.
    only(1, 0), // This person wants to swim there.
    only(1, 2), // It is a very big city.
    only(1, 3), // There are only a few houses there.
    only(1, 1), // It is high up, and there is snow.
    only(2, 2), // This person is flying.
    only(2, 0, 1, 3), // This person is not flying.
    only(2, 0), // This person is waiting on the platform.
    only(2, 1, 3), // The journey is by road.
    only(1, 0, 1), // The journey is either to the sea or to the mountains.
    only(0, 2, 3), // It is neither the teacher nor the doctor.
    only(2, 0, 1, 2), // This person has no car and has never driven one.
    given(2, 2).then(1, 2), // Planes fly only to the capital.
    given(1, 3).then(2, 1, 2, 3), // No trains go to the village.
    given(0, 3).then(2, 0, 1, 3), // The cook is afraid of flying.
    given(0, 2).then(1, 2), // If it is the musician, there is a concert in the capital.
    given(1, 1).then(2, 1), // Whoever wants to go to the mountains has to take the bus.
    given(0, 1).then(1, 1, 2, 3), // The doctor would like to go to the sea but has no time for it.
    given(0, 0).then(2, 0), // The teacher always takes the train, even if it takes longer.
    given(1, 0).then(2, 0, 3), // You can get to the sea only by train or by car.
    given(2, 3).then(1, 0, 1, 3), // Nobody drives to the capital, because there is nowhere to park.
  ],
  // What hurts: tooth, back, throat, leg. Since when: this morning, yesterday, a week, a month.
  // What helps: tea, tablets, sleep, exercise.
  doctor: [
    only(0, 1, 3), // The patient finds it hard to walk.
    only(0, 2), // The patient can hardly speak.
    only(0, 0), // The patient needs a dentist.
    only(0, 0, 1, 3), // The throat does not hurt.
    only(1, 0), // Yesterday everything was fine.
    only(1, 2, 3), // The pain began long ago.
    only(1, 0, 1), // The pain began not long ago.
    only(1, 2), // The pain began seven days ago.
    only(2, 0), // The patient should drink something warm.
    only(2, 2), // The patient should go to bed.
    only(2, 1), // The patient has to go to the pharmacy.
    only(2, 0, 2, 3), // The patient does not need any medicine.
    only(0, 0, 1), // It is either the tooth or the back.
    only(2, 2, 3), // Neither tea nor tablets help.
    only(1, 3), // The pain has lasted longer than a week.
    only(1, 0, 1, 2), // The pain has lasted less than a month.
    given(2, 0).then(0, 2), // Tea helps only a sore throat.
    given(0, 3).then(2, 0, 1, 2), // With a bad leg you must not exercise.
    given(0, 1).then(2, 3), // If it is the back, only exercise will help.
    given(0, 0).then(1, 1), // If it is the tooth, the pain began yesterday.
    given(1, 3).then(2, 1), // Whoever has been in pain for a month needs tablets.
    given(0, 2).then(1, 0, 1), // The throat never hurts for as long as a week.
    given(2, 2).then(1, 0), // Sleep helps only if the pain began this morning.
    given(0, 3).then(2, 0, 2, 3), // Even if the leg hurts badly, the patient will not take tablets.
  ],
  // With whom: boss, client, colleague, new employee. When: Monday, Wednesday, Friday, Sunday.
  // Where: office, café, park, online.
  work: [
    only(0, 0), // This person runs the company.
    only(0, 1), // This person does not work at our company.
    only(0, 0, 2, 3), // This person works at our company.
    only(0, 3), // This is the person's first week here.
    only(1, 3), // The meeting is at the weekend.
    only(1, 0, 1, 2), // The meeting is on a working day.
    only(1, 0), // The day before is Sunday.
    only(1, 2), // The next day is Saturday.
    only(2, 3), // Everyone sits at their computer.
    only(2, 1), // A waiter brings the coffee.
    only(2, 2), // The meeting is outdoors.
    only(2, 0, 1, 2), // The meeting is not on the internet.
    only(1, 0, 1), // The meeting is either on Monday or on Wednesday.
    only(0, 2, 3), // It is neither the boss nor the client.
    only(1, 2, 3), // On Wednesday it is still too early for the meeting.
    given(1, 3).then(2, 1, 2, 3), // The office is closed on Sunday.
    given(0, 0).then(2, 0, 2, 3), // The boss never goes to the café.
    given(1, 1).then(2, 3), // On Wednesday everyone works from home.
    given(0, 1).then(2, 0), // If the client comes, we meet at the office.
    given(0, 3).then(1, 2, 3), // The new employee will not have time until Friday.
    given(2, 2).then(1, 2), // We can meet in the park only on Friday, because it will rain on the other days.
    given(0, 0).then(1, 0, 1), // The boss does not work on Friday, and certainly not on Sunday.
    given(0, 2).then(2, 0, 1, 2), // The colleague will meet anywhere, just not online.
    given(2, 1).then(1, 1, 2), // Whoever wants to go to the café should know that it is closed on Sunday and Monday.
  ],
};

/**
 * After a story's own sentences come twelve more, one for each word on its dials: "it was not the cake". They are easy at
 * every level, and with them a half-told sentence ("you can eat it") is enough for a riddle.
 */
export const DENIALS = 3 * STORY_OPTIONS;
export function denied(id: number): { dial: Dial; option: number } | null {
  const word = id - CLUES_PER_STORY;
  return word < 0 ? null : { dial: Math.floor(word / STORY_OPTIONS) as Dial, option: word % STORY_OPTIONS };
}

export function storyHolds({ story, id }: StoryClue, code: readonly number[]): boolean {
  const not = denied(id);
  if (not) return code[not.dial] !== not.option;
  const rule = RULES[story][id];
  if (!rule) return false;
  const { when, dial, is } = rule;
  return (when !== undefined && !when.is.includes(code[when.dial] ?? -1)) || is.includes(code[dial] ?? -1);
}
