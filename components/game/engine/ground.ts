import * as THREE from "three";
import type { City } from "./city";
import { blade, canalLines } from "./city";
import {
  AVENUES, CANAL_AXIS, EYE_H, EYE_W, IRIS, MAP_SIZE, PUPIL, RINGS, ROAD_CAR, ROAD_IN, ROAD_MID, ROAD_OUT, SHORE, SPOTS,
  eyeZ, groundHeight, polar,
} from "./layout";
import { DEG, TAU, fbm, rng } from "./math";

// Pământul: un disc care urmează relieful, vopsit cu o hartă desenată aici în canvas (drumuri, curți, câmpuri, inelul de
// zoom cu distanțele focale) și luminat seara de o a doua hartă, cu lumina felinarelor.

const FOCAL = ["18", "24", "35", "50", "70", "105", "135", "200", "MM"];

function canvas(px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const ctx = c.getContext("2d", { willReadFrequently: false })!;
  const s = px / MAP_SIZE;
  ctx.setTransform(s, 0, 0, s, px / 2, px / 2); // de aici se desenează în metri, cu centrul insulei în (0, 0)
  ctx.lineCap = "butt";
  return [c, ctx] as const;
}
type Ctx = CanvasRenderingContext2D;

const disc = (ctx: Ctx, x: number, z: number, r: number, fill: string | CanvasGradient) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, z, r, 0, TAU);
  ctx.fill();
};
const circle = (ctx: Ctx, r: number, width: number, stroke: string, dash: number[] = []) => {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
};
const soft = (ctx: Ctx, x: number, z: number, r: number, color: string, inner = 0.35) => {
  const g = ctx.createRadialGradient(x, z, r * inner, x, z, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  disc(ctx, x, z, r, g);
};
const line = (ctx: Ctx, points: Array<[number, number]>, width: number, stroke: string, dash: number[] = []) => {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  points.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  ctx.stroke();
  ctx.setLineDash([]);
};
const eyePath = (ctx: Ctx, grow = 0) => {
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const x = -EYE_W + (2 * EYE_W * i) / 80;
    ctx.lineTo(x, eyeZ(x) + grow);
  }
  for (let i = 80; i >= 0; i--) {
    const x = -EYE_W + (2 * EYE_W * i) / 80;
    ctx.lineTo(x, -eyeZ(x) - grow);
  }
  ctx.closePath();
};

function road(ctx: Ctx, r: number, width: number) {
  circle(ctx, r, width + 3, "#968c7c");
  circle(ctx, r, width, "#56545a");
  circle(ctx, r + width / 2 - 0.5, 0.28, "rgba(240,234,222,.55)");
  circle(ctx, r - width / 2 + 0.5, 0.28, "rgba(240,234,222,.55)");
  circle(ctx, r, 0.3, "rgba(240,234,222,.75)", [3, 4.5]);
}

