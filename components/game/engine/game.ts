import * as THREE from "three";
import { Assets } from "./assets";
import { Sound } from "./audio";
import { BIG_LENS } from "./city-kit";
import { Drone, type FlightAssist } from "./drone";
import { Gates } from "./gates";
import { Input } from "./input";
import { SHORE, setPlace, type PlaceId } from "./layout";
import { DEG, TAU, clamp, damp, easeInOut, easeOut, lerp, smooth, wrapAngle } from "./math";
import { Mirror } from "./mirror";
import { Post } from "./post";
import { LADDER, qualityFor, type Quality } from "./quality";
import { GLOW, comparesDepth, createUniforms, setShadows } from "./shaders";
import { SkyLight } from "./sky";
import { earned, type Kit } from "./progress";
import { OPENING, PLACES, shotList, type Move, type Order, type ShotId } from "./shots";
import type { Shot } from "./stage";
import { Traffic } from "./traffic";
import { World } from "./world";

// Jocul: o baterie, o oră de aur. Zbori, ții subiectul în cadru cât se filmează și faci mișcarea de cameră cerută de
// regizor, iar la final camera se ridică și se vede că orașul e obiectivul cu ochiul din logo.

export type Phase = "loading" | "menu" | "play" | "finale" | "results";

export interface ShotResult {
  id: ShotId;
  points: number;
  quality: number; // 0..1
  grade: string;
  perfectLight: boolean;
  move: Move;
  directed: boolean; // cu mișcarea cerută
  listed: boolean; // de pe lista turei (altfel e un cadru în plus, „B-roll”)
  still: string; // poza, ca adresă de imagine
  thumb: string; // aceeași, mică, pentru album
}
export interface RunResult {
  place: PlaceId;
  score: number;
  rank: string;
  shots: ShotResult[];
  list: Order[];
  taken: number; // câte de pe listă
  total: number;
  directed: number;
  budget: number; // câștigat în tura asta
  gates: number;
  seconds: number;
  wrap: boolean; // toate cadrele
}
export interface Marker {
  id: ShotId;
  x: number; // 0..1 din ecran
  y: number;
  visible: boolean; // în cadru
  angle: number; // direcția săgeții, când e în afara ecranului
  bearing: number; // direcția pe busolă, în grade
  distance: number;
  main: boolean; // ținta următoare
  listed: boolean;
}
export interface Hud {
  phase: Phase;
  seconds: number; // de la decolare
  battery: number; // 0..1
  left: number; // secunde rămase
  speed: number;
  altitude: number;
  heading: number; // grade, 0 = nord
  score: number;
  streak: number;
  signal: number;
  sun: number; // cât a mai rămas din ora de aur, 0..1
  boost: number;
  markers: Marker[];
  rec: { on: boolean; rolling: boolean; progress: number; x: number; y: number; w: number; h: number; id: ShotId | null; perfect: boolean; move: Move | null; moved: number };
}
export type Hint = "fly" | "turn" | "rec" | "gate" | "lens" | "light" | "low";
export interface GameEvents {
  list: (list: Order[]) => void; // lista turei care începe
  phase: (phase: Phase) => void;
  frame: (hud: Hud) => void;
  shot: (shot: ShotResult, count: number) => void;
  gate: (count: number, big: boolean) => void;
  hit: () => void;
  hint: (hint: Hint) => void;
  end: (result: RunResult) => void;
  pause: (paused: boolean) => void;
  muted: (muted: boolean) => void;
}

const CAPACITY = 60; // secunde de zbor cu bateria plină
const SHOT_BONUS = 4.5;
const EXTRA_BONUS = 3; // un cadru care nu e pe listă
const GATE_BONUS = 1.5;
const HIT_COST = 3;
const REC_TIME = 2;
const ROLL = 2.25; // filmarea pornește de la atâtea ori `near`; mai de departe doar se încadrează
const OVERTIME = 1.1; // cât mai așteaptă camera, dacă mișcarea cerută e începută dar nu e gata
const DIRECTED = 250; // puncte pentru mișcarea cerută

// Ce aduce fiecare treaptă de echipament
export const KIT_EFFECT = {
  battery: [0, 7, 14, 22], // secunde în plus
  motors: [1, 1.07, 1.14, 1.22], // viteza
  lens: [1, 1.12, 1.24, 1.36], // de la ce distanță filmează; tot ea scurtează filmarea
  gimbal: [1, 0.72, 0.5, 0.34], // cât costă o lovitură și cât de amplă trebuie să fie mișcarea
} as const;
const LENS_CENTER = new THREE.Vector3(BIG_LENS.x, BIG_LENS.y - 1.5, BIG_LENS.z);

const GRADES: Array<[number, string]> = [[0.86, "One-taker"], [0.7, "Cinematic"], [0.5, "Clean"], [0, "Usable"]];
// Pragurile sunt pentru opt cadre; la un loc cu mai puține se scalează
const RANKS: Array<[number, string]> = [[11800, "Zoomout_crew"], [9000, "Director of photography"], [6200, "Drone operator"], [3200, "Camera assistant"], [0, "Runner"]];
// Subiecte cu muzica lor: aproape de ele, piesa se aude mai tare
const LOUD = new Set<string>(["rooftop", "club", "ski", "block", "terrace", "hoodie", "fire", "ministry", "skates", "arrival", "pool", "boat", "road"]);

export interface GameOptions {
  mobile: boolean;
  assets: string; // adresa fotografiilor (cer, materiale, lumină)
  place: PlaceId;
  kit: Kit;
  owned: ReadonlySet<string>; // scenele din album
  calm: boolean; // fără mișcări bruște și blitz (preferința din sistem)
  events: GameEvents;
}

export class Game {
  phase: Phase = "loading";
  readonly input = new Input();
  readonly sound = new Sound();
  private renderer: THREE.WebGLRenderer;
  private u = createUniforms();
  private quality: Quality;
  private assets: Assets;
  private sky: SkyLight;
  private mirror: Mirror;
  private world!: World;
  private post: Post;
  private stillPost: Post;
  private stillTarget: THREE.WebGLRenderTarget;
  private camera = new THREE.PerspectiveCamera(50, 1, 0.4, 4600);
  private stillCam = new THREE.PerspectiveCamera(40, 1.5, 0.4, 4600);
  private drone!: Drone;
  private gates!: Gates;
  private traffic!: Traffic;
  private marker!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private kit: Kit;
  private owned: ReadonlySet<string>;
  place: PlaceId;
  private raf = 0;
  private last = 0;
  private clock = 0; // timpul lumii
  private paused = false;
  private frameCount = 0;

