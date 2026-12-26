import type { Monster } from "@polyglot/core/learner-profile";
import { phraseGaps, type RunPhrase } from "@polyglot/core/run-phrases";
import * as THREE from "three";
import { ease, type Hero, type HeroMode, loadHero } from "./hero";
import { type Hunt, type ItemKind, isObstacle, type PassedGate, ROOF, Run, type RunEvent, type Thing } from "./run";
import { bend, LANE, SHIELD } from "./scenery/kit";
import { World } from "./scenery/world";
import type { BagItem } from "./shop";
import { HOST_LINES, type RunSound } from "./sound";

/**
 * Plays a run in a canvas. The only module of the website that needs three.js: import it when a run begins, never at the
 * top of a page (scripts/service-worker.ts leaves its file out of what every visitor saves).
 */

export type RunNote =
  | "jump"
  | "slide"
  | "stack"
  | "stackAgain"
  | "right"
  | "back"
  | "remember"
  | "life"
  | "pairs"
  | "hard"
  | ItemKind
  | "guard"
  | "spare"
  | "dash"
  | "letter"
  | "word";
export type RunMove = "left" | "right" | "jump" | "duck";

export interface RunHud {
  /** Null in a run without lives. */
  lives: number | null;
  coins: number;
  done: number;
  total: number;
  phrase: RunPhrase;
  /** Gaps of the phrase already filled. */
  filled: number;
  /** The part whose word was missed just now. */
  missedPart: number | null;
  words: readonly string[] | null;
  lane: number;
  /** What a coin is worth now. */
  worth: number;
  spare: boolean;
  shield: boolean;
  magnet: boolean;
  /** A hint has already taken a word off this gate. */
  hinted: boolean;
  hunt: Hunt | null;
  note: RunNote | null;
}

export interface RunResult {
  won: boolean;
  right: number;
  gates: number;
  best: number;
  coins: number;
  missed: readonly RunPhrase[];
}

export interface RunEngineOptions {
  canvas: HTMLCanvasElement;
  monster: Monster;
  /** Cities on the way belong to these languages. */
  languages: readonly string[];
  phrases: readonly RunPhrase[];
  calm: boolean;
  /** The first run: one lesson per movement, and time waits for each. */
  teach: boolean;
  /** Three phrases, a first look at the game. */
  short?: boolean;
  threeLives: boolean;
  /** How many more times to say that a stack can be jumped on. */
  stackTips: number;
  /** How many more times to say that a known word can be dashed to. */
  dashTips: number;
  /** From the learner's bag; told in `onSpend` when used. */
  spare: boolean;
  shield: boolean;
  /** How many of the trails are bought. */
  trail: number;
  /** Phrases finished in earlier runs, the longest ago first. */
  met: readonly string[];
  /** Those of them to come first, the longest ago first. */
  missed: readonly string[];
  /** Where on the endless way this run begins. */
  start: number;
  /** The learner asked the system for less motion. */
  still: boolean;
  sound: RunSound;
  onHud(hud: RunHud): void;
  /** A phrase is finished, or one of its words was missed; `right` when this run has not missed it. */
  onMet(phraseId: string, right: boolean): void;
  /** Coins gathered since the last call: a run left halfway keeps them. */
  onCoins(count: number): void;
  onSpend(item: BagItem): void;
  onEnd(result: RunResult): void;
}

/** The step of the physics: springs and collisions must not depend on the screen's frame rate. */
const TICK = 0.0084;
const LONGEST_FRAME = 0.05;
const PHRASE_HOLD = 1.9;
const FAREWELL = { won: 1.8, over: 1 };
const CONFETTI = ["#1f9d57", "#ffcf33", "#ffffff", "#3fb2e6"];
const FLAME = ["#ff8a1f", "#ffcf33", "#fff0a6"];
/** One for each trail of the shop (shop.ts), in the same order. */
const TRAIL_COLORS = [
  ["#ffffff", "#dfe6ea"],
  ["#3fb2e6", "#bfe6f2"],
  ["#ffcf33", "#ff8a1f", "#fff0a6"],
];
const LESSONS = 3;

