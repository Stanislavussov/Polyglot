/**
 * Renaming the main dictionary — grammY e2e integration test.
 *
 * Spec. The dictionary switcher offers ✏️ Rename for every dictionary, the main one included.
 * - The main dictionary takes a new name under the same rule as any other (1..32 characters,
 *   unique among the learner's dictionaries) and stays the main one: it keeps its "Default"
 *   mark, /dictionary still opens it, and no second main dictionary appears.
 * - A name another dictionary already has is refused and the prompt stays armed.
 * - The main dictionary still cannot be deleted: the switcher offers no such button.
 */
import { botSessionRepository, vocabularyDictionaryRepository } from "@polyglot/adapter-db";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import {
  type BotHarness,
  callbackQueryUpdate,
  createBotHarness,
  messageUpdate,
} from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import type { SessionData } from "../../types.js";

interface Rendered {
  messageId: number;
  text: string;
  buttons: string[];
}

function rendered(harness: BotHarness): Rendered[] {
  return harness.sent
    .filter((call) => call.method === "sendMessage" || call.method === "editMessageText")
    .map((call) => {
      const markup = call.payload.reply_markup as
        | { inline_keyboard?: Array<Array<{ callback_data?: string }>> }
        | undefined;
      return {
        messageId: call.messageId ?? Number(call.payload.message_id),
        text: String(call.payload.text ?? ""),
        buttons: (markup?.inline_keyboard ?? [])
          .flat()
          .map((button) => button.callback_data)
          .filter((data): data is string => typeof data === "string"),
      };
    });
}

async function wizard(chatId: number): Promise<SessionData["dictionaryWizard"]> {
  const row = await botSessionRepository.get(String(chatId));
  return (row?.data as SessionData | undefined)?.dictionaryWizard;
}

async function arrangeSwitcher() {
  const harness = createBotHarness();
  const id = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(id);
  const main = await vocabularyDictionaryRepository.getOrCreateDefault(userId);
  const travel = await vocabularyDictionaryRepository.create(userId, "Travel");

  const tap = async (messageId: number, data: string): Promise<Rendered[]> => {
    harness.reset();
    await harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId, data }));
    return rendered(harness);
  };
  const say = async (text: string): Promise<Rendered[]> => {
    harness.reset();
    await harness.dispatch(messageUpdate({ chatId: id, fromId: id, text }));
    return rendered(harness);
  };

  const list = (await say("/dictionary")).at(-1)!;
  const switcher = (await tap(list.messageId, "dict:list")).at(-1)!;
  return { id, userId, main, travel, switcher, tap, say };
}

describe("renaming the main dictionary", () => {
  it("renames it from the switcher and keeps it the main one", async () => {
    // Arrange
    const { id, userId, main, travel, switcher, tap, say } = await arrangeSwitcher();

    // Assert — rename offered for both, delete only for the custom one
    expect(switcher.buttons).toEqual(
      expect.arrayContaining([`dict:rename:${main.id}`, `dict:rename:${travel.id}`, `dict:delete-dict:${travel.id}`]),
    );
    expect(switcher.buttons).not.toContain(`dict:delete-dict:${main.id}`);

    // Act — open the rename prompt
    const prompt = (await tap(switcher.messageId, `dict:rename:${main.id}`)).at(-1)!;

    // Assert — prompt names the dictionary, session armed
    expect(prompt.text).toContain("My Words");
    expect(await wizard(id)).toMatchObject({ action: "rename", dictionaryId: main.id });

    // Act — a name another dictionary has
    const refused = await say("travel");

    // Assert — refused, nothing changed, prompt still armed
    expect(refused.at(-1)!.text).toContain("32");
    expect((await vocabularyDictionaryRepository.getOrCreateDefault(userId)).name).toBe("My Words");
    expect(await wizard(id)).toMatchObject({ action: "rename", dictionaryId: main.id });

    // Act — a free name
    const [confirmation, list] = await say("  Čeština <3 ");

    // Assert — confirmed, the list opens under the new name, prompt disarmed
    expect(confirmation!.text).toContain("Čeština <3");
    expect(list!.text).toContain("Čeština &lt;3");
    expect(list!.buttons).toContain("dict:list");
    expect(await wizard(id)).toBeUndefined();

    // Assert — same row, still the default, and no second default was created
    const dictionaries = await vocabularyDictionaryRepository.listByUser(userId);
    expect(dictionaries.map((d) => [d.id, d.name, d.isDefault])).toEqual([
      [main.id, "Čeština <3", true],
      [travel.id, "Travel", false],
    ]);

    // Act — /dictionary again, then the switcher
    const reopened = (await say("/dictionary")).at(-1)!;
    const again = (await tap(reopened.messageId, "dict:list")).at(-1)!;

    // Assert — the renamed one opens by default and keeps its mark
    expect(reopened.text).toContain("Čeština &lt;3");
    expect(again.text).toContain("Čeština &lt;3");
    expect(again.text).toContain("Default");
  });

  it("still refuses to delete the main dictionary", async () => {
    // Arrange
    const { userId, main, switcher, tap } = await arrangeSwitcher();

    // Act — a forged callback, since the button is not offered
    await tap(switcher.messageId, `dict:confirm-delete-dict:${main.id}`);

    // Assert
    const dictionaries = await vocabularyDictionaryRepository.listByUser(userId);
    expect(dictionaries.find((d) => d.isDefault)?.id).toBe(main.id);
  });
});
