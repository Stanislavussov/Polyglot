import type { Player } from "../client/ports";

const urls = new WeakMap<Blob, string>();

export function soundUrl(sound: Blob): string {
  const url = urls.get(sound) ?? URL.createObjectURL(sound);
  urls.set(sound, url);
  return url;
}

export const player: Player = { play: (sound) => new Audio(soundUrl(sound)).play() };
