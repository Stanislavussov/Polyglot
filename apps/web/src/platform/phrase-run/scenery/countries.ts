import type { TreeKind } from "./plants";
import type { Sight } from "./sights";

/** A view along the way: the colours of its sky and ground. */
export interface Scene {
  id: string;
  top: string;
  low: string;
  ground: string;
  walk: string;
}

export interface Country extends Scene {
  wall: readonly string[];
  trim: string;
  /** gable slopes to the street, front turns its gable to it, step is a stepped gable. */
  roof: "gable" | "front" | "step" | "mansard" | "flat";
  tile: readonly string[];
  /** The lowest and the highest house. */
  height: readonly [number, number];
  tree: TreeKind;
  /** The sight on the horizon, and those beside the way. */
  far: Sight;
  near: readonly Sight[];
  awning?: readonly string[];
  chimney?: true;
  balcony?: true;
  azulejo?: true;
  timber?: true;
  /** Steppe between the houses. */
  open?: true;
  /** Snowy peaks behind the sight. */
  peaks?: true;
}

/** Simplified flags of 60 by 40, by language. */
const FLAGS: Readonly<Record<string, string>> = {
  en: '<path fill="#012169" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="M0 0l60 40M60 0L0 40"/><path stroke="#C8102E" stroke-width="3" d="M0 0l60 40M60 0L0 40"/><path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60"/><path stroke="#C8102E" stroke-width="8" d="M30 0v40M0 20h60"/>',
  fr: '<path fill="#fff" d="M0 0h60v40H0z"/><path fill="#0055A4" d="M0 0h20v40H0z"/><path fill="#EF4135" d="M40 0h20v40H40z"/>',
  es: '<path fill="#AA151B" d="M0 0h60v40H0z"/><path fill="#F1BF00" d="M0 10h60v20H0z"/><path fill="#AA151B" d="M14 15h8v7q-4 4-8 0z"/>',
  pt: '<path fill="#FF0000" d="M0 0h60v40H0z"/><path fill="#006600" d="M0 0h24v40H0z"/><circle cx="24" cy="20" r="8" fill="#FFCC00"/><path fill="#fff" stroke="#c00" stroke-width="2" d="M20 15h8v7q-4 5-8 0z"/>',
  it: '<path fill="#fff" d="M0 0h60v40H0z"/><path fill="#009246" d="M0 0h20v40H0z"/><path fill="#CE2B37" d="M40 0h20v40H40z"/>',
  de: '<path d="M0 0h60v14H0z"/><path fill="#DD0000" d="M0 13.3h60v14H0z"/><path fill="#FFCE00" d="M0 26.7h60V40H0z"/>',
  cs: '<path fill="#fff" d="M0 0h60v20H0z"/><path fill="#D7141A" d="M0 20h60v20H0z"/><path fill="#11457E" d="M0 0l30 20L0 40z"/>',
  pl: '<path fill="#fff" d="M0 0h60v20H0z"/><path fill="#DC143C" d="M0 20h60v20H0z"/>',
  uk: '<path fill="#0057B7" d="M0 0h60v20H0z"/><path fill="#FFD700" d="M0 20h60v20H0z"/>',
  kk: '<path fill="#00AFCA" d="M0 0h60v40H0z"/><g fill="#FEC50C"><circle cx="31" cy="17" r="7"/><path d="M17 22q6 9 14 8 8 1 14-8-7 5-11 4l-3 2-3-2q-4 1-11-4z"/><path d="M3 2h2v36H3z"/></g>',
  ru: '<path fill="#fff" d="M0 0h60v14H0z"/><path fill="#0039A6" d="M0 13.3h60v14H0z"/><path fill="#D52B1E" d="M0 26.7h60V40H0z"/>',
};
export const flagSvg = (language: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40" width="60" height="40">${FLAGS[language] ?? ""}</svg>`;

/** The country of every language the product teaches; `id` is the language. */
export const COUNTRIES: readonly Country[] = [
  {
    id: "en",
    top: "#6fb4dc",
    low: "#dcebea",
    ground: "#7fae5c",
    walk: "#b9b4aa",
    wall: ["#a8553f", "#b9664b", "#8f4a3c", "#e9dfc8"],
    trim: "#ffffff",
    roof: "gable",
    tile: ["#59616d", "#4a525e"],
    height: [5, 7.5],
    chimney: true,
    tree: "oak",
    far: "bigben",
    near: ["bigben", "bus", "phonebox"],
  },
  {
    id: "fr",
    top: "#5cb3ea",
    low: "#fbe9d8",
    ground: "#93bd6a",
    walk: "#d8ccb4",
    wall: ["#f0e2c4", "#e8d5b0", "#f7eedb", "#e3cba6"],
    trim: "#ffffff",
    roof: "mansard",
    tile: ["#5c6d80", "#6a7b8d"],
    height: [6.4, 8.6],
    awning: ["#c8322b", "#1f6f8f", "#2c7a53"],
    tree: "oak",
    far: "eiffel",
    near: ["eiffel"],
  },
  {
    id: "es",
    top: "#3f9fe6",
    low: "#ffe9b8",
    ground: "#d9b565",
    walk: "#e3c795",
    wall: ["#fff6e2", "#f6c667", "#f0a35b", "#fbe3b6"],
    trim: "#a4572f",
    roof: "gable",
    tile: ["#c9633a", "#b9532f"],
    height: [4.6, 7.4],
    balcony: true,
    tree: "orange",
    far: "sagrada",
    near: ["sagrada", "windmill"],
  },
  {
    id: "pt",
    top: "#48b4ea",
    low: "#fdf0cf",
    ground: "#4aa3cf",
    walk: "#e6dcc6",
    wall: ["#dcebf5", "#7fb2d8", "#f7d15c", "#f3b7a4", "#ffffff"],
    trim: "#2f6db3",
    roof: "gable",
    tile: ["#cf6a42", "#bf5a36"],
    height: [4.8, 7.6],
    azulejo: true,
    tree: "palm",
    far: "belem",
    near: ["belem", "tram"],
  },
  {
    id: "it",
    top: "#58b7e8",
    low: "#ffe3bd",
    ground: "#a8b85a",
    walk: "#dcc39a",
    wall: ["#e79a5b", "#f0b86a", "#d97a55", "#f5d59a"],
    trim: "#6a7f4e",
    roof: "gable",
    tile: ["#b9583a", "#a94c33"],
    height: [5, 8],
    tree: "cypress",
    far: "colosseum",
    near: ["colosseum", "pisa"],
  },
  {
    id: "de",
    top: "#6cbbe4",
    low: "#e6f1dc",
    ground: "#74ad58",
    walk: "#bfb8ac",
    wall: ["#fbf3df", "#f6e3b4", "#f3d9c0", "#e8eee0"],
    trim: "#6b4028",
    roof: "front",
    tile: ["#a94a35", "#8e3f30"],
    height: [4.6, 6.6],
    timber: true,
    tree: "pine",
    far: "cologne",
    near: ["brandenburg", "cologne"],
  },
  {
    id: "cs",
    top: "#79b6e0",
    low: "#fde8cf",
    ground: "#86b562",
    walk: "#c9bda7",
    wall: ["#f4d9a0", "#eab7a0", "#cfe0c0", "#f7efd8", "#e8c777"],
    trim: "#ffffff",
    roof: "gable",
    tile: ["#d0552f", "#c24a2a"],
    height: [5, 7.4],
    tree: "oak",
    far: "tyn",
    near: ["tyn", "orloj"],
  },
  {
    id: "pl",
    top: "#66b1e2",
    low: "#f3ead8",
    ground: "#83b45c",
    walk: "#c4b8a6",
    wall: ["#e26d4f", "#f2b84b", "#5aa17f", "#5a8fc0", "#f1dfb8", "#c95a6c"],
    trim: "#fff7e6",
    roof: "step",
    tile: ["#a5473a", "#8d3d38"],
    height: [5.4, 7.6],
    tree: "birch",
    far: "palac",
    near: ["palac"],
  },
  {
    id: "uk",
    top: "#4aa6ea",
    low: "#fff3c4",
    ground: "#e3bf45",
    walk: "#d8c9a4",
    wall: ["#ffffff", "#f5e9c8", "#cfe6ee", "#f8d98c"],
    trim: "#4a90b8",
    roof: "front",
    tile: ["#c98f3a", "#7c9a4a", "#5b86a4"],
    height: [3.8, 6],
    tree: "oak",
    far: "sofia",
    near: ["sofia", "sunflowers"],
  },
  {
    id: "kk",
    top: "#3aa9e2",
    low: "#e8f4e6",
    ground: "#c9c06a",
    walk: "#d5cfae",
    wall: ["#7fc4d8", "#a9dbe4", "#f4f4ee", "#5aa9c8"],
    trim: "#ffffff",
    roof: "flat",
    tile: ["#e8b62c", "#ffffff"],
    height: [6, 10],
    open: true,
    tree: "pine",
    peaks: true,
    far: "baiterek",
    near: ["baiterek", "yurt", "shatyr"],
  },
  {
    id: "ru",
    top: "#7a9ede",
    low: "#ffdfc6",
    ground: "#7fae62",
    walk: "#b8b1a8",
    wall: ["#f3cf74", "#f0b7a0", "#bcd8c4", "#f7efe0"],
    trim: "#ffffff",
    roof: "gable",
    tile: ["#4f8a6c", "#9a4b3c", "#6a7683"],
    height: [5, 7.6],
    tree: "birch",
    far: "basil",
    near: ["basil", "spasskaya"],
  },
];
