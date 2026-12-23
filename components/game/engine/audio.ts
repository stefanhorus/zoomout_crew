import { clamp, damp, lerp } from "./math";
import type { Phase } from "./game";
import type { PlaceId } from "./layout";

// Sunetul, făcut pe loc din oscilatoare și zgomot (fără fișiere și fără drepturi de autor): elicele, vântul, declanșatorul
// și câte o piesă pentru fiecare oraș, care se umple pe măsură ce prinzi cadre. Cât se filmează, muzica trece „sub apă”.

const MUTE_KEY = "zc_game_muted";
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface Song {
  bpm: number;
  swing: number; // cu cât întârzie șaisprezecimile impare
  chords: Array<{ bass: number; notes: number[] }>; // câte două măsuri fiecare
  scale: number[]; // notele clopoțeilor
  kick: number[];
  clap: number[];
  open: number[]; // fusul
  bass: number[]; // 16 pași: nota față de fundamentală, -1 = pauză
  stab: number[];
  twang?: boolean; // chitară în loc de pian electric
}
const _ = -1;
const SONGS: Record<PlaceId, Song> = {
  // deep house: Dm9 | B♭maj9 | Fmaj9 | Cadd9
  cluj: {
    bpm: 118, swing: 0,
    chords: [{ bass: 38, notes: [57, 60, 64, 65, 69] }, { bass: 34, notes: [57, 60, 62, 65, 69] }, { bass: 41, notes: [57, 60, 64, 67, 69] }, { bass: 36, notes: [55, 60, 62, 64, 67] }],
    scale: [74, 77, 79, 81, 84, 86, 89, 91, 93, 96],
    kick: [0, 4, 8, 12], clap: [4, 12], open: [2, 6, 10, 14], bass: [0, _, _, 0, _, _, 12, _, _, _, 0, _, _, 7, _, _], stab: [3, 6, 11, 14],
  },
  // UK garage: Am9 | Fmaj9 | Dm9 | Em7
  london: {
    bpm: 131, swing: 0.2,
    chords: [{ bass: 33, notes: [55, 59, 60, 64, 67] }, { bass: 41, notes: [57, 60, 64, 67, 69] }, { bass: 38, notes: [57, 60, 64, 65, 69] }, { bass: 40, notes: [55, 59, 62, 64, 67] }],
    scale: [76, 79, 81, 84, 86, 88, 91, 93, 96, 98],
    kick: [0, 10], clap: [4, 12], open: [2, 6, 14], bass: [0, _, _, 12, _, _, 0, _, _, _, 0, 10, _, _, 7, _], stab: [2, 5, 9, 13],
  },
  // drum prin deșert: Em7 | G | D | A
  west: {
    bpm: 104, swing: 0.08,
    chords: [{ bass: 40, notes: [55, 59, 62, 64, 71] }, { bass: 43, notes: [55, 59, 62, 67, 71] }, { bass: 38, notes: [57, 62, 66, 69, 74] }, { bass: 45, notes: [57, 61, 64, 69, 73] }],
    scale: [76, 79, 81, 83, 86, 88, 91, 93, 95, 98],
    kick: [0, 7, 8], clap: [4, 12], open: [2, 6, 10, 14], bass: [0, _, _, _, _, _, 7, _, 0, _, _, _, _, 7, 12, _], stab: [0, 3, 6, 8, 11, 14], twang: true,
  },
};

export interface SoundState {
  speed: number;
  climb: number;
  tempo: number;
  night: number;
  shots: number;
  phase: Phase;
  urgency: number;
  near: number;
}

