import type { Controls } from "./drone";
import { clamp, damp } from "./math";

// Comenzile: taste, manetă de joc (ca o telecomandă reală, Mode 2) și stick-urile de pe ecran

// Tastatura e împărțită ca ecranul telefonului: stânga (WASD) zboară și întoarce, dreapta (săgețile sus și jos) urcă și
// coboară. Restul tastelor sunt variante care nu apar în legendă.
const KEYS: Record<string, [keyof Controls, number]> = {
  KeyW: ["forward", 1],
  KeyS: ["forward", -1],
  KeyA: ["turn", 1], ArrowLeft: ["turn", 1],
  KeyD: ["turn", -1], ArrowRight: ["turn", -1],
  ArrowUp: ["lift", 1], Space: ["lift", 1], KeyE: ["lift", 1],
  ArrowDown: ["lift", -1], ShiftLeft: ["lift", -1], ShiftRight: ["lift", -1], KeyQ: ["lift", -1], KeyC: ["lift", -1],
};

export class Input {
  readonly touch: Controls = { forward: 0, turn: 0, lift: 0, strafe: 0 };
  readonly now: Controls = { forward: 0, turn: 0, lift: 0, strafe: 0 };
  active = false; // tastele sunt luate doar cât se zboară
  onPause: () => void = () => {};
  onMute: () => void = () => {};
  used = { forward: false, turn: false, lift: false };
  private held = new Set<string>();
  private keys: Controls = { forward: 0, turn: 0, lift: 0, strafe: 0 }; // tastele, urcate lin: o atingere scurtă întoarce puțin
  private padPause = false;

  private down = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === "KeyM" && !e.repeat) return this.onMute();
    if ((e.code === "Escape" || e.code === "KeyP") && !e.repeat) return this.onPause();
    if (!this.active || !KEYS[e.code]) return;
    e.preventDefault();
    this.held.add(e.code);
  };
  private up = (e: KeyboardEvent) => this.held.delete(e.code);
  private clear = () => this.held.clear();

  constructor() {
    window.addEventListener("keydown", this.down);
    window.addEventListener("keyup", this.up);
    window.addEventListener("blur", this.clear);
  }

  read(dt: number): Controls {
    const c = this.now;
    c.forward = this.touch.forward;
    c.turn = this.touch.turn;
    c.lift = this.touch.lift;
    c.strafe = this.touch.strafe;
    const want: Controls = { forward: 0, turn: 0, lift: 0, strafe: 0 };
    for (const code of this.held) {
      const [axis, v] = KEYS[code];
      want[axis] = clamp(want[axis] + v, -1, 1);
    }
    for (const k of ["forward", "turn", "lift"] as const) {
      this.keys[k] = damp(this.keys[k], want[k], want[k] ? 7 : 16, dt);
      if (Math.abs(this.keys[k]) < 0.01) this.keys[k] = 0;
      c[k] += this.keys[k];
    }
    const pad = typeof navigator.getGamepads === "function" ? Array.from(navigator.getGamepads()).find((p) => p?.connected && p.axes.length >= 4) : null;
    if (pad) {
      const axis = (i: number) => (Math.abs(pad.axes[i]) < 0.12 ? 0 : pad.axes[i]);
      c.turn -= axis(0);
      c.lift -= axis(1);
      c.strafe += axis(2);
      c.forward -= axis(3);
      const pressed = Boolean(pad.buttons[9]?.pressed);
      if (pressed && !this.padPause) this.onPause();
      this.padPause = pressed;
    }
    for (const k of ["forward", "turn", "lift", "strafe"] as const) c[k] = clamp(c[k], -1, 1);
    if (Math.abs(c.forward) > 0.3) this.used.forward = true;
    if (Math.abs(c.turn) > 0.3) this.used.turn = true;
    if (Math.abs(c.lift) > 0.3) this.used.lift = true;
    return c;
  }
  // A atins jucătorul vreo comandă de la decolare?
  get started() {
    return this.used.forward || this.used.turn || this.used.lift;
  }
  reset() {
    this.held.clear();
    for (const c of [this.touch, this.keys]) Object.assign(c, { forward: 0, turn: 0, lift: 0, strafe: 0 });
    this.used = { forward: false, turn: false, lift: false };
  }
  dispose() {
    window.removeEventListener("keydown", this.down);
    window.removeEventListener("keyup", this.up);
    window.removeEventListener("blur", this.clear);
  }
}
