import * as THREE from "three";
import { type Country, flagSvg } from "./countries";
import { at, curved, Kit, type Random, SHAPE, seeded } from "./kit";
import { isNature, type ScenePlace } from "./places";
import { tree } from "./plants";
import { SIGHTS, type Sight } from "./sights";
import { houses, lamp, paving } from "./street";

/** Different stretches of one place before they repeat. */
export const VARIANTS = 6;
/** Stretches in one place: about fourteen seconds of running. */
export const PLACE_STRETCHES = 8;
/** Sights small enough to stand at the kerb; the others are towers and stand further off. */
const SMALL: ReadonlySet<Sight> = new Set(["bus", "tram", "phonebox", "yurt", "sunflowers"]);

const flagCloth = (() => {
  const cloth = new THREE.PlaneGeometry(2.4, 1.6, 10, 1);
  const points = cloth.getAttribute("position");
  for (let i = 0; i < points.count; i += 1) points.setZ(i, Math.sin((points.getX(i) + 1.2) * 2.4) * 0.16);
  return cloth;
})();

const flagPaints = new Map<string, THREE.Material>();
function flagPaint(language: string): THREE.Material {
  const known = flagPaints.get(language);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 160;
  const context = canvas.getContext("2d");
  if (context) {
    // Until the picture arrives an empty canvas would be a black flag.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    context?.drawImage(image, 0, 0, canvas.width, canvas.height);
    map.needsUpdate = true;
  };
  image.src = `data:image/svg+xml,${encodeURIComponent(flagSvg(language))}`;
  const paint = curved(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  flagPaints.set(language, paint);
  return paint;
}

function sightSide(kit: Kit, random: Random, side: number, country: Country, variant: number): void {
  const name = country.near[(variant >> 1) % country.near.length] as Sight;
  const small = SMALL.has(name);
  if (!small) SIGHTS[name](at(kit, side * 17, -13, 0.82));
  else if (name === "sunflowers") for (const z of [-10, -20]) SIGHTS[name](at(kit, side < 0 ? -14.5 : 6.4, z));
  else SIGHTS[name](at(kit, side * 7.4, -8, 1.15));
  if (name === "yurt") SIGHTS.yurt(at(kit, side * 12, -15, 1.2));
  if (name === "phonebox") SIGHTS.phonebox(at(kit, side * 7.4, -11, 1.15));
  for (const z of [2.5, 22]) tree(kit, random, side * (6.6 + random() * 2), z, 0.9, country.tree);
  if (small)
    for (let i = 0; i < 4; i += 1)
      tree(kit, random, side * (14 + random() * 8), 3 + i * 6, 1 + random() * 0.5, country.tree);
}

function parkSide(kit: Kit, random: Random, side: number, country: Country): void {
  for (let i = 0; i < 5; i += 1)
    tree(kit, random, side * (8 + random() * 14), 1 + i * 4.8, 0.8 + random() * 0.7, country.tree);
  if (country.open) SIGHTS.yurt(at(kit, side * (8 + random() * 2), -6 - random() * 10, 1.1));
}

/** One stretch of the way with both its sides, as one mesh; a city's third has a flag on it. */
export function stretch(place: ScenePlace, variant: number): THREE.Mesh {
  const random = seeded(variant * 977 + place.id.charCodeAt(0) * 31 + place.id.charCodeAt(1));
  const kit = new Kit();
  paving(kit, place);
  if (isNature(place)) {
    for (const side of [-1, 1]) place.side(kit, random, side);
    return kit.mesh();
  }
  for (const side of [-1, 1]) {
    const sight = variant % 2 === 1 && side > 0 === (variant % 4 === 1);
    const park = place.open ? (variant + (side > 0 ? 1 : 0)) % 3 !== 0 : variant === 4 && side < 0;
    if (sight) sightSide(kit, random, side, place, variant);
    else if (park) parkSide(kit, random, side, place);
    else houses(kit, random, side, place);
    lamp(kit, side, side > 0 ? 7 : 18);
  }
  if (variant !== 3) return kit.mesh();
  // Far enough from the way that a monster on the top of a stack of books never touches it.
  kit.add(SHAPE.tube, "#dfe6ea", -8.8, 2.2, -3, 0.08, 4.4, 0.08);
  const mesh = kit.mesh();
  const flag = new THREE.Mesh(flagCloth, flagPaint(place.id));
  flag.position.set(-9.48, 3.9, -3);
  flag.scale.setScalar(0.55);
  flag.frustumCulled = false;
  return mesh.add(flag);
}
