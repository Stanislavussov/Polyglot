import { spelledText } from "@polyglot/core/word-snake";
import { t } from "./i18n";
import type { BoardTone, BoardView, SnakeStatus } from "./use-snake-board";

export const WORD_TONE: Record<BoardTone, string> = {
  play: "text-primary",
  answer: "text-primary",
  solved: "text-hue-green",
  missed: "text-danger",
};

/** What the snake spells so far. */
export function builtWord(view: BoardView | null): string {
  if (!view) return "";
  return spelledText(
    view.item,
    view.chain.flatMap((cell) => view.board.cells[cell] ?? []),
  );
}

export function snakeMessage(status: SnakeStatus, built: string): string {
  switch (status.kind) {
    case "intro":
      return built ? "" : t("web.snake.intro");
    case "missed":
      return status.hint ? t("web.snake.missedHint", { next: status.hint }) : t("web.snake.missed");
    case "hint":
      return t("web.snake.nextTile", { next: status.hint });
    case "solved":
      return status.streak > 1 ? t("web.snake.solvedStreak", { count: status.streak }) : t("web.snake.solved");
    case "answer":
      return t("web.snake.answer", { answer: status.answer });
  }
}