export async function startRunEngine(options: RunEngineOptions): Promise<RunEngine> {
  const font = getComputedStyle(options.canvas).fontFamily;
  const [hero] = await Promise.all([
    loadHero(options.monster),
    // The words on the gates are painted once: a font that arrived later would never reach them.
    document.fonts.load(`700 138px ${font}`).catch(() => undefined),
  ]);
  return new RunEngine(options, hero, new World(options.canvas, options.languages, font));
}

export class RunEngine {
  private readonly run: Run;
  private readonly sizes: ResizeObserver;
  private readonly position = new THREE.Vector3(0, 4.4, 7.4);
  private readonly target = new THREE.Vector3(0, 2.6, -7);
  private mode: HeroMode = "run";
  private paused = false;
  private closed = false;
  private last = 0;
  private clock = 0;
  private cameraX = 0;
  private lift = 0;
  private shake = 0;
  private hit = false;
  private passed: PassedGate | null = null;
  /** The finished phrase stays to be read while the host says it. */
  private held: { phrase: RunPhrase; until: number } | null = null;
  private note: { name: RunNote; left: number } | null = null;
  private lessonsLeft: number;
  private lesson: Thing | null = null;
  private stackTips: number;
  private dashTips: number;
  private banked = 0;
  private wide = 0;
  private farewell: number | null = null;

  constructor(
    private readonly options: RunEngineOptions,
    private readonly hero: Hero,
    private readonly world: World,
  ) {
    const { phrases, calm, teach, short, threeLives, stackTips, dashTips, spare, shield, start, met, missed, canvas } =
      options;
    const rules = { calm, teach, short, threeLives, met, missed, spare, shield };
    this.run = new Run(phrases, { ...rules, on: (event) => this.on(event) });
    this.lessonsLeft = teach ? LESSONS : 0;
    this.stackTips = stackTips;
    this.dashTips = dashTips;
    world.start = start;
    world.scene.add(hero.root, hero.shadow);
    options.sound.prepare([...HOST_LINES, ...this.run.phrases.map(({ id }) => id)]);
    options.sound.say("start");
    const fit = (): void => {
      const { clientWidth, clientHeight } = canvas;
      if (clientWidth > 0 && clientHeight > 0) world.size(clientWidth, clientHeight);
    };
    this.sizes = new ResizeObserver(fit);
    this.sizes.observe(canvas);
    fit();
    world.travel(0, 1);
    this.tell();
    requestAnimationFrame(this.frame);
  }

  move(move: RunMove): void {
    if (!this.playing) return;
    if (move === "left") this.run.move(-1);
    else if (move === "right") this.run.move(1);
    else if (move === "jump") this.run.jump();
    else this.run.duck();
    this.tell();
  }

  steer(lane: number): void {
    if (!this.playing) return;
    this.run.steer(lane);
    this.tell();
  }

  hint(): void {
    if (!this.playing || !this.run.hint()) return;
    this.options.sound.tone({ from: 520, to: 780, seconds: 0.18, type: "triangle" });
    this.options.onSpend("hint");
    this.tell();
  }

  /** False when there is nothing to pause: the run is over. */
  pause(): boolean {
    if (!this.playing) return false;
    this.paused = true;
    this.options.sound.rest();
    return true;
  }

  resume(): void {
    this.paused = false;
    this.last = 0;
    this.options.sound.wake();
  }

  dispose(): void {
    this.closed = true;
    this.sizes.disconnect();
    this.hero.dispose();
    this.world.dispose();
  }

  private get playing(): boolean {
    return this.mode === "run" && !this.paused && !this.closed;
  }

  private readonly frame = (now: number): void => {
    if (this.closed) return;
    requestAnimationFrame(this.frame);
    const passed = (now - (this.last || now)) / 1000;
    this.last = now;
    if (this.paused || document.hidden) return;
    this.step(Math.min(passed, LONGEST_FRAME));
    if (this.closed) return;
    this.world.easeLoad(passed);
    this.world.render();
  };

