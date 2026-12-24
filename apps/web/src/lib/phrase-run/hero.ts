import type { Monster } from "@polyglot/core/learner-profile";
import * as THREE from "three";
import { drawMonster, drawMonsterBack, type MonsterFace, monsterColor, monsterEars } from "../monster-art";
import type { Run } from "./run";
import { FLAT, Kit, LANE, SHAPE } from "./scenery/kit";

/**
 * The learner's own monster, running. It is a flat figure cut out of the drawing the whole app uses, on purpose: rounded
 * versions were turned down by the owner (2026-12-24). Arms and legs have joints, so the run stays smooth.
 */

export type HeroMode = "run" | "won" | "over";

/** Metres in one full step. The step follows the way covered, not the time, so the feet never slide. */
const STRIDE = 3.5;
const UNIT = 0.034;
/** The part of the drawing that is cut out, larger than its 64-unit box: ears and hair reach outside. */
const BOX = { x: -6, y: -14, size: 76 };
const HIP = 51;
const PIXELS = 768;
const GREETING = Math.PI - 0.3;

/** A picture is a document of its own, which the page's colour tokens do not reach. */
function withColors(svg: string): string {
  const styles = getComputedStyle(document.documentElement);
  return svg.replace(/var\((--[\w-]+)\)/g, (_, name: string) => styles.getPropertyValue(name).trim());
}

async function picture(monster: Monster, inner: string): Promise<THREE.Texture> {
  const color = monsterColor(monster);
  const svg = withColors(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PIXELS}" height="${PIXELS}" viewBox="${BOX.x} ${BOX.y} ${BOX.size} ${BOX.size}" color="${color}" fill="${color}">${inner}</svg>`,
  );
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = PIXELS;
  canvas.height = PIXELS;
  canvas.getContext("2d")?.drawImage(image, 0, 0, PIXELS, PIXELS);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
export const ease = (dt: number, speed: number): number => 1 - Math.exp(-dt * speed);
const above = (value: number): number => Math.max(0, value);

/** Ears and backpack catch up with the body late instead of copying it. */
class Spring {
  value = 0;
  speed = 0;
  constructor(
    private readonly pull: number,
    private readonly drag: number,
  ) {}
  to(target: number, dt: number): number {
    for (let i = 0; i < 2; i += 1) {
      this.speed += (((target - this.value) * this.pull - this.speed * this.drag) * dt) / 2;
      this.value += (this.speed * dt) / 2;
    }
    return this.value;
  }
}

function joint(parent: THREE.Object3D, x: number, y: number, z: number, shape?: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  if (shape) group.add(shape);
  parent.add(group);
  return group;
}

interface Limb {
  side: -1 | 1;
  upper: THREE.Group;
  lower: THREE.Group;
}
interface Leg extends Limb {
  foot: THREE.Group;
}
const SIDES = [-1, 1] as const;

interface Pictures {
  back: THREE.Texture;
  faces: Record<"calm" | "happy" | "yuck", THREE.Texture>;
  ears: readonly THREE.Texture[];
}

export async function loadHero(monster: Monster): Promise<Hero> {
  const face = (name: MonsterFace) => picture(monster, drawMonster(monster, name, { ears: false }));
  const [back, calm, happy, yuck, ...ears] = await Promise.all([
    picture(monster, drawMonsterBack(monster)),
    face("calm"),
    face("happy"),
    face("yuck"),
    ...(monsterEars(monster) ?? []).map((ear) => picture(monster, ear)),
  ]);
  return new Hero(monster, { back, faces: { calm, happy, yuck }, ears });
}