export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private filter!: BiquadFilterNode;
  private thin!: BiquadFilterNode;
  private pump!: GainNode;
  private drums!: GainNode;
  private sfx!: GainNode;
  private echo!: GainNode;
  private hall!: GainNode;
  private noise!: AudioBuffer;
  private rotor!: { a: OscillatorNode; b: OscillatorNode; gain: GainNode; tone: BiquadFilterNode; hiss: GainNode };
  private wind!: { gain: GainNode; tone: BiquadFilterNode };
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private song = SONGS.cluj;
  private delay: DelayNode | null = null;
  private state: SoundState = { speed: 0, climb: 0, tempo: 1, night: 0, shots: 0, phase: "menu", urgency: 0, near: 0 };
  private level = 0;
  private ticked = 0;
  private lastBeep = 0;
  private ducked = false;
  private onVisible = () => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend();
    else if (!this.ducked) void this.ctx.resume();
  };

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // fără localStorage pornim cu sunet
    }
  }

  private get sixteenth() {
    return 60 / this.song.bpm / 4;
  }
  // Fiecare oraș are piesa lui
  setPlace(place: PlaceId) {
    this.song = SONGS[place];
    this.step = 0;
    if (this.delay) this.delay.delayTime.value = this.sixteenth * 3;
  }
  // Se cheamă la primul click (browserele nu lasă sunetul să pornească singur)
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    const gain = (v: number, to?: AudioNode) => {
      const g = ctx.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    const biquad = (type: BiquadFilterType, f: number, q = 0.7) => {
      const n = ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      return n;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    limiter.connect(ctx.destination);
    this.master = gain(this.muted ? 0 : 0.9, limiter);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // ecoul sălii: zgomot care se stinge
    const reverb = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        low += (Math.random() * 2 - 1 - low) * lerp(0.6, 0.12, t);
        d[i] = low * Math.pow(1 - t, 2.6);
      }
    }
    reverb.buffer = impulse;
    reverb.connect(gain(0.9, this.master));
    this.hall = gain(1, reverb);

    this.filter = biquad("lowpass", 900, 0.8);
    this.thin = biquad("highpass", 28, 0.5);
    this.music = gain(0.0001, this.filter);
    this.filter.connect(this.thin);
    this.thin.connect(this.master);
    this.thin.connect(gain(0.2, this.hall));
    this.pump = gain(1, this.music);
    this.drums = gain(1, this.music);
    // delay pe optime cu punct, pentru acordurile scurte
    const delay = ctx.createDelay(1);
    this.delay = delay;
    delay.delayTime.value = this.sixteenth * 3;
    const back = gain(0.36, delay);
    const dull = biquad("lowpass", 2300);
    delay.connect(dull);
    dull.connect(back);
    dull.connect(gain(0.5, this.pump));
    this.echo = gain(0.5, delay);

    this.sfx = gain(0.85, this.master);
    this.sfx.connect(gain(0.22, this.hall));

    // elicele și vântul merg tot timpul, doar se schimbă
    const tone = biquad("lowpass", 700, 1.2);
    const rg = gain(0, this.sfx);
    tone.connect(rg);
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = b.type = "sawtooth";
    a.frequency.value = 96;
    b.frequency.value = 193.5;
    a.connect(tone);
    b.connect(gain(0.5, tone));
    a.start();
    b.start();
    const loop = () => {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.start();
      return s;
    };
    const hissTone = biquad("bandpass", 2600, 0.9);
    const hiss = gain(0, this.sfx);
    loop().connect(hissTone);
    hissTone.connect(hiss);
    this.rotor = { a, b, gain: rg, tone, hiss };
    const windTone = biquad("bandpass", 520, 0.6);
    const wg = gain(0, this.sfx);
    loop().connect(windTone);
    windTone.connect(wg);
    this.wind = { gain: wg, tone: windTone };

    this.nextTime = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 30);
    document.addEventListener("visibilitychange", this.onVisible);
  }

  setMuted(on: boolean) {
    this.muted = on;
    try {
      localStorage.setItem(MUTE_KEY, on ? "1" : "0");
    } catch {}
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : 0.9, this.ctx.currentTime, 0.04);
  }
  duck(on: boolean) {
    this.ducked = on;
    if (!this.ctx) return;
    if (on) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      window.setTimeout(() => this.ducked && void this.ctx?.suspend(), 260);
    } else {
      void this.ctx.resume();
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.08);
    }
  }

  update(s: SoundState, real: number) {
    this.state = s;
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const flying = s.phase === "play";
    const slow = clamp((1 - s.tempo) / 0.5);
    const power = clamp(s.speed / 34);
    const near = 0.06;
    this.rotor.a.frequency.setTargetAtTime((88 + power * 46 + Math.max(0, s.climb) * 1.7) * lerp(1, 0.62, slow), t, near);
    this.rotor.b.frequency.setTargetAtTime((177.4 + power * 95 + Math.max(0, s.climb) * 3.6) * lerp(1, 0.62, slow), t, near);
    this.rotor.tone.frequency.setTargetAtTime(480 + power * 900, t, near);
    this.rotor.gain.gain.setTargetAtTime(flying ? 0.02 + power * 0.014 : 0, t, flying ? 0.12 : 0.5);
    this.rotor.hiss.gain.setTargetAtTime(flying ? 0.005 + power * 0.006 : 0, t, 0.15);
    this.wind.gain.gain.setTargetAtTime(flying ? power * power * 0.07 * (1 - slow * 0.6) : 0, t, 0.18);
    this.wind.tone.frequency.setTargetAtTime(360 + power * 640, t, 0.2);

    const target = s.phase === "menu" ? 0.16 : s.phase === "play" ? 0.34 + s.near * 0.08 : s.phase === "finale" ? 0.34 : 0.4;
    this.level = damp(this.level, target, 1.6, real);
    this.music.gain.setTargetAtTime(this.level, t, 0.05);
    const open = s.phase === "play" ? 12000 + Math.min(s.shots, 6) * 1000 : 1700;
    this.filter.frequency.setTargetAtTime(lerp(open, 380, slow), t, slow > 0.3 ? 0.09 : 0.16);
    this.filter.Q.setTargetAtTime(0.7 + slow * 3, t, 0.1);
    this.thin.frequency.setTargetAtTime(28 + s.urgency * 260, t, 0.2);
    if (flying && s.urgency > 0) {
      const gap = lerp(1.1, 0.42, s.urgency);
      if (t - this.lastBeep > gap) {
        this.lastBeep = t;
        this.tone(1180, 0.07, 0.05, "square", t, this.sfx);
      }
    }
  }

  // ---------------------------------------------------------------- piesa
  private schedule() {
    const { ctx } = this;
    if (!ctx || ctx.state !== "running") return;
    if (this.nextTime < ctx.currentTime - 0.3) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.14) {
      this.play(this.step, this.nextTime + (this.step % 2 ? this.song.swing * this.sixteenth : 0));
      this.nextTime += this.sixteenth;
      this.step = (this.step + 1) % 128;
    }
  }
  private play(step: number, t: number) {
    const { state, song } = this;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = song.chords[Math.floor(bar / 2)];
    const beat = state.phase === "play";
    const shots = state.shots;
    if (step % 32 === 0) this.pad(chord.notes, t, this.sixteenth * 32);
    if (beat) {
      if (song.kick.includes(s)) this.kick(t);
      if (song.open.includes(s)) this.hat(t, 0.2, 0.07);
      else if (shots > 2) this.hat(t, s % 2 ? 0.05 : 0.08, 0.032);
      if (shots > 0 && song.clap.includes(s)) this.clap(t);
      if (song.bass[s] >= 0) this.bass(hz(chord.bass + song.bass[s]), t, s === 0 ? 0.3 : 0.2);
      const at = song.stab.indexOf(s);
      if (at >= 0 && song.twang) this.twang(hz(chord.notes[(at * 2 + bar) % 5] + (at === 4 ? 12 : 0)), t, shots > 0 || bar % 2 ? 0.1 : 0.06);
      else if (at >= 0 && (shots > 0 || bar % 2)) this.stab(chord.notes, t, at % 2 ? 0.085 : 0.065);
      if (shots > 3) {
        const note = chord.notes[[0, 2, 4, 1, 3, 2, 4, 3][s % 8]] + 12;
        if (s % 2 === 0) this.tone(hz(note), 0.045, 0.16, "triangle", t, this.echo);
      }
    } else if (s === 0 || s === 7 || (s === 10 && bar % 2)) {
      const f = hz(chord.notes[(bar + s) % 5] + (song.twang ? 0 : 12));
      if (song.twang) this.twang(f, t, 0.045);
      else this.stab([chord.notes[(bar + s) % 5] + 12], t, 0.03);
    }
  }
  // coardă ciupită, cu puțin tremur
  private twang(f: number, t: number, power: number) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 2.4;
    tone.frequency.setValueAtTime(Math.min(5200, f * 11), t);
    tone.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.42);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(power, t + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0004, t + 0.95);
    tone.connect(out);
    out.connect(this.pump);
    out.connect(this.echo);
    const shake = ctx.createOscillator();
    const depth = ctx.createGain();
    shake.frequency.value = 5.4;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.009, t + 0.3);
    shake.connect(depth);
    for (const [type, k] of [["sawtooth", 1], ["square", 2.002]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f * k * 1.012, t);
      o.frequency.exponentialRampToValueAtTime(f * k, t + 0.05);
      g.gain.value = k > 1 ? 0.16 : 0.7;
      depth.connect(o.frequency);
      o.connect(g);
      g.connect(tone);
      o.start(t);
      o.stop(t + 1);
    }
    shake.start(t);
    shake.stop(t + 1);
  }
  private pad(notes: number[], t: number, length: number) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.9;
    tone.frequency.setValueAtTime(420, t);
    tone.frequency.linearRampToValueAtTime(1250, t + length * 0.55);
    tone.frequency.linearRampToValueAtTime(520, t + length);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.046, t + 0.7);
    out.gain.setValueAtTime(0.046, t + length - 0.3);
    out.gain.linearRampToValueAtTime(0, t + length + 0.9);
    tone.connect(out);
    out.connect(this.pump);
    for (const n of notes) {
      for (const d of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n - (d > 0 ? 0 : 12 * Number(n > 66)));
        o.detune.value = d;
        o.connect(tone);
        o.start(t);
        o.stop(t + length + 1);
      }
    }
  }
  // acord scurt, ca de pian electric
  private stab(notes: number[], t: number, power: number) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(power, t + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0004, t + 0.55);
    out.connect(this.pump);
    out.connect(this.echo);
    for (const n of notes) {
      const f = hz(n);
      const o = ctx.createOscillator();
      const m = ctx.createOscillator();
      const mg = ctx.createGain();
      o.frequency.value = f;
      m.frequency.value = f * 2;
      mg.gain.setValueAtTime(f * 1.1, t);
      mg.gain.exponentialRampToValueAtTime(f * 0.02, t + 0.22);
      m.connect(mg);
      mg.connect(o.frequency);
      o.connect(out);
      for (const x of [o, m]) {
        x.start(t);
        x.stop(t + 0.6);
      }
    }
  }
  private bass(f: number, t: number, length: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const h = ctx.createOscillator();
    const g = ctx.createGain();
    const hg = ctx.createGain();
    o.type = "sine";
    h.type = "triangle";
    o.frequency.value = f;
    h.frequency.value = f * 2;
    hg.gain.value = 0.22;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.012);
    g.gain.setTargetAtTime(0, t + length * 0.6, 0.05);
    o.connect(g);
    h.connect(hg);
    hg.connect(g);
    g.connect(this.pump);
    for (const x of [o, h]) {
      x.start(t);
      x.stop(t + length + 0.3);
    }
  }
  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(152, t);
    o.frequency.exponentialRampToValueAtTime(47, t + 0.085);
    g.gain.setValueAtTime(0.62, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g);
    g.connect(this.drums);
    o.start(t);
    o.stop(t + 0.32);
    // restul muzicii „respiră” sub kick
    this.pump.gain.setTargetAtTime(0.42, t, 0.006);
    this.pump.gain.setTargetAtTime(1, t + 0.07, 0.085);
  }
  private burst(t: number, type: BiquadFilterType, f: number, q: number, power: number, decay: number, out: AudioNode) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    const tone = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = this.noise;
    tone.type = type;
    tone.frequency.value = f;
    tone.Q.value = q;
    g.gain.setValueAtTime(power, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    s.connect(tone);
    tone.connect(g);
    g.connect(out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + decay + 0.02);
    return tone;
  }
  private hat(t: number, power: number, decay: number) {
    this.burst(t, "highpass", 7600, 0.8, power, decay, this.drums);
  }
  private clap(t: number) {
    for (const d of [0, 0.011, 0.023]) this.burst(t + d, "bandpass", 1750, 0.9, 0.24, d > 0.02 ? 0.17 : 0.02, this.drums);
  }
  private tone(f: number, power: number, decay: number, type: OscillatorType, t: number, out: AudioNode, to = f) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + decay);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(power, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0004, t + decay);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + decay + 0.03);
  }

  // ---------------------------------------------------------------- efectele
  private fx(play: (t: number) => void) {
    if (this.ctx && this.ctx.state === "running") play(this.ctx.currentTime + 0.002);
  }
  lock() {
    this.ticked = 0;
    this.fx((t) => {
      this.tone(988, 0.07, 0.07, "sine", t, this.sfx);
      this.tone(1480, 0.07, 0.11, "sine", t + 0.075, this.sfx);
    });
  }
  // pornește filmarea
  roll() {
    this.fx((t) => this.tone(1976, 0.06, 0.09, "sine", t, this.sfx));
  }
  release() {
    this.fx((t) => this.tone(620, 0.04, 0.12, "sine", t, this.sfx, 410));
  }
  rec(progress: number) {
    const n = Math.floor(progress * 7);
    if (n > this.ticked && progress < 1) {
      this.ticked = n;
      this.fx((t) => this.tone(1480 + n * 60, 0.028, 0.035, "sine", t, this.sfx));
    }
  }
  // mișcarea cerută de regizor e făcută
  cue() {
    this.fx((t) => {
      this.bell(hz(this.song.scale[5]), t, 0.05);
      this.bell(hz(this.song.scale[8]), t + 0.06, 0.05);
    });
  }
  shutter(streak: number) {
    this.ticked = 0;
    this.fx((t) => {
      // oglinda sus, oglinda jos
      this.burst(t, "bandpass", 3200, 0.8, 0.5, 0.032, this.sfx);
      this.burst(t + 0.004, "lowpass", 900, 0.7, 0.45, 0.05, this.sfx);
      this.burst(t + 0.082, "bandpass", 2300, 0.8, 0.36, 0.045, this.sfx);
      const root = Math.min(streak - 1, 5);
      [0, 2, 4].forEach((k, i) => this.bell(hz(this.song.scale[Math.min(root + k, this.song.scale.length - 1)]), t + 0.13 + i * 0.07, 0.075));
    });
  }
  gate(count: number) {
    this.fx((t) => {
      this.bell(hz(this.song.scale[(count - 1) % this.song.scale.length]), t, 0.1);
      const tone = this.burst(t, "bandpass", 500, 1.4, 0.3, 0.5, this.sfx);
      tone.frequency.setValueAtTime(420, t);
      tone.frequency.exponentialRampToValueAtTime(3400, t + 0.24);
      tone.frequency.exponentialRampToValueAtTime(700, t + 0.5);
    });
  }
  private bell(f: number, t: number, power: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const m = ctx.createOscillator();
    const mg = ctx.createGain();
    const g = ctx.createGain();
    o.frequency.value = f;
    m.frequency.value = f * 3.01;
    mg.gain.setValueAtTime(f * 1.6, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(power, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0003, t + 1);
    m.connect(mg);
    mg.connect(o.frequency);
    o.connect(g);
    g.connect(this.sfx);
    for (const x of [o, m]) {
      x.start(t);
      x.stop(t + 1.05);
    }
  }
  hit(k: number) {
    this.fx((t) => {
      this.tone(130, 0.5 * (0.5 + k * 0.5), 0.3, "sine", t, this.sfx, 42);
      this.burst(t, "lowpass", 1500, 0.8, 0.4, 0.16, this.sfx);
      for (let i = 0; i < 5; i++) this.burst(t + 0.05 + i * 0.045, "highpass", 2600, 0.6, 0.12 * Math.random() + 0.05, 0.022, this.sfx);
    });
  }
  click() {
    this.fx((t) => this.tone(1240, 0.04, 0.05, "sine", t, this.sfx));
  }
  // ridicarea camerei: un vuiet care crește, apoi o lovitură joasă când se aprinde ochiul
  finale() {
    this.fx((t) => {
      const ctx = this.ctx!;
      const s = ctx.createBufferSource();
      const tone = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = this.noise;
      s.loop = true;
      tone.type = "bandpass";
      tone.Q.value = 1.6;
      tone.frequency.setValueAtTime(180, t);
      tone.frequency.exponentialRampToValueAtTime(2600, t + 3.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 3.5);
      g.gain.linearRampToValueAtTime(0.0001, t + 4.3);
      s.connect(tone);
      tone.connect(g);
      g.connect(this.sfx);
      s.start(t);
      s.stop(t + 4.4);
      this.tone(98, 0.36, 1.9, "sine", t + 3.7, this.sfx, 36);
      this.song.chords[0].notes.forEach((n, i) => this.bell(hz(n + 12), t + 3.75 + i * 0.09, 0.06));
    });
  }

  dispose() {
    window.clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.onVisible);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