  private step(seconds: number): void {
    const { run, world, hero } = this;
    let dt = seconds;
    this.clock += dt;
    if (this.mode === "run") {
      if (this.lessonWaits()) {
        dt *= run.air ? 0.5 : 0.03;
        if (this.note) this.note.left = Math.max(this.note.left, 0.3);
      }
      const ticks = Math.ceil(dt / TICK);
      for (let i = 0; i < ticks && !run.over; i += 1) run.tick(dt / ticks);
      this.teachNext();
      this.expire(dt);
    }
    world.travel(run.dist, ease(dt, 0.9));
    if (!this.options.still) bend.value.x = Math.sin(run.dist / 170) * 0.0011;
    world.showThings(run, this.clock);
    world.showGates(run, this.passed);
    world.drift(dt, this.mode === "run" ? run.speed : 0);
    if (this.mode === "run" && run.slide > 0 && Math.random() < dt * 40)
      world.burst(run.x * LANE, 0.15, 0.3, ["#efe2c4", "#ffffff"], 1, 2);
    if (this.mode === "run") this.leaveTrail(dt);
    hero.pose(run, dt, this.clock, this.mode, this.mode === "run" && this.hit && run.safe > 0);
    this.look(dt);
    if (this.farewell === null) return;
    this.farewell -= seconds;
    if (this.farewell > 0) return;
    this.farewell = null;
    const { right, gates, best, coins, missed } = run;
    this.options.onEnd({ won: this.mode === "won", right, gates, best, coins, missed: [...missed.values()] });
  }

  private leaveTrail(dt: number): void {
    const { run, world } = this;
    const x = run.x * LANE;
    if ((run.rocket || run.gate?.dashed) && Math.random() < dt * 45) world.burst(x, run.y + 0.7, 0.5, FLAME, 1, 1.5);
    const trail = TRAIL_COLORS[this.options.trail - 1];
    if (trail && Math.random() < dt * 24) world.burst(x, run.y + 0.4, 0.5, trail, 1, 1.5);
  }

  private bank(): void {
    const { coins } = this.run;
    if (coins > this.banked) this.options.onCoins(coins - this.banked);
    this.banked = coins;
  }

  private look(dt: number): void {
    const { world, run, position } = this;
    const target = this.target;
    const { tall, low, camera } = world;
    const running = this.mode === "run";
    const x = run.x * LANE;
    this.cameraX += (x * (running ? (tall ? 0.72 : 0.5) : 1) - this.cameraX) * ease(dt, 9);
    this.lift += ((running ? run.ground : 0) * 0.8 - this.lift) * ease(dt, 5);
    this.shake = Math.max(0, this.shake - dt);
    if (running) {
      const jump = (run.y - run.ground) * 0.16;
      const height = tall ? 4.9 : low ? 3.6 : 4.4;
      position.lerp(new THREE.Vector3(this.cameraX, height + jump + this.lift, tall ? 8.6 : 7.4), ease(dt, 7));
      const eye = tall ? 3.2 : low ? 2.8 : 2.6;
      target.lerp(new THREE.Vector3(this.cameraX * 0.75, eye + this.lift * 0.7, -7), ease(dt, 7));
    } else {
      position.lerp(new THREE.Vector3(this.cameraX + 0.4, 2.3, tall ? 7.4 : 6.4), ease(dt, 3));
      target.lerp(new THREE.Vector3(this.cameraX, 0.9, 0), ease(dt, 3));
    }
    camera.position.copy(position);
    if (!this.options.still) {
      camera.position.x += Math.sin(this.clock * 61) * this.shake * 0.5;
      camera.position.y += Math.sin(this.clock * 47) * this.shake * 0.5;
    }
    camera.lookAt(target);
    const hasty = running && (run.rocket || run.gate?.dashed === true);
    this.wide += ((hasty && !this.options.still ? 12 : 0) - this.wide) * ease(dt, 4);
    world.widen(this.wide);
    if (!this.options.still) camera.rotation.z += run.vx * -0.0022;
  }

