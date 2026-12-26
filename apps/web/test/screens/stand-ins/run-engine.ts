/** In place of the run drawn with WebGL: a scenario plays it by hand. `window.run` is the engine that is on the page. */
export async function startRunEngine(options: Record<string, unknown>): Promise<object> {
  const { canvas: _, monster: __, sound, phrases, ...rest } = options;
  const log = (line: string) => window.dispatchEvent(new CustomEvent("stand-in", { detail: line }));
  const told = Object.entries(rest).filter(([, value]) => typeof value !== "function");
  const first = (phrases as { id: string }[]).slice(0, 3).map(({ id }) => id);
  log(`> runs ${JSON.stringify({ phrases: first, ...Object.fromEntries(told) })}`);
  const game = {
    options,
    sound,
    pause: () => {
      log("> run pauses");
      return true;
    },
    resume: () => log("> run goes on"),
    hint: () => log("> run hints"),
    move: (move: string) => log(`> run moves ${move}`),
    steer: (lane: number) => log(`> run steers to ${lane}`),
    dispose: () => log("> run is over"),
  };
  Object.assign(window, { run: game });
  return game;
}