export function paintMap(px: number, city: City) {
  const [c, ctx] = canvas(px);
  const r = rng(77);
  ctx.fillStyle = "#7c8550";
  ctx.fillRect(-MAP_SIZE / 2, -MAP_SIZE / 2, MAP_SIZE, MAP_SIZE);
  // pete de iarbă, mai uscată sau mai verde
  for (let i = 0; i < 520; i++) {
    const p = polar(r.range(0, 360), Math.sqrt(r.next()) * SHORE);
    soft(ctx, p.x, p.z, r.range(12, 44), r.pick(["rgba(158,150,88,.34)", "rgba(98,116,64,.36)", "rgba(176,158,96,.28)", "rgba(88,108,60,.32)"]), 0.1);
  }
  // pădurea, canionul, zăpada de la poalele muntelui
  const f = polar(129, 238);
  soft(ctx, f.x, f.z, 88, "rgba(74,86,48,.85)", 0.3);
  const d = polar(17, 246);
  soft(ctx, d.x, d.z, 86, "rgba(206,146,92,1)", 0.62);
  for (let i = 0; i < 60; i++) {
    const p = polar(17 + r.range(-16, 16), r.range(200, 286));
    soft(ctx, p.x, p.z, r.range(4, 16), r.pick(["rgba(226,172,116,.45)", "rgba(166,102,66,.35)", "rgba(212,152,98,.4)"]), 0.1);
  }
  const s = polar(83, 240);
  soft(ctx, s.x, s.z, 66, "rgba(214,218,224,.95)", 0.5);

  // ogoarele din sud-vest: vie și floarea-soarelui
  const field = (deg: number, rad: number, w: number, h: number, turn: number, a: string, b: string, gap: number) => {
    const p = polar(deg, rad);
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    ctx.fillStyle = a;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    for (let y = -h / 2; y < h / 2; y += gap) {
      ctx.fillStyle = b;
      ctx.fillRect(-w / 2, y, w, gap * 0.52);
    }
    ctx.restore();
  };
  field(-163, 258, 44, 40, 0.3, "#6a6440", "#4d5c31", 2.6);
  field(-133, 262, 56, 34, -0.75, "#8a6a35", "#c89a34", 2.2);
  field(155, 262, 40, 34, -0.4, "#7a7147", "#8f7f4a", 3.2);
  field(-128, 212, 34, 26, -0.7, "#5f6338", "#4a5a30", 2.4);

  // cartierele: pământ mai cald sub case, apoi centrul pavat
  ctx.globalAlpha = 0.5;
  circle(ctx, 159, 40, "#97895f");
  circle(ctx, 118, 44, "#97895f");
  ctx.globalAlpha = 1;
  eyePath(ctx);
  ctx.fillStyle = "#a19684";
  ctx.fill();

  // străzile din centru
  for (const sx of [1, -1]) {
    for (let col = 0; col < 5; col++) {
      const x = (53 + (col * 2 + 1.5) * 14.6 + col * 5.2 + 2.6) * sx;
      const z = eyeZ(Math.abs(x)) - 9;
      if (z > 10) line(ctx, [[x, -z], [x, z]], 5, "#5a585d");
    }
  }
  line(ctx, [[-EYE_W + 14, 0], [EYE_W - 14, 0]], 15, "#98907f");
  line(ctx, [[-EYE_W + 14, 0], [EYE_W - 14, 0]], 10.5, "#56545a");
  line(ctx, [[-EYE_W + 14, 0], [EYE_W - 14, 0]], 0.3, "rgba(240,234,222,.8)", [3, 4.5]);
  line(ctx, [[0, -EYE_H + 6], [0, EYE_H - 6]], 9, "#98907f");
  line(ctx, [[0, -EYE_H + 6], [0, EYE_H - 6]], 6.4, "#56545a");

  // drumurile radiale și cele inelare
  for (const deg of AVENUES) {
    const a = polar(deg, EYE_H + 6);
    const b = polar(deg, deg === 90 || deg === 60 ? 200 : 284);
    line(ctx, [[a.x, a.z], [b.x, b.z]], 9, "#8d8474");
    line(ctx, [[a.x, a.z], [b.x, b.z]], 6.4, "#59575c");
    line(ctx, [[a.x, a.z], [b.x, b.z]], 0.25, "rgba(240,234,222,.6)", [2.4, 4]);
  }
  road(ctx, ROAD_IN, 7.4);
  road(ctx, ROAD_MID, 7.4);
  circle(ctx, ROAD_OUT, 2.6, "#a99d86");
  road(ctx, ROAD_CAR, 11);

  // irisul: diafragma cu șapte lamele, iar în mijloc pupila roșie
  disc(ctx, 0, 0, IRIS + 5.6, "#98907f");
  disc(ctx, 0, 0, IRIS + 2, "#56545a");
  disc(ctx, 0, 0, IRIS - 1.4, "#9f9684");
  for (let i = 0; i < 7; i++) {
    const [a, b] = blade(i);
    const [n, m] = blade((i + 1) % 7);
    ctx.fillStyle = i % 2 ? "#5b6640" : "#515c39";
    ctx.beginPath();
    ctx.moveTo(a.x, a.z);
    ctx.lineTo(b.x, b.z);
    const from = Math.atan2(b.z, b.x);
    const to = Math.atan2(m.z, m.x);
    ctx.arc(0, 0, IRIS - 2.2, from, to < from ? to + TAU : to);
    ctx.lineTo(n.x, n.z);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    const [a, b] = blade(i);
    line(ctx, [[a.x, a.z], [b.x, b.z]], 2.6, "#b9ad98");
  }
  disc(ctx, 0, 0, PUPIL + 1.6, "#c2b6a0");
  disc(ctx, 0, 0, PUPIL, "#7a2d20");

  // scenele: pista, clubul, curtea cu camionul, grădina
  paintTrack(ctx);
  paintYards(ctx, r);

  // umbra de contact de sub clădiri
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.75)";
  ctx.shadowBlur = (px / MAP_SIZE) * 3.4;
  ctx.fillStyle = "#3b3733";
  for (const p of city.footprints) {
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(-p.turn);
    ctx.fillRect(-p.w / 2, -p.d / 2, p.w, p.d);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(30,34,20,.34)";
  for (const t of city.trees) {
    ctx.beginPath();
    ctx.arc(t.x, t.z, t.size * 2.1, 0, TAU);
    ctx.fill();
  }

  // promenada: inelul de zoom, cu gradații și distanțe focale
  circle(ctx, 291.5, 17, "#222226");
  circle(ctx, 283, 0.7, "#b9ad98");
  for (let i = 0; i < 120; i++) {
    const deg = i * 3;
    const long = i % 5 === 0;
    const a = polar(deg, 299);
    const b = polar(deg, long ? 291.5 : 295.5);
    line(ctx, [[a.x, a.z], [b.x, b.z]], long ? 0.9 : 0.6, "#efe9dc");
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 6.4px Helvetica, Arial, sans-serif";
  for (let k = 0; k < 3; k++) {
    FOCAL.forEach((text, i) => {
      const deg = 150 - i * 12 - k * 120;
      const p = polar(deg, 287.4);
      ctx.save();
      ctx.translate(p.x, p.z);
      ctx.rotate((90 - deg) * DEG);
      ctx.fillStyle = text === "MM" ? "#ff4a2b" : "#efe9dc";
      ctx.fillText(text, 0, 0);
      ctx.restore();
    });
  }
  // gurile canalului
  ctx.fillStyle = "#968c7c";
  for (const sx of [1, -1]) ctx.fillRect(sx > 0 ? 280 : -SHORE, -CANAL_AXIS - 3, 20, CANAL_AXIS * 2 + 6);

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// Pista de atletism: turnă ovală, roșie, cu opt culoare
export const TRACK = { ...SPOTS.track, turn: -27 * DEG + Math.PI / 2, half: 21, radius: 17.5, lane: 1.22, lanes: 8 };
function oval(ctx: Ctx, half: number, r: number) {
  ctx.beginPath();
  ctx.arc(half, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.arc(-half, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
}
function paintTrack(ctx: Ctx) {
  const t = TRACK;
  ctx.save();
  ctx.translate(t.x, t.z);
  ctx.rotate(-t.turn);
  const outer = t.radius + t.lanes * t.lane;
  oval(ctx, t.half, outer + 7);
  ctx.fillStyle = "#7f7a70";
  ctx.fill();
  oval(ctx, t.half, outer);
  ctx.fillStyle = "#a63c28";
  ctx.fill();
  oval(ctx, t.half, t.radius);
  ctx.fillStyle = "#4f6b38";
  ctx.fill();
  ctx.save();
  oval(ctx, t.half, t.radius);
  ctx.clip();
  ctx.fillStyle = "rgba(120,150,80,.35)";
  for (let x = -48; x < 48; x += 8) ctx.fillRect(x, -30, 4, 60);
  ctx.restore();
  ctx.strokeStyle = "rgba(245,240,230,.85)";
  ctx.lineWidth = 0.22;
  for (let i = 0; i <= t.lanes; i++) {
    oval(ctx, t.half, t.radius + i * t.lane);
    ctx.stroke();
  }
  ctx.lineWidth = 0.35;
  ctx.strokeRect(-19, -13, 38, 26);
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 13);
  ctx.moveTo(4.5, 0);
  ctx.arc(0, 0, 4.5, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "#f5f0e6";
  ctx.fillRect(-18.6, t.radius, 0.6, t.lanes * t.lane); // linia de start
  ctx.restore();
}

function paintYards(ctx: Ctx, r: ReturnType<typeof rng>) {
  const yard = (p: { x: number; z: number }, w: number, h: number, turn: number, color: string, draw?: () => void) => {
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(turn);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 2.5);
    ctx.fill();
    draw?.();
    ctx.restore();
  };
  yard(SPOTS.club, 58, 50, (64 - 90) * DEG, "#38363b", () => {
    for (let i = 0; i < 40; i++) soft(ctx, r.range(-28, 28), r.range(-24, 24), r.range(1.5, 6), "rgba(18,17,20,.4)", 0.1);
  });
  yard(SPOTS.truck, 56, 46, (103 - 90) * DEG, "#5a5752", () => {
    ctx.strokeStyle = "rgba(240,234,222,.55)";
    ctx.lineWidth = 0.28;
    for (let x = -26; x <= 26; x += 5.2) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, 22);
      ctx.moveTo(x, -22);
      ctx.lineTo(x, -13);
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) soft(ctx, r.range(-26, 26), r.range(-22, 22), r.range(1, 4.5), "rgba(28,26,25,.4)", 0.1);
  });
  // Sun Garden: aleea cu gazon și rondul din fața casei
  yard(SPOTS.garden, 62, 46, (146 - 90) * DEG, "#4e6135", () => {
    ctx.strokeStyle = "#b3a68f";
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.arc(0, 4, 12, 0, TAU);
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -26);
    ctx.stroke();
    disc(ctx, 0, 4, 9.3, "#5f7a3d");
  });
}