  // o tură
  private run = 0;
  private list: Order[] = [];
  private capacity = CAPACITY;
  private charge = CAPACITY;
  private day = 0;
  private score = 0;
  private streak = 0;
  private sinceShot = 99;
  private gateCount = 0;
  private done = new Map<string, ShotResult>();
  private tempo = 1;
  private active: Shot | null = null; // subiectul încadrat
  private rolling = false; // și filmat
  private overtime = 0;
  private hold = 0; // cât de tare e prinsă camera pe subiect
  private progress = 0;
  private framing = 0;
  private samples = 0;
  // mișcarea de cameră din filmarea curentă: cât s-a rotit, cât s-a apropiat, depărtat, ridicat
  private take = { bearing: 0, orbit: 0, from: 0, near: 0, low: 0, held: 0, moved: 0 };
  private cool = 0;
  private sightClock = 0;
  private sight = new Map<string, boolean>();
  private lastLift = 9;
  private mainId: ShotId | "" = "";
  private hinted = new Set<Hint>();
  private lensSide = 0;
  private freeze = 0;
  private nag = 0;
  private carry = new THREE.Vector3();
  private lastFocus = new THREE.Vector3();
  private lastDt = 0;

  // camera
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camYaw = Math.PI;
  private camFov = 50;
  private stage = 0; // timp de la începutul fazei
  private from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50, y: 10, day: 0 };
  private pointer = new THREE.Vector2(0, 0);
  private gaze = new THREE.Vector3();
  private shake = 0;

  private size = { w: 1, h: 1, dpr: 1, scale: 1 };
  private slow = 0;
  private fast = 0;
  readonly hud: Hud = {
    phase: "loading", seconds: 0, battery: 1, left: CAPACITY, speed: 0, altitude: 0, heading: 0, score: 0, streak: 0, signal: 1, sun: 1, boost: 0,
    markers: [], rec: { on: false, rolling: false, progress: 0, x: 0.5, y: 0.5, w: 0.1, h: 0.1, id: null, perfect: false, move: null, moved: 0 },
  };

  constructor(canvas: HTMLCanvasElement, private options: GameOptions) {
    const { mobile } = options;
    this.place = options.place;
    this.kit = options.kit;
    this.owned = options.owned;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x0a0a0b, 1);
    const quality = (this.quality = qualityFor(mobile, !comparesDepth(this.renderer)));
    quality.fine &&= this.renderer.extensions.has("EXT_color_buffer_float");
    setShadows(quality.fine, quality.manual);
    this.assets = new Assets(options.assets, mobile, Math.min(mobile ? 4 : 8, this.renderer.capabilities.getMaxAnisotropy()));
    this.sky = new SkyLight(this.u, quality.env);
    this.mirror = new Mirror(this.u);
    this.post = new Post(this.renderer, this.u, quality);
    this.stillPost = new Post(this.renderer, this.u, quality, 4);
    const [sw, sh] = mobile ? [540, 360] : [780, 520];
    this.stillPost.setSize(sw, sh);
    this.stillTarget = new THREE.WebGLRenderTarget(sw, sh, { depthBuffer: false });
    this.build(options.place);
    this.input.onPause = () => {
      if (this.phase === "play") this.setPaused(!this.paused);
    };
    this.input.onMute = () => this.setMuted(!this.sound.muted);
    this.toMenu();
  }

  // ---------------------------------------------------------------- locul
  private build(place: PlaceId) {
    setPlace(place);
    this.place = place;
    this.sound.setPlace(place);
    this.world = new World(this.u, this.quality);
    this.world.dress(null, null);
    this.loaded = Promise.all([this.assets.materials().catch(() => null), this.assets.place(place).catch(() => null)]).then(([materials, photos]) => {
      if (this.place !== place || this.gone) return;
      this.world.dress(materials, photos?.gi ?? null);
      if (photos) this.sky.use(photos);
    });
    this.drone = new Drone(this.world.lit);
    this.drone.group.traverse((o) => o.layers.enable(1));
    this.gates = new Gates(this.world.lit);
    this.traffic = new Traffic(this.world.u, this.world.lit);
    this.marker = groundMarker();
    this.world.scene.add(this.drone.group, this.gates.mesh, this.traffic.group, this.marker);
  }
  // Fotografiile locului; jocul merge și până vin
  loaded: Promise<void> = Promise.resolve();
  // După ce jocul curge, restul orașelor
  warm() {
    void this.loaded.then(() => this.assets.warm(PLACES.filter((p) => p !== this.place)));
  }
  private gone = false;
  // Alt oraș. Durează cât se construiește (câteva sute de milisecunde), așa că interfața acoperă ecranul între timp.
  travel(place: PlaceId) {
    if (place === this.place || this.phase === "play" || this.phase === "finale") return;
    const old = this.world;
    const from = this.place;
    old.dispose();
    this.sky.clear();
    this.build(place);
    this.assets.release(from);
    this.camera.clearViewOffset();
    this.world.u.uFog.value = 1 / 1500;
    this.frameCount = 0;
    this.toMenu();
    this.step(1 / 60);
    this.draw();
    old.release(); // materialele vechi abia acum: programele grafice rămân bune și pentru lumea nouă
  }
  equip(kit: Kit, owned: ReadonlySet<string>) {
    this.kit = kit;
    this.owned = owned;
  }

  // ---------------------------------------------------------------- fazele
  private setPhase(phase: Phase) {
    this.phase = this.hud.phase = phase;
    this.stage = 0;
    this.input.active = phase === "play";
    this.options.events.phase(phase);
  }
  private toMenu() {
    this.day = 0;
    this.world.setTime(0);
    this.world.setLens(0);
    this.drone.reset(-6, 15.4, 0.4, 0.16);
    this.drone.visible = true;
    this.gates.reset();
    this.setPhase("menu");
  }

  launch() {
    if (this.phase === "play" || this.phase === "finale") return;
    const fromResults = this.phase === "results";
    this.run = this.day = this.score = this.streak = this.gateCount = this.progress = this.hold = this.cool = 0;
    this.sinceShot = 99;
    this.nag = 0;
    this.list = shotList(this.place, this.owned);
    this.options.events.list(this.list);
    this.charge = this.capacity = CAPACITY + KIT_EFFECT.battery[this.kit.battery];
    this.drone.tune = KIT_EFFECT.motors[this.kit.motors];
    this.done.clear();
    this.sight.clear();
    this.active = null;
    this.rolling = false;
    this.tempo = 1;
    this.mainId = OPENING[this.place]; // prima țintă e drept în față
    this.hinted.clear();
    this.lensSide = 0;
    this.gates.reset();
    this.world.scenes.reset();
    this.input.reset();
    this.camera.clearViewOffset();
    this.world.u.uFog.value = 1 / 1500;
    this.world.setLens(0);
    if (fromResults) {
      // direct în spatele dronei, printr-o tăietură la negru
      this.world.setTime(0);
      this.drone.reset(-6, 15.4, 0, Math.PI);
      this.camYaw = Math.PI;
      this.post.look.fade = 1;
      this.from.p.set(10, 21, 0);
      this.camPos.copy(this.from.p);
      this.camLook.set(-20, 15, 0);
      this.from.fov = 60;
      this.camera.up.set(0, 1, 0);
    } else {
      this.from.p.copy(this.camPos);
      this.from.fov = this.camFov;
    }
    this.from.q.copy(this.camera.quaternion);
    this.sound.start();
    this.setPhase("play");
  }

  // Înapoi la ecranul de start, de unde se poate alege alt oraș
  quit() {
    this.setPaused(false);
    this.active = null;
    this.rolling = false;
    this.hold = 0;
    this.tempo = 1;
    this.camera.clearViewOffset();
    this.camera.up.set(0, 1, 0);
    this.world.u.uFog.value = 1 / 1500;
    this.toMenu();
  }
  // De la capăt, din pauză
  restart() {
    this.phase = "results";
    this.launch();
  }

  setPaused(on: boolean) {
    if (this.phase !== "play" || this.paused === on) return;
    this.paused = on;
    this.input.active = !on;
    this.sound.duck(on);
    this.options.events.pause(on);
  }
  get isPaused() {
    return this.paused;
  }
  setMuted(on: boolean) {
    this.sound.setMuted(on);
    this.options.events.muted(on);
  }
  // Ochiul dronei urmărește cursorul pe ecranul de start; x, y în -1..1
  lookAt(x: number, y: number) {
    this.pointer.set(x, y);
  }

  // ---------------------------------------------------------------- bucla
  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const real = Math.min((now - this.last) / 1000, 0.25);
      this.last = now;
      if (document.hidden) return;
      this.adapt(real);
      if (this.paused) return this.options.events.frame(this.hud);
      this.step(Math.min(real, 0.05));
      this.draw();
      this.options.events.frame(this.hud);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize(width: number, height: number, ratio: number) {
    this.size.w = Math.max(1, width);
    this.size.h = Math.max(1, height);
    // plafon pe numărul de pixeli, ca să meargă lin și pe ecrane mari
    const { budget } = this.quality;
    this.size.dpr = Math.min(ratio, 2, Math.sqrt(budget / (this.size.w * this.size.h)));
    this.applySize();
  }
  private applySize() {
    const { w, h, dpr, scale } = this.size;
    const k = dpr * scale;
    this.renderer.setPixelRatio(k);
    this.renderer.setSize(w, h, false);
    this.post.setSize(Math.max(2, Math.floor(w * k)), Math.max(2, Math.floor(h * k)));
    this.mirror.setSize(w * k * this.quality.mirror, h * k * this.quality.mirror);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  // Dacă dispozitivul nu ține pasul, coboară o treaptă (mai puține efecte, mai puțini pixeli); dacă are loc, urcă la loc.
  // Când coborârea nu ajută (telefon în modul economic, blocat la 30 de cadre pe secundă), revine la imaginea întreagă și
  // nu mai încearcă.
  private adapt(real: number) {
    if (real > 0.2 || this.settled) return;
    this.average = this.average ? lerp(this.average, real, 0.05) : real;
    if (real > 1 / 46) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    this.fast = real < 1 / 57 ? this.fast + 1 : Math.max(0, this.fast - 3);
    if (this.slow > 45 && this.rung < LADDER.length - 1) {
      if (this.tried && this.average > this.tried.average * 0.94) {
        this.settled = true;
        this.climb(this.tried.rung);
      } else {
        this.tried = { average: this.average, rung: this.rung };
        this.climb(this.rung + 1);
      }
      this.slow = this.fast = 0;
    } else if (this.fast > 900 && this.rung > 0 && this.raises < 2) {
      this.raises++;
      this.tried = null;
      this.fast = 0;
      this.climb(this.rung - 1);
    }
  }
  private average = 0;
  private tried: { average: number; rung: number } | null = null;
  private settled = false;
  private rung = 0; // treapta din LADDER
  private raises = 0;
  private effects = 3;
  private climb(rung: number) {
    this.rung = rung;
    const [effects, scale] = LADDER[rung];
    this.effects = effects;
    this.size.scale = scale;
    this.post.cornersOn = effects >= 3;
    this.post.airOn = effects >= 1;
    this.post.bloomOn = effects >= 1 || !this.options.mobile;
    this.applySize();
  }

  // Un pas de joc; public pentru testele automate
  step(real: number) {
    this.stage += real;
    this.shake = damp(this.shake, 0, 4.5, real);
    this.freeze = Math.max(0, this.freeze - real);
    let dt = real;
    if (this.phase === "play") {
      this.tempo = damp(this.tempo, this.freeze > 0 ? 0.06 : this.rolling ? 0.46 : 1, this.rolling || this.freeze > 0 ? 9 : 5, real);
      dt = real * this.tempo;
    }
    this.clock += dt;
    const { drone, world } = this;
    const before = drone.position.clone();
    let look: THREE.Vector3 | null = null;

    if (this.phase === "menu") {
      const t = this.clock;
      drone.position.set(-6 + Math.sin(t * 0.5) * 0.25, 15.4 + Math.sin(t * 0.8) * 0.22, 0.4 + Math.cos(t * 0.42) * 0.3);
      drone.yaw = 0.16 + Math.sin(t * 0.33) * 0.08 + this.pointer.x * -0.16;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.gaze.copy(this.camPos).addScaledVector(right, this.pointer.x * 7).addScaledVector(up, -this.pointer.y * 5);
      look = this.gaze;
      this.day = 0.05 + Math.sin(t * 0.05) * 0.03;
    } else if (this.phase === "play") look = this.fly(dt, real);
    else if (this.phase === "finale" || this.phase === "results") this.ascend(real);

    const gate = this.gates.update(dt, this.clock, before, drone.position);
    if (gate && this.phase === "play") this.passGate(false);
    world.setTime(this.day);
    drone.pose(dt, this.clock, look, this.charge / this.capacity, world.u.uSkyAmb.value);
    this.traffic.update(this.clock, dt, world.scenes.onRoad);
    world.scenes.update({ time: this.clock, dt, camera: this.camPos });
    this.moveCamera(real);
    this.shade(real);
    this.sound.update({ speed: drone.speed, climb: drone.velocity.y, tempo: this.phase === "play" ? this.tempo : 1, night: world.u.uNight.value, shots: this.done.size, phase: this.phase, urgency: this.phase === "play" ? clamp((14 - this.charge) / 14) : 0, near: this.musicNear() }, real);
    this.report();
  }

  private musicNear() {
    const p = this.drone.position;
    let near = 0;
    for (const s of this.world.scenes.shots) if (LOUD.has(s.id)) near = Math.max(near, 1 - smooth(32, 90, p.distanceTo(s.focus)));
    return near;
  }

  // ---------------------------------------------------------------- zborul și filmarea
  private fly(dt: number, real: number): THREE.Vector3 | null {
    const { drone, world, input } = this;
    this.sinceShot += dt;
    this.cool -= dt;
    const intro = this.stage < 1.5;
    const c = input.read(real);
    this.lastLift = Math.abs(c.lift) > 0.1 ? 0 : this.lastLift + dt;
    if (intro && Math.abs(wrapAngle(drone.yaw - Math.PI)) > 0.05) {
      // din fața camerei, drona se întoarce spre oraș
      const k = easeInOut(clamp(this.stage / 1.15));
      drone.yaw = lerp(0.16, Math.PI, k);
      drone.position.y = damp(drone.position.y, 15.4, 2, dt);
    }
    // bateria și cronometrul pornesc abia la prima comandă
    if (input.started) {
      this.run += dt;
      this.charge -= dt;
    }
    // indiciul revine până când zboară înainte: cine apasă săgeata sus ca să înainteze doar urcă
    if (!input.used.forward && this.stage > 1.6 && (this.nag -= real) <= 0) {
      this.nag = 8;
      this.options.events.hint("fly");
    }
    // Soarele coboară cu timpul, dar și cu fiecare cadru prins: oricât de repede joci, ultimele scene sunt pe întuneric
    const sunset = 0.5 * (this.run / 85) + 0.5 * (this.taken / this.list.length);
    this.day = Math.max(this.day, damp(this.day, Math.min(sunset, 0.985), 0.9, dt));

    const target = intro ? null : this.pickTarget(real); // cât se întoarce drona, ținta rămâne cea din față
    const assist: FlightAssist = { target: null, strength: 0, rolling: this.rolling, height: 0, near: 10, carry: this.carry, descend: null, gate: this.gateAhead(), home: null };
    const next = world.scenes.shots.find((s) => s.id === this.mainId);
    if (next) {
      const dx = next.focus.x - drone.position.x;
      const dz = next.focus.z - drone.position.z;
      // dacă ținta e dincolo de inelul uriaș de la capătul bulevardului, drumul trece prin el
      const p = drone.position;
      const beyond = p.x > BIG_LENS.x + 2 && p.x < -40 && Math.abs(p.z) < 13 && next.focus.x < BIG_LENS.x - 6 && Math.abs(next.focus.z) < 40;
      if (!assist.gate && (beyond || Math.hypot(dx, dz) < 125)) assist.home = beyond ? LENS_CENTER : next.focus;
      const off = Math.abs(wrapAngle(Math.atan2(-dz, dx) - drone.yaw));
      const flat = Math.hypot(dx, dz);
      if (this.lastLift > 1.2 && ((off < 0.7 && flat < 95) || flat < 48)) assist.descend = next.focus.y + next.lift;
    }
    this.hold = damp(this.hold, target ? 1 : 0, target ? 3.2 : 6, real);
    // cât de repede merge subiectul (mașina, atletul)
    if (target && target === this.active && dt > 0) this.carry.copy(target.focus).sub(this.lastFocus).divideScalar(this.lastDt || dt).clampLength(0, 24);
    else this.carry.set(0, 0, 0);
    if (target) this.lastFocus.copy(target.focus);
    this.lastDt = dt;
    if (target) {
      assist.target = target.focus;
      assist.strength = this.hold;
      assist.height = target.focus.y + target.lift;
      assist.near = target.near;
    }
    const steps = dt > 0.022 ? 2 : 1;
    if (!intro || this.stage > 0.9) for (let i = 0; i < steps; i++) drone.fly(dt / steps, c, assist, world.city.solids);
    if (drone.impact) {
      this.charge -= HIT_COST * KIT_EFFECT.gimbal[this.kit.gimbal];
      this.shake = Math.min(1, drone.impact.speed / 26);
      drone.shake(1);
      this.post.look.glitch = this.options.calm ? 0.25 : 0.9;
      this.sound.hit(this.shake);
      this.options.events.hit();
      drone.impact = null;
    }
    this.film(target, real);
    this.throughLens();
    this.hints(target);
    if (this.charge <= 0 || this.taken === this.list.length) this.finish();
    return target?.focus ?? (next && drone.position.distanceTo(next.focus) < 130 ? next.focus : null);
  }

  // Inelul spre care zboară acum drona (sau obiectivul uriaș), dacă e aproape de direcția ei
  private gateAhead(): THREE.Vector3 | null {
    const p = this.drone.position;
    const f = this.drone.forward;
    let best: THREE.Vector3 | null = null;
    let near = 46;
    const test = (q: THREE.Vector3, width: number, tall: number) => {
      const along = (q.x - p.x) * f.x + (q.z - p.z) * f.z;
      const side = Math.abs((q.x - p.x) * -f.z + (q.z - p.z) * f.x);
      if (along > 1.5 && along < near && side < width + along * 0.16 && Math.abs(q.y - p.y) < tall) {
        near = along;
        best = q;
      }
    };
    for (const g of this.gates.list) if (g.wait <= 0) test(g.p, 5, 17);
    test(LENS_CENTER, 10, 16);
    return best;
  }

  // Subiectul din fața dronei care poate fi filmat acum
  private pickTarget(real: number): Shot | null {
    const { drone, world } = this;
    const p = drone.position;
    this.sightClock -= real;
    const check = this.sightClock <= 0;
    if (check) this.sightClock = 0.12;
    let best: Shot | null = null;
    let bestScore = 1e9;
    let main: ShotId | "" = "";
    let mainScore = 1e9;
    const range = KIT_EFFECT.lens[this.kit.lens];
    for (const s of world.scenes.shots) {
      if (this.done.has(s.id)) continue;
      const listed = this.isListed(s.id);
      const d = p.distanceTo(s.focus);
      const off = Math.abs(wrapAngle(Math.atan2(-(s.focus.z - p.z), s.focus.x - p.x) - drone.yaw));
      // ținta aleasă se schimbă greu; cea de la decolare, și mai greu, până prinzi primul cadru
      const near = d * (1 + off * 0.42) * (s.id !== this.mainId ? 1 : this.done.size === 0 && s.id === OPENING[this.place] ? 0.6 : 0.78);
      if (listed && near < mainScore) {
        mainScore = near;
        main = s.id;
      }
      const held = s === this.active;
      // o scenă din afara listei se filmează doar dacă mergi spre ea, nu când treci pe lângă
      if (d > s.far * range * (listed ? 1 : 0.55) * (held ? 1.15 : 1) || off > (held ? (this.rolling ? 1.5 : 0.95) : listed ? 0.75 : 0.42) || this.cool > 0) continue;
      if (check) this.sight.set(s.id, !world.city.solids.blocked(p.x, p.y, p.z, s.focus.x, s.focus.y, s.focus.z));
      if (!this.sight.get(s.id)) continue;
      const score = d * (held ? 0.6 : 1) * (listed ? 1 : 1.6);
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    this.mainId = best && this.isListed(best.id) ? best.id : main;
    return best;
  }
  private isListed(id: ShotId) {
    return this.list.some((o) => o.id === id);
  }
  private get taken() {
    let n = 0;
    for (const s of this.done.values()) n += Number(s.listed);
    return n;
  }
  private moveFor(s: Shot): Move {
    return this.list.find((o) => o.id === s.id)?.move ?? "orbit";
  }

  private film(target: Shot | null, real: number) {
    const p = this.drone.position;
    const { take } = this;
    if (target !== this.active) {
      if (target) {
        if (target.id !== this.lastId) this.progress = 0;
        this.lastId = target.id;
        this.sound.lock();
      } else if (this.rolling) this.sound.release();
      this.active = target;
      this.rolling = false;
    }
    if (!target) {
      this.progress = Math.max(0, this.progress - real * 0.8);
      return;
    }
    const d = p.distanceTo(target.focus);
    if (!this.rolling) {
      // întâi te apropii, apoi pornește filmarea
      if (d > target.near * ROLL) return;
      this.rolling = true;
      this.sound.roll();
      if (this.progress < 0.05) {
        this.framing = this.samples = this.overtime = 0;
        Object.assign(take, { orbit: 0, from: d, near: d, low: p.y - target.focus.y, held: 0, moved: 0 });
      }
      take.bearing = Math.atan2(p.x - target.focus.x, p.z - target.focus.z);
    } else if (d > target.near * ROLL * 1.5) {
      this.rolling = false;
      return;
    }
    const close = 1 - smooth(target.near * 1.7, target.near * ROLL * 1.3, d);
    this.framing += close * real;
    this.samples += real;
    const was = take.moved;
    take.moved = Math.max(was, this.measure(target, d, close, real));
    if (was < 1 && take.moved >= 1) this.sound.cue();
    this.progress = Math.min(1, this.progress + (real / REC_TIME) * lerp(0.55, 1, close));
    this.sound.rec(this.progress);
    if (this.progress < 1) return;
    this.overtime += real;
    if (take.moved >= 1 || take.moved < 0.2 || this.overtime > OVERTIME) this.capture(target);
  }
  private lastId = "";

  // Cât din mișcarea cerută e făcută, 0..1
  private measure(s: Shot, d: number, close: number, real: number) {
    const { take } = this;
    const p = this.drone.position;
    const ease = 0.45 + 0.55 * KIT_EFFECT.gimbal[this.kit.gimbal]; // stabilizatorul bun cere o mișcare mai mică
    const b = Math.atan2(p.x - s.focus.x, p.z - s.focus.z);
    take.orbit += Math.abs(wrapAngle(b - take.bearing));
    take.bearing = b;
    take.near = Math.min(take.near, d);
    const up = p.y - s.focus.y;
    take.low = Math.min(take.low, up);
    switch (this.moveFor(s)) {
      case "orbit":
        return clamp(take.orbit / (44 * DEG * ease));
      case "push":
        return clamp((take.from - take.near) / (Math.max(5, take.from - s.near * 1.3) * ease));
      case "pull":
        return clamp((d - take.near) / (5.5 * ease));
      case "rise":
        return clamp((up - take.low) / (6.5 * ease));
      case "top":
        if (Math.atan2(up, Math.hypot(p.x - s.focus.x, p.z - s.focus.z)) > 40 * DEG) take.held += real;
        return clamp(take.held / (0.8 * ease));
      case "follow":
        if (close > 0.62) take.held += real;
        return clamp(take.held / (1.25 * ease));
    }
  }

  private isPerfect(s: Shot) {
    const sun = this.world.daylight.elevation > -0.9;
    return s.light === "any" || (s.light === "sun") === sun;
  }

  private capture(s: Shot) {
    const perfect = this.isPerfect(s);
    const listed = this.isListed(s.id);
    const directed = this.take.moved >= 1;
    const framing = this.samples ? this.framing / this.samples : 0;
    const quality = clamp(0.44 * smooth(0.05, 0.85, framing) + 0.24 * (0.25 + 0.75 * this.take.moved) + (perfect ? 0.32 : 0.12));
    this.streak = this.sinceShot < 15 ? this.streak + 1 : 1;
    this.sinceShot = 0;
    const base = (420 + 580 * quality) * (1 + 0.1 * Math.min(this.streak - 1, 5)) + (directed ? DIRECTED : 0);
    const points = Math.round((base * (listed ? 1 : 0.5)) / 10) * 10;
    this.score += points;
    this.charge = Math.min(this.capacity, this.charge + (listed ? SHOT_BONUS : EXTRA_BONUS));
    const result: ShotResult = {
      id: s.id, points, quality, perfectLight: perfect, move: this.moveFor(s), directed, listed,
      grade: GRADES.find(([q]) => quality >= q)![1],
      ...this.photograph(s),
    };
    this.done.set(s.id, result);
    this.active = null;
    this.rolling = false;
    this.progress = 0;
    this.cool = 0.5;
    this.freeze = this.options.calm ? 0 : 0.16;
    this.post.look.flash = this.options.calm ? 0.25 : 0.85;
    this.sound.shutter(this.streak);
    this.options.events.shot(result, this.done.size);
  }

  // Fotografia din planșă: aparatul e pus de noi, ținând cont din ce parte a venit drona
  private photograph(s: Shot): { still: string; thumb: string } {
    const { stillCam, world, renderer } = this;
    const back = s.prepare?.();
    const p = this.drone.position;
    const own = Math.atan2(-(p.z - s.focus.z), p.x - s.focus.x);
    const yaw = s.still.yaw * DEG + clamp(wrapAngle(own - s.still.yaw * DEG), -0.5, 0.5) * 0.45;
    const { dist, lift, fov, drop } = s.still;
    stillCam.position.set(s.focus.x + Math.cos(yaw) * dist, s.focus.y + lift, s.focus.z - Math.sin(yaw) * dist);
    const under = world.city.solids.topAt(stillCam.position.x, stillCam.position.z, 0.3, stillCam.position.y) + 1;
    if (stillCam.position.y < under) stillCam.position.y = under;
    stillCam.fov = fov;
    stillCam.updateProjectionMatrix();
    stillCam.lookAt(s.focus.x, s.focus.y - drop, s.focus.z);
    stillCam.updateMatrixWorld();
    const hidden = [this.drone.group, this.gates.mesh, this.marker];
    const shown = hidden.map((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    const { width, height } = this.stillTarget;
    world.renderShadow(renderer, s.focus, false, 22);
    world.update(this.clock, stillCam, height);
    this.mirror.render(renderer, world.scene, stillCam);
    Object.assign(this.stillPost.look, { exposure: world.daylight.exposure, vignette: 0.3, grain: 0.02 });
    this.stillPost.render(world.scene, stillCam, this.clock, this.stillTarget, true);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(this.stillTarget, 0, 0, width, height, pixels);
    hidden.forEach((o, i) => (o.visible = shown[i]));
    back?.();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    const row = width * 4;
    for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
    ctx.putImageData(image, 0, 0);
    const small = document.createElement("canvas");
    small.width = 264;
    small.height = 176;
    small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
    return { still: canvas.toDataURL("image/jpeg", 0.88), thumb: small.toDataURL("image/jpeg", 0.72) };
  }

  private passGate(big: boolean) {
    this.gateCount++;
    this.score += big ? 300 : 100;
    this.charge = Math.min(this.capacity, this.charge + (big ? 4 : GATE_BONUS));
    this.drone.boost = big ? 1.9 : 1.35;
    this.sound.gate(this.gateCount);
    this.options.events.gate(this.gateCount, big);
  }
  // Obiectivul uriaș e o poartă mare: o singură dată pe tură
  private throughLens() {
    const p = this.drone.position;
    const side = Math.sign(p.x - BIG_LENS.x);
    if (this.lensSide && side !== this.lensSide && Math.hypot(p.y - BIG_LENS.y, p.z - BIG_LENS.z) < BIG_LENS.inner && !this.hinted.has("lens")) {
      this.hint("lens");
      this.passGate(true);
    }
    this.lensSide = side;
  }

  private hint(h: Hint) {
    if (this.hinted.has(h)) return;
    this.hinted.add(h);
    this.options.events.hint(h);
  }
  private hints(target: Shot | null) {
    if (this.input.used.forward && !this.input.used.turn && this.run > 5) this.hint("turn");
    if (target) this.hint("rec");
    if (this.done.size === 1 && this.sinceShot > 3.4) this.hint("light");
    if (this.charge < 14) this.hint("low");
  }

  private finish() {
    const shots = [...this.done.values()];
    const total = this.list.length;
    const { taken } = this;
    const wrap = taken === total;
    if (wrap) this.score += Math.round(this.charge) * 40;
    const scale = total / 8;
    this.result = {
      place: this.place, score: this.score, rank: RANKS.find(([s]) => this.score >= s * scale)![1], shots, list: this.list, taken, total,
      directed: shots.filter((s) => s.directed).length, budget: earned(this.score), gates: this.gateCount, seconds: this.run, wrap,
    };
    this.active = null;
    this.rolling = false;
    this.from.p.copy(this.camera.position);
    this.from.q.copy(this.camera.quaternion);
    this.from.fov = this.camera.fov;
    this.from.day = this.day;
    this.sound.finale();
    this.setPhase("finale");
  }
  private result: RunResult | null = null;

  // ---------------------------------------------------------------- „See the bigger picture”: camera urcă până se vede ochiul
  private ascend(real: number) {
    const t = this.phase === "results" ? 99 : this.stage;
    const time = this.options.calm ? 4.2 : 7.4;
    this.day = Math.max(this.day, lerp(this.from.day, 1, smooth(0, time * 0.55, t)));
    this.hold = damp(this.hold, 0, 5, real);
    this.drone.velocity.multiplyScalar(Math.exp(-1.6 * real));
    this.drone.position.addScaledVector(this.drone.velocity, real);
    this.drone.speed = this.drone.velocity.length();
    this.world.setLens(easeOut(clamp((t - time * 0.5) / (time * 0.42))));
    if (this.phase === "finale" && t > time) {
      this.setPhase("results");
      if (this.result) this.options.events.end(this.result);
    }
  }

  // ---------------------------------------------------------------- camera
  private moveCamera(real: number) {
    const { camera, drone, options } = this;
    const portrait = this.size.h > this.size.w;
    const wide = clamp(this.size.w / this.size.h, 0.4, 2.4);
    camera.up.set(0, 1, 0);
    if (this.phase === "menu") {
      // drona în prim-plan, cu soarele în spate și orașul dedesubt; pe ecran lat stă în dreapta, ca titlul să aibă loc
      const t = this.clock;
      const d = drone.position;
      const back = portrait ? 9.4 : 6.7;
      this.camPos.set(d.x + back, d.y + (portrait ? 0.4 : 0.1) + Math.sin(t * 0.23) * 0.25, d.z + 1.5 + Math.sin(t * 0.17) * 0.7);
      const side = portrait ? 0 : lerp(0.9, 1.75, smooth(1.2, 1.9, wide));
      this.camLook.set(d.x - 1, d.y + (portrait ? -2 : -0.42), d.z + side);
      this.camFov = portrait ? 52 : 40;
      camera.position.copy(this.camPos);
      camera.lookAt(this.camLook);
    } else if (this.phase === "play") {
      const target = this.active;
      const k = this.hold;
      const speed = drone.speed;
      let yaw = drone.yaw;
      if (target) yaw = Math.atan2(-(target.focus.z - drone.position.z), target.focus.x - drone.position.x);
      this.camYaw += wrapAngle(yaw - this.camYaw) * (1 - Math.exp(-(3.4 + k * 2) * real));
      const dist = (portrait ? 15 : 12.6) * lerp(1, 0.86, k) + speed * 0.045;
      const high = lerp(portrait ? 5.4 : 4.3, portrait ? 6 : 3.6, k);
      const fx = Math.cos(this.camYaw);
      const fz = -Math.sin(this.camYaw);
      // cât se filmează, camera stă peste umărul dronei: subiectul rămâne la vedere, drona în colț
      const over = (portrait ? 1.6 : 4.6) * k;
      const want = new THREE.Vector3(drone.position.x - fx * dist - fz * over, drone.position.y + high, drone.position.z - fz * dist + fx * over);
      // să nu intre în clădiri: urcă peste ele
      const top = this.world.city.solids.topAt(want.x, want.z, 1.4, want.y + 1.5);
      if (want.y < top + 1.4) want.y = Math.min(top + 1.4, drone.position.y + 13);
      const rate = this.stage < 1.6 ? 0 : 11;
      const look = new THREE.Vector3(drone.position.x + fx * 9, drone.position.y + 1.2 + drone.velocity.y * 0.12, drone.position.z + fz * 9);
      if (target) look.lerp(target.focus, (portrait ? 0.7 : 0.78) * k);
      const fov = (portrait ? 74 : lerp(66, 56, smooth(1.2, 2, wide))) + speed * 0.1 + drone.boost * 5 - k * (portrait ? 9 : 10);
      if (rate) {
        // urmărire elastică: rămâne puțin în urmă la accelerare
        this.camPos.x = damp(this.camPos.x, want.x, rate, real);
        this.camPos.z = damp(this.camPos.z, want.z, rate, real);
        this.camPos.y = damp(this.camPos.y, want.y, 6.5, real);
        this.camLook.lerp(look, 1 - Math.exp(-13 * real));
        this.camFov = damp(this.camFov, fov, 4, real);
      } else {
        const e = easeInOut(clamp(this.stage / 1.6));
        // ocolește drona pe o parte în timp ce ea se întoarce
        const swing = Math.sin(e * Math.PI) * 9;
        this.camPos.lerpVectors(this.from.p, want, e);
        this.camPos.z += swing;
        this.camPos.y += swing * 0.22;
        this.camLook.lerp(e < 0.6 ? drone.position : look, 1 - Math.exp(-(4 + e * 16) * real));
        this.camFov = lerp(this.from.fov, fov, e);
      }
      camera.position.copy(this.camPos);
      if (this.shake > 0.01 && !options.calm) {
        const s = this.shake * 0.7;
        camera.position.x += Math.sin(this.clock * 71) * s;
        camera.position.y += Math.sin(this.clock * 83 + 2) * s;
      }
      camera.lookAt(this.camLook);
      camera.rotateZ(clamp(-drone.yawRate * 0.035, -0.06, 0.06) * (1 - k) * (options.calm ? 0 : 1));
    } else {
      const time = options.calm ? 4.2 : 7.4;
      const t = this.phase === "results" ? 1 : clamp(this.stage / time);
      const e = easeInOut(t);
      const fov = 36;
      const half = Math.tan((fov / 2) * DEG);
      const span = portrait ? 0.93 * camera.aspect : Math.min(0.88, camera.aspect * 0.51); // cât din jumătatea înălțimii ocupă insula
      const height = (SHORE + 22) / (span * half);
      const y = this.from.p.y * Math.pow(height / Math.max(4, this.from.p.y), e);
      camera.position.set(lerp(this.from.p.x, 0, easeInOut(clamp(t * 1.35))), y, lerp(this.from.p.z, 0.01, easeInOut(clamp(t * 1.35))));
      const spin = (this.phase === "results" ? time + this.stage : this.stage) * (options.calm ? 0 : 0.006);
      const down = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, spin, "XYZ"));
      camera.quaternion.copy(this.from.q).slerp(down, easeInOut(clamp(t * 1.5)));
      this.camFov = lerp(this.from.fov, fov, e);
      this.camPos.copy(camera.position);
      this.world.u.uFog.value = 1 / lerp(1500, 90000, smooth(0.1, 0.75, t));
      // obiectivul stă în dreapta (sau sus, pe telefon), lângă rezultate
      const shift = easeInOut(clamp((t - 0.45) / 0.55));
      const { w, h } = this.size;
      if (shift > 0) camera.setViewOffset(w, h, portrait ? 0 : -w * this.offset.x * shift, portrait ? h * this.offset.y * shift : 0, w, h);
    }
    if (Math.abs(camera.fov - this.camFov) > 0.001) {
      camera.fov = this.camFov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
  // cât se mută obiectivul din centru la rezultate (fracțiuni din ecran); îl dă interfața
  offset = { x: 0.235, y: 0.25 };

  private shade(real: number) {
    const look = this.post.look;
    look.exposure = this.world.daylight.exposure;
    look.flash = damp(look.flash, 0, 5.5, real);
    look.glitch = Math.max(damp(look.glitch, 0, 5, real), this.phase === "play" ? (1 - this.drone.signal) * 0.8 : 0);
    if (look.glitch < 0.004) look.glitch = 0;
    look.warp = this.options.calm ? 0 : damp(look.warp, this.phase === "play" && this.drone.boost > 0 ? 1 : 0, 6, real);
    if (look.warp < 0.01) look.warp = 0;
    look.fade = Math.max(0, look.fade - real * 1.6);
    const bars = this.phase === "play" ? this.hold * (this.size.h > this.size.w ? 0.05 : 0.085) : 0;
    look.bars = damp(look.bars, bars, 8, real);
    if (look.bars < 0.001) look.bars = 0;
    look.vignette = damp(look.vignette, this.phase === "finale" || this.phase === "results" ? 0.12 : 0.34, 2, real);
    this.gates.mesh.visible = this.phase === "play";
    const m = this.marker;
    m.visible = this.phase === "play" && this.stage > 1.2;
    if (m.visible) {
      const p = this.drone.position;
      const ground = this.world.city.solids.topAt(p.x, p.z, 0, p.y);
      m.position.set(p.x, ground + 0.25, p.z);
      const s = 1.5 + clamp((p.y - ground) / 60) * 2.2;
      m.scale.set(s, 1, s);
      m.material.uniforms.k.value = 0.5 * smooth(2, 7, p.y - ground);
    }
  }

  private draw() {
    const { world, renderer, camera, drone } = this;
    this.frameCount++;
    const flying = this.phase === "menu" || this.phase === "play";
    const focus = flying ? (this.active ? drone.position.clone().lerp(this.active.focus, 0.6) : drone.position.clone().add(drone.forward.multiplyScalar(26)).setY(Math.max(0, drone.position.y - 12))) : camera.position.clone().setY(0);
    const every = this.options.mobile ? 2 : 1;
    this.post.mark("umbre");
    if (this.frameCount % every === 0 || this.frameCount < 4) world.renderShadow(renderer, focus, this.frameCount % (this.options.mobile ? 80 : 30) === 0 || this.frameCount < 4);
    this.post.mark("cer");
    this.sky.update(renderer, this.day);
    world.update(this.clock, camera, this.size.h * this.size.dpr * this.size.scale);
    this.u.uFrame.value = this.quality.fine && !this.options.calm ? (this.frameCount % 32) * 5.588238 : 0;
    const shine = flying ? 1 : this.phase === "finale" ? 1 - smooth(0.6, 2.4, this.stage) : 0; // de sus nu se mai vede
    if (this.effects >= 2 && shine > 0.01) {
      this.post.mark("oglinda");
      this.mirror.render(renderer, world.scene, camera, shine);
    } else this.mirror.off();
    this.post.render(world.scene, camera, this.clock);
  }

  // ---------------------------------------------------------------- ce află interfața
  private report() {
    const { hud, drone, camera, world } = this;
    const p = drone.position;
    hud.seconds = this.run;
    hud.battery = clamp(this.charge / this.capacity);
    hud.left = Math.max(0, this.charge);
    hud.speed = drone.velocity.length();
    hud.altitude = Math.max(0, p.y - world.city.solids.topAt(p.x, p.z, 0, p.y) - 1.35);
    hud.heading = ((90 - drone.yaw / DEG) % 360 + 360) % 360;
    hud.score = this.score;
    hud.streak = this.sinceShot < 15 ? this.streak : 0;
    hud.signal = drone.signal;
    hud.sun = clamp((world.daylight.elevation + 0.9) / 14.4);
    hud.boost = drone.boost;
    hud.markers.length = 0;
    const v = new THREE.Vector3();
    const project = (q: THREE.Vector3) => {
      v.copy(q).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > -0.1;
      const vx = v.x;
      const vy = v.y;
      v.applyMatrix4(camera.projectionMatrix);
      return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5, behind, angle: Math.atan2(-vy, vx) };
    };
    if (this.phase === "play") {
      for (const s of world.scenes.shots) {
        const listed = this.isListed(s.id);
        if (this.done.has(s.id) || (!listed && p.distanceTo(s.focus) > 150)) continue;
        const q = project(s.focus);
        const inside = !q.behind && q.x > 0.04 && q.x < 0.96 && q.y > 0.1 && q.y < 0.9;
        hud.markers.push({ id: s.id, x: q.x, y: q.y, visible: inside, angle: q.angle, bearing: 90 - Math.atan2(p.z - s.focus.z, s.focus.x - p.x) / DEG, distance: p.distanceTo(s.focus), main: s.id === this.mainId, listed });
      }
    }
    const r = hud.rec;
    r.on = Boolean(this.active);
    r.rolling = this.rolling;
    r.progress = clamp(this.progress);
    if (this.active) {
      const s = this.active;
      const q = project(s.focus);
      const far = camera.position.distanceTo(s.focus);
      const px = (s.size / far / Math.tan((camera.fov * DEG) / 2)) * 0.5;
      r.x = q.x;
      r.y = q.y;
      r.h = clamp(px * 2, 0.08, 0.5);
      r.w = clamp((px * 2 * 1.25) / camera.aspect, 0.1, 0.76);
      r.id = s.id;
      r.perfect = this.isPerfect(s);
      r.move = this.moveFor(s);
      r.moved = this.take.moved;
    }
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.input.dispose();
    this.sound.dispose();
    this.drone.dispose();
    this.post.dispose();
    this.stillPost.dispose();
    this.stillTarget.dispose();
    this.mirror.dispose();
    this.sky.dispose();
    this.assets.release();
    this.world.dispose();
    this.world.release();
    this.renderer.dispose();
  }
}

// Inelul de pe jos care arată deasupra cui e drona
function groundMarker() {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 } },
      ...GLOW,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `precision highp float; varying vec2 vUv; uniform float k;
        void main() {
          float r = length(vUv), a = atan(vUv.y, vUv.x);
          float ring = smoothstep(.09, .03, abs(r - .86)) * step(.32, fract(a / ${TAU.toFixed(5)} * 4. + .16));
          float dot = smoothstep(.13, .07, r);
          gl_FragColor = vec4((vec3(1., .93, .82) * ring + vec3(1., .22, .1) * dot * 1.4) * k, 1.);
        }`,
    })
  );
  mesh.renderOrder = 5;
  mesh.visible = false;
  return mesh;
}