export class Hero {
  readonly root = new THREE.Group();
  readonly shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "black", transparent: true, opacity: 0.3, depthWrite: false }),
  );
  private readonly hip: THREE.Group;
  private readonly body: THREE.Group;
  private readonly front: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly ears: readonly THREE.Group[];
  private readonly pack: THREE.Group;
  private readonly arms: readonly Limb[];
  private readonly legs: readonly Leg[];
  private readonly weight = { air: 0, slide: 0, idle: 0, hurt: 0 };
  private readonly squash = new Spring(300, 17);
  private readonly earBend = new Spring(190, 11);
  private readonly sway = new Spring(120, 9);
  private readonly packLag = new Spring(150, 12);
  private phase = 0;
  private turn = 0;
  private roll = 1;

  constructor(
    monster: Monster,
    private readonly pictures: Pictures,
  ) {
    this.hip = joint(this.root, 0, 0.86, 0);
    this.body = joint(this.hip, 0, -0.1, 0);
    const middle = (HIP - (BOX.y + BOX.size / 2)) * UNIT;
    const cut = this.card(pictures.back, pictures.faces.calm, 0.09, 0, middle);
    this.front = cut.front;
    // Turned round rather than shown from inside: a mirrored face would swap its brows and its mole.
    this.front.material.side = THREE.FrontSide;
    this.front.rotation.y = Math.PI;
    this.body.add(cut.group);
    this.ears = pictures.ears.map((map, i) => {
      const x = ((i === 0 ? 17 : 47) - 32) * UNIT;
      const y = (HIP - 24) * UNIT;
      return joint(this.body, x, y, 0, this.card(map, map, 0.05, -x, middle - y).group);
    });

    const token = (name: string) => withColors(`var(--color-monster-${name})`);
    const limb = `#${new THREE.Color(withColors(monsterColor(monster))).multiplyScalar(0.8).getHexString()}`;
    // A backpack of the monster's own colour would vanish on it.
    const warm = monster.color === "red" || monster.color === "pink" || monster.color === "yellow";
    const { pill, orb, box } = SHAPE;
    this.pack = joint(
      this.body,
      0,
      0.42,
      0.16,
      new Kit()
        .add(pill, withColors(warm ? "var(--color-primary)" : "var(--color-monster-red)"), 0, 0, 0, 0.56, 0.28, 0.12)
        .add(box, token("gold"), 0, -0.02, 0.06, 0.32, 0.08, 0.03)
        .mesh(FLAT),
    );
    this.arms = SIDES.map((side) => {
      const shoulder = new Kit().add(pill, limb, side * 0.03, -0.14, 0, 0.15, 0.2, 0.12).mesh(FLAT);
      const upper = joint(this.body, side * 0.56, 0.5, 0, shoulder);
      const hand = new Kit().add(pill, limb, 0, -0.12, 0, 0.14, 0.18, 0.12).add(orb, limb, 0, -0.29, 0, 0.2, 0.2, 0.14);
      return { side, upper, lower: joint(upper, side * 0.04, -0.29, 0, hand.mesh(FLAT)) };
    });
    this.legs = SIDES.map((side) => {
      const thigh = new Kit().add(pill, limb, 0, -0.18, 0, 0.18, 0.26, 0.16).mesh(FLAT);
      const upper = joint(this.hip, side * 0.24, 0.02, 0, thigh);
      const shin = new Kit().add(pill, limb, 0, -0.16, 0, 0.16, 0.24, 0.14).mesh(FLAT);
      const lower = joint(upper, 0, -0.38, 0, shin);
      const foot = new Kit().add(orb, limb, 0, -0.03, -0.08, 0.24, 0.18, 0.4).mesh(FLAT);
      return { side, upper, lower, foot: joint(lower, 0, -0.36, 0, foot) };
    });
    this.shadow.position.y = 0.13;
  }

  land(): void {
    this.squash.speed -= 4.6;
  }
  hop(): void {
    this.squash.speed += 4.2;
  }
  flip(): void {
    this.roll = 0;
    this.squash.speed += 3;
  }
  hurt(): void {
    this.weight.hurt = 1;
  }

  dispose(): void {
    for (const map of [this.pictures.back, ...Object.values(this.pictures.faces), ...this.pictures.ears]) map.dispose();
  }

  /** `blinking`: just hit, and safe for a moment. */
  pose(run: Run, dt: number, clock: number, mode: HeroMode, blinking: boolean): void {
    const on = mode === "run";
    const won = mode === "won";
    const air = on && run.air;
    const slide = on && run.slide > 0;
    const speed = on ? run.speed : 0;
    const { weight: w } = this;
    w.air = mix(w.air, air ? 1 : 0, ease(dt, air ? 20 : 16));
    w.slide = mix(w.slide, slide ? 1 : 0, ease(dt, slide ? 22 : 12));
    w.idle = mix(w.idle, on ? 0 : 1, ease(dt, 8));
    w.hurt = mix(w.hurt, 0, ease(dt, 2.6));
    const R = (1 - w.idle) * (1 - w.air) * (1 - w.slide);
    const { air: A, slide: L, idle: I } = w;

    this.phase += ((speed * dt) / STRIDE) * Math.PI * 2;
    const f = this.phase;
    const sin = Math.sin(f);
    const cos = Math.cos(f);
    const fast = Math.min(1, speed / 16);
    const vx = on ? run.vx : 0;
    const height = on ? run.y : 0;
    const rise = air ? Math.max(-1, Math.min(1, run.vy / 10)) : 0;

    this.front.material.map = this.pictures.faces[won ? "happy" : on ? "calm" : "yuck"];
    this.turn = mix(this.turn, on ? 0 : GREETING, ease(dt, on ? 9 : 5));
    this.roll = Math.min(1, this.roll + dt / 0.5);
    const spin = this.roll < 1 ? -(1 - Math.cos(this.roll * Math.PI)) * Math.PI : 0;
    const cheer = won ? I * Math.abs(Math.sin(clock * 6)) * 0.5 : 0;
    const squash = Math.max(-0.32, Math.min(0.32, this.squash.to(0, dt)));

    this.root.position.set(run.x * LANE, height + cheer + 0.11, 0);
    this.root.rotation.set(0, this.turn - vx * 0.06, 0);
    this.root.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);
    // The hips are highest in flight between two steps and lowest when a foot takes the weight.
    const bob = R * (0.085 * (0.5 - 0.5 * Math.cos(2 * f)) - 0.03);
    this.hip.position.set(sin * 0.035 * R, 0.86 + bob - L * 0.47 + I * Math.sin(clock * 2.2) * 0.012, 0);
    this.hip.rotation.set(
      spin - R * (0.1 + 0.1 * fast) - A * (0.1 + 0.16 * rise) + L * 0.95 + w.hurt * Math.sin(clock * 22) * 0.1,
      R * sin * 0.13,
      -vx * 0.055 + R * cos * 0.045 + w.hurt * Math.sin(clock * 17) * 0.2,
    );
    this.body.rotation.set(
      R * 0.04 * Math.cos(2 * f + 0.6) - L * 0.2,
      -R * sin * 0.24,
      -R * cos * 0.06 + I * Math.sin(clock * 1.3) * 0.03,
    );

    this.legs.forEach(({ side, upper, lower, foot }, i) => {
      const step = f + i * Math.PI;
      const s = Math.sin(step);
      const c = Math.cos(step);
      const swing = above(c) ** 1.4;
      const lead = i ? 1 : -0.35;
      upper.rotation.set(
        R * (s * (0.72 + 0.16 * fast) + 0.14 + swing * 0.22) +
          A * (0.55 + lead * 0.55 - rise * 0.15) +
          L * (i ? 0.55 : 0.12),
        0,
        L * side * 0.12,
      );
      lower.rotation.x = -(
        R * (0.16 + swing * (1.25 + 0.35 * fast) + above(-s) * above(-c) * 0.3) +
        A * (0.75 + (i ? 0.45 : 0.2) + rise * 0.25) +
        L * (i ? 0.9 : 0.14) +
        I * 0.03
      );
      foot.rotation.x = R * (above(s) * 0.32 - above(-s) * 0.5 - swing * 0.2) - A * 0.35 + L * 0.3;
    });
    this.arms.forEach(({ side, upper, lower }, i) => {
      const s = Math.sin(f + (i ? 0 : Math.PI));
      const raised = won ? 2.5 + Math.sin(clock * 9 + i) * 0.25 : 0;
      upper.rotation.set(
        R * (s * 0.85 - 0.08) + A * (0.5 + rise * 0.5) - L * 0.9,
        R * side * -0.12,
        side * (0.24 + R * 0.1 + A * 0.95 + L * 0.35 + raised * I),
      );
      lower.rotation.x = R * (1.35 + s * 0.32) + A * 0.5 + L * 0.25;
    });

    const bend = this.earBend.to(-(air ? run.vy * 0.05 : 0) + R * Math.cos(2 * f) * 0.13 + fast * 0.25 * R, dt);
    const sway = this.sway.to(-vx * 0.09, dt);
    this.ears.forEach((ear, i) => {
      ear.rotation.set(bend, 0, sway * 0.6 + (i ? -1 : 1) * bend * 0.35);
    });
    this.pack.rotation.set(this.packLag.to(R * 0.09 * Math.cos(2 * f - 0.9) - rise * 0.16, dt), 0, sway * 0.25);
    this.root.visible = !blinking || Math.sin(clock * 34) <= 0.35;

    const ground = on ? run.ground : 0;
    const near = 1 - Math.min(0.5, (height - ground) * 0.28);
    this.shadow.position.set(run.x * LANE, 0.13 + ground, 0);
    this.shadow.scale.set(near, 1, near * (1 + L * 0.5));
    this.shadow.material.opacity = 0.3 * near;
  }

  /** The drawing on both sides and thin darker layers between them, so that seen from the side it does not vanish. */
  private card(back: THREE.Texture, face: THREE.Texture, depth: number, x: number, y: number) {
    const size = BOX.size * UNIT;
    const sheet = (map: THREE.Texture, z: number, more: THREE.MeshBasicMaterialParameters = {}) => {
      const paint = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, ...more });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), paint);
      mesh.position.set(x, y, z);
      return mesh;
    };
    const group = new THREE.Group();
    const edge = { color: new THREE.Color(0.48, 0.48, 0.48), side: THREE.DoubleSide };
    for (let i = 0; i < 5; i += 1) group.add(sheet(back, (i / 2 - 1) * depth * 0.9, edge));
    const front = sheet(face, -depth, { side: THREE.BackSide });
    group.add(sheet(back, depth), front);
    return { group, front };
  }
}