  /** In a lesson time almost stops until the learner makes the movement it asks for. */
  private lessonWaits(): boolean {
    const { lesson, run } = this;
    if (!lesson) return false;
    const away = lesson.at - run.dist;
    if (away < -1 || lesson.knocked) {
      this.lesson = null;
      return false;
    }
    const stack = lesson.length > 0;
    const done = stack ? run.jumps === 2 && run.air : lesson.kind === "j" ? run.air : run.slide > 0;
    return away < run.speed * (stack ? 0.62 : 0.4) && !done;
  }

  /** The hint comes when it is time to press, not before. */
  private teachNext(): void {
    if (this.lessonsLeft === 0 || this.lesson) return;
    const { run } = this;
    const next = run.things.find(
      (thing) =>
        isObstacle(thing) &&
        thing.lesson &&
        thing.at > run.dist &&
        thing.at - run.dist < run.speed * (thing.length > 0 ? 1 : 0.75),
    );
    if (!next) return;
    this.lessonsLeft -= 1;
    this.lesson = next;
    this.say(next.length > 0 ? "stack" : next.kind === "j" ? "jump" : "slide", 1.3);
  }

  private say(name: RunNote, seconds: number): void {
    this.note = { name, left: seconds };
    this.tell();
  }

  private expire(dt: number): void {
    const { note } = this;
    const held = this.held;
    if (note) note.left -= dt;
    const noteOver = note !== null && note.left <= 0;
    const holdOver = held !== null && this.clock >= held.until;
    if (noteOver) this.note = null;
    if (holdOver) this.held = null;
    if (noteOver || holdOver) this.tell();
  }

  private tell(): void {
    const { run, passed } = this;
    const held = this.held;
    const phrase = held?.phrase ?? run.phrase;
    const missed = passed && !passed.good && passed.phrase === phrase && (held !== null || run.gapIndex > 0);
    this.options.onHud({
      lives: Number.isFinite(run.lives) ? run.lives : null,
      coins: run.coins,
      done: run.solved,
      total: run.phrases.length,
      phrase,
      filled: held ? phraseGaps(phrase).length : run.gapIndex,
      missedPart: missed ? passed.part : null,
      words: !held && run.gate?.open ? run.gate.words : null,
      lane: run.lane,
      worth: run.worth,
      spare: run.spare,
      shield: run.shield,
      magnet: run.magnet > 0,
      hinted: run.gate?.words.includes("") ?? false,
      hunt: run.hunt && { ...run.hunt },
      note: this.note?.name ?? null,
    });
  }

  private on(event: RunEvent): void {
    this.react(event);
    if (event.type !== "end") this.tell();
  }

