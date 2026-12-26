import type { Player } from "../client/ports";

const urls = new WeakMap<Blob, string>();

export const player: Player = {
  async play(sound) {
    const url = urls.get(sound) ?? URL.createObjectURL(sound);
    urls.set(sound, url);
    await new Audio(url).play();
  },
};
