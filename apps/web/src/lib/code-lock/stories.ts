import { type StoryDialIndex as Dial, denied, type Story } from "@polyglot/core/lock-books";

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
  /** The number of the sentence, the same in every language's book; see `storySentence`. */
  id: number;
}

const only = (dial: Dial, ...is: number[]): Rule => ({ dial, is });
const given = (dial: Dial, ...is: number[]) => ({
  then: (then: Dial, ...options: number[]): Rule => ({ dial: then, is: options, when: { dial, is } }),
});

/** Where the sentences of each level begin: short statements, then choices and simple rules, then subordinate clauses. */
export const LEVEL_STARTS = { easy: 0, medium: 12, hard: 18 } as const;

/**
 * The meaning of every sentence in the books (`@polyglot/core/lock-books/*.json`), in the same order; the English one stands beside it.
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
  // Who: bride, groom, photographer, waiter. What: ring, passport, phone, umbrella. Where: lift, stairs, reception, pool.
  hotel: [
    only(0, 0, 1), // This person is getting married today.
    only(0, 2, 3), // This person is here to work.
    only(0, 0), // This person is wearing a white dress.
    only(0, 3), // This person brings the guests their food.
    only(1, 0), // It is made of gold.
    only(1, 1), // It is a document.
    only(1, 2), // You can call home with it.
    only(1, 0, 1, 3), // It does not need electricity.
    only(2, 0, 1), // That is the way up to the rooms.
    only(2, 2), // The guests get their keys there.
    only(2, 3), // People swim there.
    only(2, 0), // You press a button there and go up or down.
    only(1, 0, 3), // It is either the ring or the umbrella.
    only(2, 1, 3), // The thing is neither in the lift nor at reception.
    only(0, 0, 1, 2), // The waiter came only after the thing was lost, so it was not him.
    given(0, 0).then(1, 0, 1, 3), // The bride left her phone at home today.
    given(1, 1).then(2, 2), // The passport can only be at reception, because that is where the guests show it.
    given(2, 3).then(1, 0, 1, 2), // Nobody takes an umbrella to the pool.
    given(0, 1).then(2, 0), // If it was the groom, he lost the thing in the lift.
    given(0, 2).then(2, 0, 1, 2), // The photographer would never go to the pool, because he is afraid of water.
    given(2, 1).then(1, 3), // Whoever took the stairs lost an umbrella.
    given(1, 2).then(0, 2, 3), // If you can call someone with the thing, it does not belong to the bride or the groom.
    given(1, 0).then(2, 0, 1, 2), // If it is the ring that is missing, there is no point in looking by the pool.
    given(0, 3).then(1, 1, 3), // The waiter had neither a ring nor a phone with him, because they are not allowed at work.
  ],
  // Who: aunt, uncle, sister, brother. What: mirror, vase, blanket, chocolate. Where: neighbour, post office, supermarket, door.
  parcel: [
    only(0, 0, 2), // A woman sent the parcel.
    only(0, 1, 3), // A man sent the parcel.
    only(0, 2, 3), // Anna and this person have the same parents.
    only(1, 0, 1), // It breaks easily.
    only(1, 3), // It tastes sweet.
    only(1, 2), // It is soft and warm.
    only(1, 1), // You put flowers in it.
    only(1, 0), // Anna can see her own face in it.
    only(2, 0, 3), // The parcel is in the building where Anna lives.
    only(2, 2), // You can buy bread and milk there.
    only(2, 1), // You can send letters from there.
    only(2, 3), // Nobody is looking after the parcel there.
    only(0, 1, 2), // The parcel is either from the uncle or from the sister.
    only(2, 0, 1), // The parcel is neither outside the door nor at the supermarket.
    only(1, 0, 2, 3), // Anna already has five vases, so nobody sends her another one.
    given(0, 1).then(1, 3), // The uncle sends only chocolate.
    given(2, 1).then(1, 0, 1), // The post office keeps only things that break easily.
    given(2, 0).then(0, 0, 2, 3), // The neighbour never takes parcels from the uncle.
    given(0, 2).then(1, 2), // If the parcel is from the sister, there is a blanket in it.
    given(2, 3).then(1, 2, 3), // The courier would never leave anything that breaks easily outside the door.
    given(1, 0).then(2, 0), // Whoever sends a mirror asks the courier to leave it with the neighbour.
    given(2, 2).then(0, 0), // The courier takes a parcel to the supermarket only if it is from the aunt.
    given(0, 3).then(1, 0, 1, 2), // The brother can't have sent chocolate, because he would have eaten it himself.
    given(1, 3).then(2, 0, 1, 2), // Nobody would leave chocolate outside the door, because the neighbour's dog would eat it.
  ],
  // Nearby: river, hospital, market, stadium. Broken: shower, heating, fridge, window. When: spring, summer, autumn, winter.
  flat: [
    only(0, 0), // You can see boats from the balcony.
    only(0, 1), // Ambulances drive past day and night.
    only(0, 2), // You can buy fresh vegetables there.
    only(0, 3), // When there is a match, it is very loud there.
    only(1, 0), // No water comes out of it.
    only(1, 1, 3), // It is cold in the flat because of it.
    only(1, 1, 2, 3), // Emma can take a shower there every day.
    only(1, 2), // Food soon goes bad in it.
    only(2, 2), // The leaves are falling from the trees then.
    only(2, 1), // It is the hottest time of the year.
    only(2, 0, 2), // It is not very hot then, and not very cold.
    only(2, 0, 3), // After that it gets warmer.
    only(0, 1, 3), // The flat is near either the hospital or the stadium.
    only(1, 0, 1), // It is neither the fridge nor the window that is broken.
    only(2, 1, 2, 3), // Emma is abroad all spring, so she will not move in then.
    given(0, 0).then(1, 0, 1, 2), // The flat by the river has new windows.
    given(2, 3).then(1, 0, 2, 3), // Nobody moves into a flat without heating in winter.
    given(0, 2).then(2, 0), // You can move into the flat by the market only in spring.
    given(0, 3).then(1, 2), // If the stadium is nearby, the fridge is broken.
    given(0, 1).then(2, 2), // Whoever wants to live near the hospital can move in only in autumn.
    given(1, 3).then(2, 1), // If the window is broken, Emma can move in only in summer, because the new one comes then.
    given(0, 0).then(2, 1, 2, 3), // You can't move into the flat by the river in spring, because the water is too high then.
    given(1, 1).then(0, 0), // Emma will take a flat with broken heating only if it is by the river.
    given(0, 2).then(1, 0, 1, 3), // The fridge in the flat by the market works well, although it is very old.
  ],
  // Where: library, bakery, bank, museum. What helped: experience, driving licence, patience, humour.
  // How: tram, underground, bicycle, scooter.
  interview: [
    only(0, 0, 3), // You have to be quiet there.
    only(0, 1), // It smells of fresh bread there.
    only(0, 2), // There is a lot of money there.
    only(0, 3), // Old paintings hang on the walls there.
    only(1, 0, 1), // Tom can prove it with documents.
    only(1, 3), // Tom made the boss laugh.
    only(1, 2), // Tom had to wait for two hours, but he stayed friendly.
    only(1, 1), // Tom had to pass an exam for it.
    only(2, 0, 1), // Tom needs a ticket for the journey.
    only(2, 2, 3), // Tom wears a helmet on the way.
    only(2, 1), // Tom travels under the ground.
    only(2, 0, 2, 3), // Tom sees the city on the way.
    only(0, 0, 2), // You can borrow something there, either books or money.
    only(1, 1, 2), // Neither experience nor humour helped him.
    only(2, 0, 1, 3), // Tom's bicycle is broken, so he can't use it.
    given(0, 1).then(1, 1), // The bakery was looking only for someone who can drive a car.
    given(0, 3).then(2, 0, 2, 3), // The underground does not go to the museum.
    given(0, 2).then(1, 0, 1, 2), // Nobody at the bank likes jokes.
    given(1, 0).then(0, 0, 3), // If it was experience that helped, Tom now works where you have to be quiet.
    given(0, 1).then(2, 2, 3), // Work at the bakery starts so early that there are no trams or underground trains yet.
    given(1, 2).then(0, 3), // Only the museum was looking for a patient person, because school classes come there every day.
    given(0, 0).then(2, 0), // Although the library is not far away, Tom would go there only by tram.
    given(0, 2).then(2, 0, 1, 2), // Tom would never go to the bank by scooter, because he has to wear a suit there.
    given(1, 1).then(2, 1, 2, 3), // If Tom got the job thanks to his driving licence, he certainly does not go there by tram.
  ],
  // What: washing machine, tap, lamp, chair. Who: mother, father, electrician, plumber.
  // With what: hammer, screwdriver, glue, rope.
  repair: [
    only(0, 0, 2), // It needs electricity.
    only(0, 1), // Nobody could turn the water off.
    only(0, 3), // Nobody could sit on it any more.
    only(0, 2), // Suddenly it was dark in the room.
    only(1, 0, 1), // This person lives here too.
    only(1, 2, 3), // This person sent a bill afterwards.
    only(1, 3), // This person knows all about water pipes.
    only(2, 0, 1), // The tool is made of metal.
    only(2, 0), // You can knock a nail into the wall with it.
    only(2, 2), // This person had sticky fingers afterwards.
    only(2, 3), // You can also tie up a parcel with it.
    only(0, 0), // There was a mountain of dirty clothes in the bathroom.
    only(0, 1, 3), // It was either the tap or the chair.
    only(2, 1, 2), // Neither the hammer nor the rope was needed.
    only(1, 0, 2, 3), // The father was away all weekend, so it was not him.
    given(0, 0).then(1, 2, 3), // Nobody in the family can repair washing machines.
    given(2, 3).then(0, 3), // You can repair only a chair with a rope.
    given(1, 2).then(2, 0, 1, 3), // The electrician never works with glue.
    given(0, 2).then(1, 2), // If it was the lamp, the electrician repaired it.
    given(1, 0).then(2, 2), // The mother repairs everything with glue, even if there is a better tool.
    given(1, 3).then(0, 0, 1), // The plumber would never come just because of a chair or a lamp.
    given(2, 0).then(0, 1, 3), // Whoever took the hammer did not touch anything electrical.
    given(0, 1).then(2, 0, 1, 3), // The tap can't have been repaired with glue, because glue does not hold on wet things.
    given(1, 1).then(2, 1, 2, 3), // Although the father loves his hammer, he has not been able to find it for weeks.
  ],
  // Which film: comedy, detective film, cartoon, documentary. Where: cinema, terrace, living room, beach.
  // What they eat: pizza, ice cream, nuts, pancakes.
  film: [
    only(0, 0, 1), // You see famous actors in it.
    only(0, 2), // Everything in this film is drawn.
    only(0, 3), // The film shows real life, without actors.
    only(0, 1), // Until the end, nobody knows who did it.
    only(1, 1, 3), // The friends will watch the film outdoors.
    only(1, 0), // You have to buy a ticket there.
    only(1, 2), // There is a sofa there.
    only(1, 3), // You can hear the sea there.
    only(2, 0, 3), // It tastes best hot.
    only(2, 1), // You have to eat it quickly, or it will melt.
    only(2, 2), // It grows on trees.
    only(2, 0), // There is cheese and tomato on it.
    only(0, 1, 3), // The friends will watch either the detective film or the documentary.
    only(1, 0, 1), // The friends will meet neither in the living room nor on the beach.
    only(2, 0, 1, 2), // There are no eggs left, so there will be no pancakes.
    given(1, 0).then(2, 1, 2), // They do not sell anything hot at the cinema.
    given(0, 2).then(1, 0), // The cartoon is on only at the cinema.
    given(1, 3).then(0, 0, 1, 2), // Nobody wants to watch a documentary on the beach.
    given(0, 1).then(1, 2), // If the friends choose the detective film, they will stay in the living room.
    given(1, 1).then(2, 3), // Whoever comes to the terrace will get pancakes.
    given(2, 1).then(1, 0, 2), // There will be no ice cream outdoors, because it would melt too quickly.
    given(0, 3).then(2, 2), // When the friends watch a documentary, they eat only nuts.
    given(0, 0).then(2, 0, 2, 3), // There will be no ice cream with the comedy, because people drop it when they laugh.
    given(2, 0).then(1, 0, 1, 2), // Nobody will bring the pizza to the beach, even if the friends pay double.
  ],
  // What they forgot: map, compass, torch, knife. The problem: rain, snow, wind, fog. Where: tent, hut, farm, cave.
  hike: [
    only(0, 0, 1), // It helps you to find the way.
    only(0, 2), // Without it, it was very dark in the evening.
    only(0, 3), // The friends could not cut the bread.
    only(0, 0), // It is made of paper.
    only(1, 0, 1), // Something was falling from the sky.
    only(1, 3), // You could not see ten steps ahead.
    only(1, 1), // The friends would have needed skis.
    only(1, 2), // Somebody's hat flew away.
    only(2, 1, 2), // There was a door and a window there.
    only(2, 0), // The friends brought it with them in a rucksack.
    only(2, 2), // A cock woke them early in the morning.
    only(2, 3), // Nobody built this place.
    only(0, 1, 3), // They forgot either the compass or the knife.
    only(1, 0, 3), // There was neither snow nor wind.
    only(2, 0, 1, 3), // There was no room left at the farm, so they did not sleep there.
    given(1, 1).then(2, 1, 2, 3), // Nobody puts up a tent in the snow.
    given(2, 3).then(0, 0, 1, 3), // You do not go into a cave without a torch.
    given(2, 2).then(1, 0, 1, 2), // There is never any fog at the farm.
    given(0, 0).then(1, 3), // If they had no map with them, they got lost in the fog.
    given(1, 2).then(2, 1), // When the wind is strong, only the hut is safe.
    given(2, 1).then(0, 0, 2, 3), // Without a compass, they would never have found the hut.
    given(0, 3).then(2, 2), // If they forgot the knife, they slept at the farm, because they could borrow one there.
    given(1, 0).then(2, 0, 1, 2), // When it rains, you can't sleep in the cave, because water runs into it.
    given(1, 1).then(0, 0, 1, 3), // When it snows, nobody forgets a torch, even if they pack in a hurry.
  ],
  // When: morning, midday, evening, night. Where: roof, cellar, wardrobe, tree. What it gets: fish, milk, cheese, sausage.
  cat: [
    only(0, 0), // The sun is just coming up then.
    only(0, 1), // The sun is at its highest then.
    only(0, 3), // Everyone is asleep then.
    only(0, 0, 1, 2), // The neighbours are awake then.
    only(1, 0, 3), // The cat sits high up there.
    only(1, 1), // This place is under the house.
    only(1, 2), // Coats and dresses hang there.
    only(1, 3), // There are green leaves all around there.
    only(2, 1, 2), // There is no fish or meat in it.
    only(2, 1), // The cat does not eat it, but drinks it.
    only(2, 0), // Yesterday it was still swimming in the river.
    only(2, 3), // It is made of meat.
    only(0, 1, 3), // The cat disappears either at midday or at night.
    only(1, 2, 3), // The cat is neither on the roof nor in the cellar.
    only(2, 0, 1, 3), // The cheese is still in the fridge, so the cat did not get it.
    given(1, 1).then(2, 1), // In the cellar there is only milk for the cat.
    given(0, 3).then(1, 0, 1, 2), // The cat never climbs the tree at night.
    given(2, 0).then(0, 0), // There is fish only in the morning.
    given(1, 3).then(2, 3), // If the cat is in the tree, somebody has given it some sausage.
    given(0, 1).then(1, 1, 2, 3), // The roof is so hot at midday that the cat does not go there.
    given(1, 2).then(0, 2), // Whoever wants to find the cat in the wardrobe has to look in the evening.
    given(0, 2).then(2, 0, 1, 3), // The cat gets no cheese in the evening, because it sleeps badly after it.
    given(2, 1).then(1, 1, 2), // Nobody carries milk up to the roof or into the tree, even if the cat asks loudly.
    given(1, 0).then(2, 0, 1, 2), // Although the cat loves sausage, nobody gives it any on the roof.
  ],
};

export function storyHolds({ story, id }: StoryClue, code: readonly number[]): boolean {
  const not = denied(id);
  if (not) return code[not.dial] !== not.option;
  const rule = RULES[story][id];
  if (!rule) return false;
  const { when, dial, is } = rule;
  return (when !== undefined && !when.is.includes(code[when.dial] ?? -1)) || is.includes(code[dial] ?? -1);
}
