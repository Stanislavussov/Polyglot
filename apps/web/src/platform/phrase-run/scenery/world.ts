import * as THREE from "three";
import { isObstacle, type PassedGate, type Run, type Thing } from "../../../lib/phrase-run/run";
import { GateBoards } from "./gate-boards";
import { at, curved, Kit, LANE, LEN, SHAPE, seeded } from "./kit";
import { isNature, placeAt, type ScenePlace } from "./places";
import { SIGHTS, type Sight } from "./sights";
import { PLACE_STRETCHES, stretch, VARIANTS } from "./stretch";
import { letterTile, THINGS } from "./things";

const VIEW = 135;
const SCRAPS = 120;
/** Metres ahead at which a magnet begins to pull. */
const PULL = 9;
/** Slow frames in a row after which the picture gets coarser: a smooth run matters more than a sharp one. */
const SLOW_FRAMES = 45;
/** Sights whose outline is lost on the horizon at the usual size. */
const FAR_SIZE: Partial<Record<Sight, number>> = { colosseum: 2.5, cologne: 1.6, belem: 1.9, sofia: 1.9 };

// The haze over far sights is thinner than elsewhere, or nobody would recognise them.
const HORIZON_PAINT = new THREE.MeshLambertMaterial({ vertexColors: true });
HORIZON_PAINT.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <fog_fragment>",
    "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, .3);",
  );
};
const CLOUD_PAINT = new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false, transparent: true, opacity: 0.85 });

interface Pooled {
  key: string;
  mesh: THREE.Mesh;
}
interface Placed extends Pooled {
  index: number;
}
interface Scrap {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  life: number;
  speed: THREE.Vector3;
}