// Lumina de seară pe pământ. În alfa stă înălțimea pământului (în sutimi din 100 m).
export function paintLight(px: number, city: City) {
  const [, ctx] = canvas(px);
  ctx.fillStyle = "#000";
  ctx.fillRect(-MAP_SIZE / 2, -MAP_SIZE / 2, MAP_SIZE, MAP_SIZE);
  ctx.globalCompositeOperation = "lighter";
  const g = city.lamps.build();
  const p = g.getAttribute("position");
  const col = g.getAttribute("color");
  const lamp = g.getAttribute("lamp");
  for (let i = 0; i < p.count; i++) {
    const above = p.getY(i) - groundHeight(p.getX(i), p.getZ(i));
    if (lamp.getZ(i) > 0.5 || above > 14) continue;
    const k = Math.min(1, 0.36 * lamp.getY(i));
    const rgb = [col.getX(i), col.getY(i), col.getZ(i)].map((v) => Math.round(255 * Math.sqrt(v) * k));
    soft(ctx, p.getX(i), p.getZ(i), 8 + above * 0.9, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`, 0);
  }
  g.dispose();
  // centrul strălucește în ansamblu
  ctx.save();
  eyePath(ctx, -6);
  ctx.clip();
  ctx.fillStyle = "rgba(255,160,90,.17)";
  ctx.fillRect(-EYE_W, -EYE_H, EYE_W * 2, EYE_H * 2);
  ctx.restore();
  // conturul roșu al ochiului și pupila
  const { outer, inner } = canalLines();
  for (const lineOf of [outer, inner]) {
    for (const side of [1, -1]) {
      const pts = lineOf.filter(([x]) => Math.abs(x) < EYE_W + 3).map(([x, z]): [number, number] => [x, z * side]);
      line(ctx, pts, 13, "rgba(255,60,28,.10)");
      line(ctx, pts, 8, "rgba(255,60,28,.12)");
      line(ctx, pts, 4, "rgba(255,66,34,.2)");
    }
  }
  soft(ctx, 0, 0, PUPIL + 16, "rgba(255,58,28,.85)", 0.3);
  // scenele
  soft(ctx, SPOTS.track.x, SPOTS.track.z, 58, "rgba(222,232,255,.78)", 0.5);
  soft(ctx, SPOTS.club.x, SPOTS.club.z, 34, "rgba(255,30,30,.7)", 0.1);
  soft(ctx, SPOTS.truck.x, SPOTS.truck.z, 26, "rgba(232,44,200,.5)", 0.05);
  soft(ctx, SPOTS.garden.x, SPOTS.garden.z, 28, "rgba(255,178,104,.5)", 0.1);
  soft(ctx, SPOTS.ski.x, SPOTS.ski.z, 24, "rgba(255,170,100,.2)", 0.1);
  soft(ctx, SPOTS.rooftop.x, SPOTS.rooftop.z, 26, "rgba(255,170,96,.5)", 0.1);

  const image = ctx.getImageData(0, 0, px, px).data;
  const data = new Uint8Array(px * px * 4);
  for (let j = 0; j < px; j++) {
    const z = ((j + 0.5) / px - 0.5) * MAP_SIZE;
    for (let i = 0; i < px; i++) {
      const k = (j * px + i) * 4;
      data[k] = image[k];
      data[k + 1] = image[k + 1];
      data[k + 2] = image[k + 2];
      const x = ((i + 0.5) / px - 0.5) * MAP_SIZE;
      data[k + 3] = z < 120 || x > 100 ? Math.min(255, Math.round(groundHeight(x, z) * 2.55)) : 0;
    }
  }
  const tex = new THREE.DataTexture(data, px, px, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Zgomot care se repetă fără cusături: RG = panta (pentru valuri), B = valoarea
export function noiseTexture(px = 256) {
  const v = new Float32Array(px * px);
  const wrap = (x: number, y: number, period: number, s: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = x - xi;
    const w = y - yi;
    const h = (i: number, j: number) => {
      let n = Math.imul(((i % period) + period) % period, 374761393) + Math.imul(((j % period) + period) % period, 668265263) + s * 1013;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const a = u * u * (3 - 2 * u);
    const b = w * w * (3 - 2 * w);
    return (h(xi, yi) * (1 - a) + h(xi + 1, yi) * a) * (1 - b) + (h(xi, yi + 1) * (1 - a) + h(xi + 1, yi + 1) * a) * b;
  };
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      let sum = 0;
      let amp = 0.5;
      let cells = 6;
      for (let o = 0; o < 5; o++) {
        sum += amp * wrap((x / px) * cells, (y / px) * cells, cells, o);
        amp *= 0.52;
        cells *= 2;
      }
      v[y * px + x] = sum / 0.98;
    }
  }
  const data = new Uint8Array(px * px * 4);
  const at = (x: number, y: number) => v[((y + px) % px) * px + ((x + px) % px)];
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const k = (y * px + x) * 4;
      data[k] = Math.max(0, Math.min(255, 127.5 + (at(x + 1, y) - at(x - 1, y)) * 1150));
      data[k + 1] = Math.max(0, Math.min(255, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 1150));
      data[k + 2] = Math.max(0, Math.min(255, at(x, y) * 255));
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, px, px, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Discul insulei, mai des unde e relief
export function groundMesh() {
  const radii = [0, 30, 60, 90, 120, 150, 180];
  for (let r = 190; r <= 300; r += 2.75) radii.push(r);
  const seg = 440;
  const pos: number[] = [];
  const index: number[] = [];
  for (const r of radii) {
    for (let i = 0; i < seg; i++) {
      const p = polar((i / seg) * 360, r);
      const jitter = r > 192 && r < 296 ? 1.1 : 0;
      const x = p.x + (fbm(p.x * 0.4, p.z * 0.4, 2) - 0.5) * jitter * 2;
      const z = p.z + (fbm(p.x * 0.4 + 40, p.z * 0.4, 2) - 0.5) * jitter * 2;
      pos.push(x, groundHeight(x, z), z);
    }
  }
  for (let j = 0; j < radii.length - 1; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i;
      const b = j * seg + ((i + 1) % seg);
      const c = a + seg;
      const d = b + seg;
      index.push(a, c, d, a, d, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Linii subțiri de lumină peste inele: se aprind doar la final, când camera se ridică și orașul devine obiectivul
export function lensLines() {
  const pos: number[] = [];
  const col: number[] = [];
  const paper = new THREE.Color("#f2eee6");
  const rec = new THREE.Color("#ff4a2b");
  const strip = (points: Array<[number, number]>, width: number, color: THREE.Color, k: number) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i];
      const [bx, bz] = points[i + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / len) * width * 0.5;
      const nz = ((bx - ax) / len) * width * 0.5;
      const v = [[ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz], [ax - nx, az - nz], [bx + nx, bz + nz], [ax + nx, az + nz]];
      for (const [x, z] of v) {
        pos.push(x, 0, z);
        col.push(color.r * k, color.g * k, color.b * k);
      }
    }
  };
  const ringPts = (r: number, n = 200) => Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const p = polar((i / n) * 360, r);
    return [p.x, p.z];
  });
  RINGS.forEach((r, i) => {
    if (i < 3 || i === 11) return;
    strip(ringPts(r), 1.1, i === 3 ? rec : paper, i === 3 ? 1.5 : 0.16 + 0.04 * i);
  });
  const eye = (side: number) => Array.from({ length: 101 }, (_, i): [number, number] => {
    const x = -EYE_W + (2 * EYE_W * i) / 100;
    return [x, eyeZ(x) * side];
  });
  strip(eye(1), 2, rec, 2);
  strip(eye(-1), 2, rec, 2);
  strip(ringPts(302), 0.8, paper, 0.5);
  for (let i = 0; i < 120; i++) {
    const long = i % 5 === 0;
    const a = polar(i * 3, 303);
    const b = polar(i * 3, long ? 318 : 311);
    strip([[a.x, a.z], [b.x, b.z]], long ? 1.3 : 0.9, paper, long ? 1 : 0.55);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