  private react(event: RunEvent): void {
    const { run, hero, world } = this;
    const { sound } = this.options;
    const x = run.x * LANE;
    switch (event.type) {
      case "coin":
        sound.tone({ from: 980, to: 1480, seconds: 0.09, volume: 0.035 });
        world.burst((event.thing.lane - 1) * LANE, event.thing.height, -0.3, ["#ffd63d", "#fff0a6"], 3, 3);
        return;
      case "jump":
        hero.hop();
        sound.tone({ from: 240, to: 520, seconds: 0.16, volume: 0.04 });
        return;
      case "leap":
        hero.flip();
        sound.tone({ from: 380, to: 860, seconds: 0.2, volume: 0.045 });
        return;
      case "roof":
        hero.land();
        sound.tone({ from: 200, to: 160, seconds: 0.08, type: "triangle" });
        world.burst(x, ROOF + 0.2, 0.2, ["#ffffff", "#dfe6ea"], 6, 1.5);
        return;
      case "land":
        hero.land();
        world.burst(x, 0.2, 0.2, ["#d8c3a0", "#efe2c4"], 5, 1.5);
        return;
      case "slide":
        sound.tone({ from: 420, to: 150, seconds: 0.22, volume: 0.03, type: "triangle" });
        return;
      case "lane":
        sound.tone({ from: 330, to: 390, seconds: 0.06, volume: 0.018, type: "triangle" });
        return;
      case "words":
        // Not in the lessons of the first run: one thing at a time.
        if (this.dashTips === 0 || this.lessonsLeft > 0) return;
        this.dashTips -= 1;
        this.say("dash", 3);
        return;
      case "dash":
        this.dashTips = 0;
        sound.tone({ from: 300, to: 900, seconds: 0.3, volume: 0.045, type: "triangle" });
        return;
      case "smash":
        this.shake = 0.2;
        sound.tone({ from: 190, to: 70, seconds: 0.16, volume: 0.07, type: "square" });
        world.burst(x, 1, -0.6, ["#e8432e", "#ffcf33", "#ffffff"], 10, 6);
        return;
      case "item":
        sound.tone({ from: 520, to: 1040, seconds: 0.22, volume: 0.05 });
        world.burst(x, 1.2, -0.3, CONFETTI, 12, 5);
        this.say(event.item, 2.4);
        return;
      case "letter":
        sound.tone({ from: 740, to: 990, seconds: 0.14, volume: 0.05 });
        this.say("letter", 1.8);
        return;
      case "word":
        sound.tone({ from: 990, to: 1320, seconds: 0.3, after: 0.12 });
        world.burst(x, 1.6, -0.4, CONFETTI, 22, 6);
        this.say("word", 2.8);
        return;
      case "saved":
        this.shake = 0.25;
        sound.tone({ from: 300, to: 700, seconds: 0.3, volume: 0.06, type: "triangle" });
        world.burst(x, 1.2, -0.4, [SHIELD, "#ffffff"], 18, 6);
        if (event.own) this.options.onSpend(event.by);
        this.say(event.by === "life" ? "spare" : "guard", 2.6);
        return;
      case "bump":
        this.shake = 0.15;
        sound.tone({ from: 150, to: 90, seconds: 0.12, volume: 0.06, type: "square" });
        return;
      case "hit":
        this.hit = true;
        this.shake = 0.35;
        hero.hurt();
        sound.tone({ from: 170, to: 55, seconds: 0.3, volume: 0.09, type: "square" });
        world.burst(x, 1, -0.6, ["#e8432e", "#ffcf33", "#ffffff"], 14, 6);
        if (event.thing.length > 0 && this.stackTips > 0) {
          this.stackTips -= 1;
          this.say("stackAgain", 2.6);
        }
        return;
      case "gate":
        this.passed = event.gate;
        this.hit = false;
        this.answered(event.gate);
        // At once: a run may be left, or end with the last life, before the phrase is finished.
        if (!event.gate.good) this.options.onMet(event.gate.phrase.id, false);
        return;
      case "phrase":
        this.finished(event.phrase, event.clean, event.back);
        this.options.onMet(event.phrase.id, !run.missed.has(event.phrase.id));
        this.bank();
        return;
      case "life":
        sound.say("streak");
        this.say("life", 2.2);
        return;
      case "step":
        this.say(event.step === 1 ? "pairs" : "hard", 2.4);
        return;
      case "end":
        this.mode = event.won ? "won" : "over";
        this.farewell = FAREWELL[this.mode];
        this.bank();
        this.passed = null;
        run.things = [];
        run.gate = null;
        sound.say(event.won ? "win" : "over");
        return;
      default:
    }
  }

  private answered({ good, lane }: PassedGate): void {
    const { sound } = this.options;
    if (good) {
      sound.tone({ from: 660, seconds: 0.14 });
      sound.tone({ from: 880, seconds: 0.14, after: 0.08 });
      this.world.burst((lane - 1) * LANE, 3.2, -1, CONFETTI, 22, 6);
      return;
    }
    this.shake = 0.25;
    this.hero.hurt();
    sound.tone({ from: 260, to: 140, seconds: 0.3, volume: 0.06, type: "triangle" });
  }

  private finished(phrase: RunPhrase, clean: boolean, back: boolean): void {
    const { sound } = this.options;
    sound.say(phrase.id);
    if (back) sound.say("again");
    else if (clean && this.run.solved % 3 === 1)
      sound.say(this.run.step === 2 ? "good3" : this.run.solved % 2 ? "good2" : "good1");
    this.held = { phrase, until: this.clock + PHRASE_HOLD };
    // That the last life was spent matters more than that the phrase comes back.
    if (this.note?.name !== "spare") this.say(clean ? "right" : back ? "back" : "remember", 1.6);
  }
}