export class World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 260);
  /** Which place of the endless way a run begins with. */
  start = 0;

  private readonly gl: THREE.WebGLRenderer;
  private readonly fog = new THREE.Fog("#cdeff0", 38, 128);
  private readonly skyTop = { value: new THREE.Color() };
  private readonly skyLow = { value: new THREE.Color() };
  private readonly ground = curved(new THREE.MeshLambertMaterial({ color: "#d9b98a" }));
  private readonly clouds: THREE.Mesh[] = [];
  private readonly horizon = new THREE.Group();
  private horizonOf = "";
  private risen = 1;
  private readonly pool = new Map<string, THREE.Mesh[]>();
  private readonly live = new Map<Thing, Pooled & { tossedAt: number }>();
  private way: Placed[] = [];
  private here = "";
  private readonly scraps: Scrap[] = [];
  private readonly ahead: GateBoards;
  private readonly behind: GateBoards;
  private ratio = Math.min(window.devicePixelRatio || 1, 2);
  private slow = 0;
  private width = 0;
  private height = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly languages: readonly string[],
    private readonly font: string,
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.scene.fog = this.fog;
    const sun = new THREE.DirectionalLight("#fff1cf", 2.1);
    sun.position.set(5, 9, 7);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#b08f78", 1.9), sun, this.sky(), this.horizon);
    const ground = new THREE.PlaneGeometry(400, 300, 1, 60).rotateX(-Math.PI / 2).translate(0, -0.72, -140);
    const land = new THREE.Mesh(ground, this.ground);
    land.frustumCulled = false;
    this.scene.add(land);
    this.addClouds();
    this.addScraps();
    this.ahead = new GateBoards(font);
    this.behind = new GateBoards(font);
    this.scene.add(this.ahead.group, this.behind.group);
  }

  get tall(): boolean {
    return this.camera.aspect < 0.8;
  }

  get low(): boolean {
    return this.height < 480;
  }

  size(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.tall ? 66 : 54;
    this.camera.updateProjectionMatrix();
  }

  /** Sees wider at speed; `more` is in degrees. */
  widen(more: number): void {
    const fov = (this.tall ? 66 : 54) + more;
    if (Math.abs(fov - this.camera.fov) < 0.05) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Lays the way around the runner and lets the sky follow the place; `blend` from 0 to 1 is how fast. */
  travel(dist: number, blend: number): void {
    this.lay(dist);
    this.paint(this.placeOf(Math.floor(dist / LEN)), blend);
  }

  showThings({ things, dist, magnet, rocket, x, y }: Run, clock: number): void {
    const seen = new Set<Thing>();
    for (const thing of things) {
      const ahead = thing.at - dist;
      if (thing.taken || ahead > VIEW) continue;
      seen.add(thing);
      let shown = this.live.get(thing);
      if (!shown) {
        shown = { ...this.takeThing(thing), tossedAt: 0 };
        shown.mesh.rotation.set(0, 0, 0);
        this.live.set(thing, shown);
      }
      const { mesh } = shown;
      // The oncoming stack is drawn further away than it is, so it closes in faster than the ground.
      const z = thing.kind === "M" && ahead > 0 ? -ahead * 1.7 : -ahead;
      mesh.position.set((thing.lane - 1) * LANE, isObstacle(thing) ? 0 : thing.height, z);
      if (thing.kind === "coin") mesh.rotation.y = clock * 3.4 + thing.at * 0.35;
      // A letter must be readable and an item recognised, so they only sway.
      else if (!isObstacle(thing)) {
        mesh.rotation.y = Math.sin(clock * 2.6 + thing.at) * (thing.kind === "letter" ? 0.25 : 0.6);
        mesh.position.y += Math.sin(clock * 3.2 + thing.at) * 0.1;
      }
      if (
        (magnet > 0 || rocket) &&
        !thing.passed &&
        (thing.kind === "coin" || thing.kind === "letter") &&
        ahead < PULL
      ) {
        const pull = (1 - Math.max(0, ahead) / PULL) ** 2;
        mesh.position.x += (x * LANE - mesh.position.x) * pull;
        mesh.position.y += (y + 0.9 - mesh.position.y) * pull;
      }
      if (!thing.knocked) continue;
      shown.tossedAt ||= clock;
      const t = clock - shown.tossedAt;
      mesh.position.y += t * 13 - t * t * 9;
      mesh.position.x += (thing.lane - 1 || 0.6) * t * 11;
      mesh.rotation.set(-t * 2.6, t * 1.4, t * 2);
    }
    for (const [thing, shown] of this.live) {
      if (seen.has(thing)) continue;
      this.live.delete(thing);
      this.give(shown);
    }
  }

  showGates(run: Run, passed: PassedGate | null): void {
    this.ahead.show(run.gate, run.dist, run.lane);
    this.behind.showAnswer(passed, run.dist);
  }

  burst(x: number, y: number, z: number, colors: readonly string[], count: number, up = 5): void {
    let left = count;
    for (const scrap of this.scraps) {
      if (left === 0) return;
      if (scrap.life > 0) continue;
      left -= 1;
      scrap.life = 0.5 + Math.random() * 0.6;
      scrap.mesh.visible = true;
      scrap.mesh.material.color.set(colors[left % colors.length] ?? "white");
      scrap.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y, z);
      scrap.speed.set((Math.random() - 0.5) * 7, Math.random() * up + 1, (Math.random() - 0.3) * 5);
    }
  }

  /** `speed` is the runner's: scraps stay behind. */
  drift(dt: number, speed: number): void {
    for (const scrap of this.scraps) {
      if (scrap.life <= 0) continue;
      scrap.life -= dt;
      scrap.speed.y -= 13 * dt;
      scrap.mesh.position.addScaledVector(scrap.speed, dt);
      scrap.mesh.position.z += speed * dt * 0.35;
      scrap.mesh.rotation.x += dt * 7;
      scrap.mesh.rotation.y += dt * 5;
      scrap.mesh.scale.setScalar(Math.min(1, Math.max(0.01, scrap.life * 3)));
      if (scrap.life <= 0) scrap.mesh.visible = false;
    }
    this.clouds.forEach((cloud, i) => {
      cloud.position.x += dt * (0.3 + (i % 3) * 0.15);
      if (cloud.position.x > 120) cloud.position.x -= 240;
    });
  }

  render(): void {
    this.gl.render(this.scene, this.camera);
  }

  /** `seconds` is how long the last frame really took. */
  easeLoad(seconds: number): void {
    this.slow = seconds > 0.024 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow <= SLOW_FRAMES || this.ratio <= 1) return;
    this.ratio = Math.max(1, this.ratio - 0.5);
    this.slow = 0;
    this.size(this.width, this.height);
  }

  /** A browser keeps few 3D pictures at once, so leaving the game frees this one at once. */
  dispose(): void {
    this.scene.clear();
    for (const meshes of this.pool.values()) for (const mesh of meshes) mesh.geometry.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }

  private placeOf(index: number): ScenePlace {
    return placeAt(this.start + Math.max(0, Math.floor(index / PLACE_STRETCHES)), this.languages);
  }

  private takeThing({ kind, letter = "" }: Thing): Pooled {
    if (kind === "letter") return this.take(`letter:${letter}`, () => letterTile(letter, this.font));
    return this.take(kind, THINGS[kind]);
  }

  private take(key: string, make: () => THREE.Mesh): Pooled {
    const mesh = this.pool.get(key)?.pop() ?? make();
    this.scene.add(mesh);
    return { key, mesh };
  }

  private give({ key, mesh }: Pooled): void {
    this.scene.remove(mesh);
    const kept = this.pool.get(key);
    if (kept) kept.push(mesh);
    else this.pool.set(key, [mesh]);
  }

  private lay(dist: number): void {
    const first = Math.floor((dist - 14) / LEN);
    const last = first + 6;
    this.way = this.way.filter((piece) => {
      const stays = piece.index >= first && piece.index <= last;
      if (!stays) this.give(piece);
      return stays;
    });
    for (let index = first; index <= last; index += 1) {
      if (this.way.some((piece) => piece.index === index)) continue;
      const place = this.placeOf(index);
      const variant = ((index % VARIANTS) + VARIANTS) % VARIANTS;
      this.way.push({ index, ...this.take(`way:${place.id}:${variant}`, () => stretch(place, variant)) });
    }
    for (const { mesh, index } of this.way) mesh.position.z = dist - index * LEN;
    this.forgetOldPlaces(Math.floor(dist / LEN));
  }

  private forgetOldPlaces(index: number): void {
    const { id } = this.placeOf(index);
    if (id === this.here) return;
    this.here = id;
    const next = this.placeOf(index + PLACE_STRETCHES).id;
    for (const [key, meshes] of this.pool) {
      const [kind, place] = key.split(":");
      if (kind !== "way" || place === id || place === next) continue;
      for (const mesh of meshes) mesh.geometry.dispose();
      this.pool.delete(key);
    }
  }

  private paint(place: ScenePlace, blend: number): void {
    const to = new THREE.Color();
    this.skyTop.value.lerp(to.set(place.top), blend);
    this.skyLow.value.lerp(to.set(place.low), blend);
    this.fog.color.lerp(to.set(place.low), blend);
    this.ground.color.lerp(to.set(place.ground), blend);
    if (this.horizonOf !== place.id) {
      this.horizonOf = place.id;
      this.risen = blend === 1 ? 1 : 0;
      for (const child of this.horizon.children) if (child instanceof THREE.Mesh) child.geometry.dispose();
      this.horizon.clear();
      this.horizon.add(horizonOf(place));
    }
    this.risen = Math.min(1, this.risen + blend * 0.6);
    this.horizon.position.set(7, -9 - (1 - this.risen) ** 2 * 46, -96);
  }

  private sky(): THREE.Mesh {
    const paint = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: this.skyTop, low: this.skyLow, sun: { value: new THREE.Color("#fff6d8") } },
      vertexShader: `varying vec3 way;
        void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 top, low, sun; varying vec3 way;
        void main() {
          vec3 color = mix(low, top, smoothstep(-.16, .42, way.y));
          float d = distance(way, normalize(vec3(.3, .06, -1.)));
          color = mix(color, sun, smoothstep(.078, .07, d) + .35 * smoothstep(.5, .1, d));
          gl_FragColor = vec4(color, 1.);
          #include <colorspace_fragment>
        }`,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(200, 24, 16), paint);
  }

  private addClouds(): void {
    for (let i = 0; i < 9; i += 1) {
      const kit = new Kit();
      const r = seeded(i + 3);
      for (let j = 0; j < 4; j += 1)
        kit.add(SHAPE.orb, "#ffffff", (j - 1.5) * 3.4, r() * 1.4, r() * 2, 5 + r() * 3, 2.6 + r() * 1.6, 3.6);
      const cloud = kit.mesh(CLOUD_PAINT);
      cloud.position.set((i - 4) * 24 + r() * 12, 17 + r() * 22, -120 - r() * 40);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  private addScraps(): void {
    const shape = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    for (let i = 0; i < SCRAPS; i += 1) {
      const mesh = new THREE.Mesh(shape, curved(new THREE.MeshBasicMaterial()));
      mesh.visible = false;
      this.scraps.push({ mesh, life: 0, speed: new THREE.Vector3() });
      this.scene.add(mesh);
    }
  }
}

function horizonOf(place: ScenePlace): THREE.Mesh {
  const kit = new Kit();
  if (isNature(place)) place.back(kit);
  else {
    SIGHTS[place.far](at(kit, place.id === "en" ? -6 : 0, 0, FAR_SIZE[place.far] ?? 1.6));
    if (place.peaks)
      for (let i = 0; i < 9; i += 1) {
        const height = 18 + ((i * 7) % 5) * 4;
        const draw = at(kit, (i - 4) * 17, -22);
        draw(SHAPE.pyramid, "#7f9bb0", 0, height / 2, 0, 24, height, 24, i);
        draw(SHAPE.pyramid, "#ffffff", 0, height * 0.84, 0, 8, height * 0.33, 8, i);
      }
  }
  return kit.mesh(HORIZON_PAINT);
}
