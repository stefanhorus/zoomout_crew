import * as THREE from "three";
import { BAY, CANAL, CANAL_AXIS, EYE_H, EYE_W, MAP_SIZE, SHORE, WATER_Y } from "./layout";
import { GLOSS, LAYERS, RELIEF, TILE_SIZE } from "./materials";

// Toată lumea folosește aceeași lumină, scrisă aici o singură dată: soarele cu umbra lui moale, cerul fotografiat (din el
// vin lumina din jur, reflexiile și ceața), lumina care sare de pe ziduri (calculată dinainte) și felinarele (o hartă de
// lumini desenată pe pământ, ca să nu fie nevoie de sute de lumini reale).

export function createUniforms() {
  const c = (hex: number) => ({ value: new THREE.Color(hex) });
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-1, 0.2, 0) },
    uSunCol: c(0xffffff),
    uGndAmb: c(0xffffff),
    uZenith: c(0x223355),
    uMid: c(0xcc9977),
    uHorizon: c(0xffcc88), // spre soare
    uEast: c(0x8899bb), // în partea opusă
    uGlow: c(0xffddaa),
    uSkyAmb: c(0xffffff), // culoarea medie a cerului, pentru ceață, stropi, fum
    uWater: c(0x0c1c22),
    uNight: { value: 0 }, // felinarele
    uWindows: { value: 0 }, // câte ferestre sunt aprinse
    uLens: { value: 0 }, // luminile care desenează ochiul, la final
    uFog: { value: 1 / 1500 },
    // cerul: două fotografii, amestecul lor și harta mică din care se reflectă totul (sky.ts)
    uSkyA: { value: null as THREE.Texture | null },
    uSkyB: { value: null as THREE.Texture | null },
    uSkyMix: { value: 0 },
    uSkyGain: { value: 1 },
    uSkyOwn: { value: 0.42 }, // cât din culori vine din fotografie; restul, din culorile orei (daylight.ts)
    uStars: { value: 0 },
    uEnv: { value: null as THREE.Texture | null },
    uSh: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
    // lumina calculată dinainte: cât cer se vede din fiecare loc și ce lumină sare de pe ziduri
    uGi: { value: null as THREE.Data3DTexture | null },
    uShadow: { value: null as THREE.Texture | null },
    uShadowZ: { value: null as THREE.Texture | null },
    uShadowM: { value: new THREE.Matrix4() },
    uShadowS: { value: new THREE.Vector3(1, 1, 1) }, // cât din hartă e un metru, pe lat și pe înalt; adâncimea ei, în metri
    uShadowOn: { value: 0 },
    uNear: { value: null as THREE.Texture | null }, // umbrele fine din jurul dronei
    uNearZ: { value: null as THREE.Texture | null },
    uNearM: { value: new THREE.Matrix4() },
    uNearS: { value: new THREE.Vector3(1, 1, 1) },
    uLight: { value: null as THREE.Texture | null },
    uMap: { value: null as THREE.Texture | null },
    uNoise: { value: null as THREE.Texture | null },
    uMatC: { value: null as THREE.DataArrayTexture | null },
    uMatN: { value: null as THREE.DataArrayTexture | null },
    // oglinda apei (mirror.ts)
    uMirror: { value: null as THREE.Texture | null },
    uMirrorM: { value: new THREE.Matrix4() },
    uMirrorOn: { value: 0 },
    uFrame: { value: 0 }, // mută zgomotul umbrelor de la un cadru la altul, ca ochiul să-l netezească
    uLite: { value: 0 }, // 1 cât se desenează oglinda: fără detalii fine
    uBay: { value: 0 }, // golful din America
    uDesert: { value: 0 },
    uWet: { value: 0 }, // Londra, după ploaie
    uSnow: { value: 1 },
    uRock: { value: new THREE.Vector3(0.2, 0.165, 0.145) },
    uPx: { value: 1000 }, // pixeli pentru un obiect de 1 m aflat la 1 m, pentru punctele luminoase
  };
}
export type Uniforms = ReturnType<typeof createUniforms>;

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const list = (name: string, v: number[]) => `const float ${name}[${LAYERS}] = float[${LAYERS}](${v.map(f).join(", ")});`;

const BASICS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler3D;
precision highp sampler2DArray;
uniform float uTime, uNight, uWindows, uLens, uFog, uShadowOn, uLite, uFrame;
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uZenith, uMid, uHorizon, uEast, uGlow, uWater;
uniform sampler2D uNoise, uEnv;

float pw(float x, float e) { return pow(max(x, 0.), e); } // pow() pe un număr negativ, fie și -0.0000001, dă pixeli stricați
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

// Jumătatea de sus a cerului, întinsă pe un pătrat: orizontul e conturul, zenitul mijlocul
vec2 hemi(vec3 d) { return .5 + .5 * vec2(d.z, -d.x) / (max(abs(d.x), abs(d.z)) + max(d.y, 0.) + 1e-4); }
vec3 env(vec3 d, float lod) { return textureLod(uEnv, hemi(d), lod).rgb; }
`;

export const SKY = /* glsl */ `
${BASICS}
uniform sampler2D uSkyA, uSkyB;
uniform float uSkyMix, uSkyGain, uSkyOwn;
// culorile orei: un degrade de la apus spre răsărit și spre zenit, cu strălucirea soarelui
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.);
  vec2 az = normalize(d.xz + 1e-5);
  float west = dot(az, normalize(uSunDir.xz + 1e-5)) * .5 + .5;
  vec3 horizon = mix(uEast, uHorizon, smoothstep(.05, 1., west));
  vec3 middle = mix(mix(uEast, uZenith, .35), uMid, smoothstep(.0, .95, west));
  vec3 c = mix(horizon, middle, smoothstep(0., .24, h));
  c = mix(c, uZenith, smoothstep(.08, .66, h));
  float s = max(dot(d, uSunDir), 0.);
  c += uGlow * (pw(s, 5.) * .22 + pw(s, 40.) * .55);
  c += uGlow * pw(west, 6.) * exp(-h * 11.) * .4;
  return c;
}
vec3 unpack(vec3 e) {
  vec3 x = pow(e, vec3(2.2));
  return x / (1.001 - x);
}
// Fotografia cerului, adusă în culorile orei: petele mari de culoare se amestecă, norii rămân ai ei
vec3 skyPhoto(vec3 d, float blur) {
  vec2 q = hemi(d);
  vec3 sharp = mix(unpack(texture(uSkyA, q, blur).rgb), unpack(texture(uSkyB, q, blur).rgb), uSkyMix);
  vec3 wide = mix(unpack(textureLod(uSkyA, q, 6.5).rgb), unpack(textureLod(uSkyB, q, 6.5).rgb), uSkyMix);
  vec3 tone = pow(max(wide * uSkyGain, 1e-4), vec3(uSkyOwn)) * pow(max(skyBase(d), 1e-4), vec3(1. - uSkyOwn));
  return tone * pow(max(sharp / max(wide, 1e-4), 1e-4), vec3(1.12));
}
`;

const TAPS = 20;
const DISC = "vec2(0.1581, 0.), vec2(-0.2019, 0.1850), vec2(0.0309, -0.3522), vec2(0.2545, 0.3320), vec2(-0.4671, -0.0826), vec2(0.4425, -0.2815), vec2(-0.1480, 0.5505), vec2(-0.2822, -0.5434), vec2(0.6124, 0.2236), vec2(-0.6371, 0.2630), vec2(0.3071, -0.6563), vec2(0.2269, 0.7235), vec2(-0.6840, -0.3964), vec2(0.8024, -0.1764), vec2(-0.4897, 0.6966), vec2(-0.1131, -0.8730), vec2(0.6945, 0.5853), vec2(-0.9346, 0.0387), vec2(0.6817, -0.6784), vec2(-0.0456, 0.9864)";

// Citirea hărților de umbre. De obicei comparația adâncimilor o face placa video; unde nu știe (vezi comparesDepth), o face
// shaderul (MANUAL).
export const SHADOW = /* glsl */ `
#ifdef MANUAL
  #define shadowMap sampler2D
  float tap(sampler2D map, vec3 p) { return step(p.z, textureLod(map, p.xy, 0.).r); }
#else
  #define shadowMap sampler2DShadow
  float tap(sampler2DShadow map, vec3 p) { return textureLod(map, p, 0.); }
#endif
`;

export const COMMON = /* glsl */ `
${BASICS}
${SHADOW}
uniform shadowMap uShadow, uNear;
uniform sampler2D uShadowZ, uNearZ, uLight, uMap;
uniform sampler3D uGi;
uniform mat4 uShadowM, uNearM;
uniform vec3 uShadowS, uNearS, uSh[9];
uniform sampler2DArray uMatC, uMatN;
${list("TILE", TILE_SIZE)}
${list("RELIEF", RELIEF)}
${list("GLOSS", GLOSS)}
const vec2 DISC[${TAPS}] = vec2[${TAPS}](${DISC});

// Umbra moale: cu cât e mai departe obiectul care o face, cu atât marginea ei e mai largă. tilt = cât de pieziș cade
// lumina pe suprafață: cu cât e mai pieziș, cu atât umbra se depărtează de ea, ca să nu se umbrească singură în dungi.
#ifdef FINE
float softShadow(shadowMap map, sampler2D depths, vec3 p, vec3 s, mat2 r, float least, float tilt) {
  float z = 0., n = 0.;
  for (int i = 0; i < 7; i++) {
    float d = texture(depths, p.xy + r * DISC[i * 3 - (i > 5 ? 1 : 0)] * s.xy * 2.6).r;
    if (d < p.z - (1.1 + 2.2 * tilt) / s.z) { z += d; n += 1.; }
  }
  float w = n < .5 ? least : clamp((p.z - z / n) * s.z * .03, least, 2.4);
  float o = 0., q = p.z - w * tilt * .8 / s.z;
  if (n < .5) { // nimic în jur: ajung câteva, pentru stâlpi și sârme
    for (int i = 0; i < 4; i++) o += tap(map, vec3(p.xy + r * DISC[i * 5 + 2] * s.xy * w, q));
    return o * .25;
  }
  for (int i = 0; i < ${TAPS}; i++) o += tap(map, vec3(p.xy + r * DISC[i] * s.xy * w, q));
  return o / ${TAPS}.;
}
#else
float softShadow(shadowMap map, sampler2D depths, vec3 p, vec3 s, mat2 r, float least, float tilt) {
  float o = 0., q = p.z - least * 2. * tilt * .8 / s.z;
  for (int i = 0; i < 5; i++) o += tap(map, vec3(p.xy + r * DISC[i * 4 + 1] * s.xy * least * 2.2, q));
  return o * .2;
}
#endif
float sunShadow(vec3 wp, vec3 n) {
  if (uShadowOn < .01) return 1.;
  vec3 far = (uShadowM * vec4(wp + n * .45, 1.)).xyz;
  vec3 g = abs(far - .5);
  bool inside = max(g.x, max(g.y, g.z)) < .5;
  if (uLite > .5) return inside ? mix(1., tap(uShadow, far), uShadowOn) : 1.;
  float a = dither(gl_FragCoord.xy + uFrame) * 6.2831853;
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  float ndl = clamp(abs(dot(n, uSunDir)), .2, 1.), tilt = sqrt(1. - ndl * ndl) / ndl;
  vec3 near = (uNearM * vec4(wp + n * .16, 1.)).xyz;
  vec3 e = abs(near - .5);
  float s = 1., k = smoothstep(.46, .5, max(e.x, max(e.y, e.z)));
  if (k < 1.) s = softShadow(uNear, uNearZ, near, uNearS, r, .07, tilt);
  if (k > 0.) s = mix(s, inside ? softShadow(uShadow, uShadowZ, far, uShadowS, r, .32, tilt) : 1., k);
  return mix(1., s, uShadowOn);
}

// Lumina felinarelor din jur: harta ține culoarea, iar în alfa înălțimea pământului (ca lumina să scadă în sus)
vec3 streetLight(vec3 wp) {
  vec4 l = texture(uLight, wp.xz / ${f(MAP_SIZE)} + .5);
  vec3 c = l.rgb * l.rgb * 6.8;
  c /= 1. + max(c.r, max(c.g, c.b)) * .34; // unde se adună multe lumini, plafonul coboară fără să schimbe culoarea
  return c * uNight * exp(-max(wp.y - l.a * 100., 0.) * .13);
}

// Proba de lumină dintr-un punct: rgb = ce sare de pe ziduri și de pe jos când bate soarele, a = cât cer se vede
vec4 probe(vec3 p) {
  float k = (sqrt(4.84 + 1.12 * max(p.y + 2., 0.)) - 2.2) / .56;
  vec4 g = texture(uGi, vec3(p.x / ${f(MAP_SIZE)} + .5, p.z / ${f(MAP_SIZE)} + .5, (k + .5) / 16.));
  return vec4(g.rgb * g.rgb * .6, g.a * g.a);
}
vec3 skyLight(vec3 n) {
  return max(uSh[0] + uSh[1] * n.y + uSh[2] * n.z + uSh[3] * n.x + uSh[4] * n.x * n.y + uSh[5] * n.y * n.z + uSh[6] * (3. * n.y * n.y - 1.) + uSh[7] * n.x * n.z + uSh[8] * (n.x * n.x - n.z * n.z), 0.);
}

float gAround = 0.; // cât din lumina punctului vine din jur; pe ea o întunecă umbra din colțuri (post.ts)
// ng = normala adevărată a feței, n = cea cu relief
vec3 shade(vec3 albedo, vec3 n, vec3 ng, vec3 wp, float ao, float soft, float gloss) {
  albedo *= 1. - .34 * smoothstep(.38, .95, dot(albedo, vec3(.3, .6, .1))); // albul adevărat nu întoarce toată lumina
  vec3 v = normalize(cameraPosition - wp);
  // unde soarele sau privirea trec razant, relieful fin ar scânteia: acolo suprafața se netezește
  n = normalize(mix(ng, n, smoothstep(.02, .34, abs(dot(ng, uSunDir))) * .94 + .06));
  float ndl = dot(n, uSunDir);
  float lit = max(mix(ndl, ndl * .5 + .5, soft), 0.) * mix(smoothstep(.0, .06, dot(ng, uSunDir)), 1., soft);
  float face = dot(ng, uSunDir);
  float open = face > .01 || soft > 0. ? sunShadow(wp, ng) : 0.;
  vec3 sun = uSunCol * lit * open;
  // contur de lumină când privești spre soare; frunzele se lasă și străbătute
  float back = max(dot(-v, uSunDir), 0.);
  sun += uSunCol * back * back * pw(1. - abs(dot(n, v)), 3.) * mix(.35, .25 + .75 * open, smoothstep(.02, .2, face)) * uShadowOn;
  sun += uSunCol * soft * pw(back, 3.) * open * .55;
  vec4 g = probe(wp + ng * 2.2);
  vec3 around = (skyLight(n) + uGndAmb * (.5 - .5 * n.y)) * g.a + uSunCol * g.rgb * 1.7 + streetLight(wp);
  around *= ao;
  // luciul: soarele pe țiglă, pe asfalt, pe lemn
  vec3 h = normalize(v + uSunDir);
  float fr = .04 + .96 * pw(1. - max(dot(v, h), 0.), 5.);
  vec3 shine = uSunCol * open * smoothstep(0., .12, dot(ng, uSunDir)) * smoothstep(0., .22, dot(ng, v)) * gloss * fr * pw(dot(n, h), 14. + 220. * gloss) * (2. + 9. * gloss);
  vec3 total = albedo * (sun + around) + shine;
  gAround = clamp(dot(albedo * around, vec3(.3, .6, .1)) / max(dot(total, vec3(.3, .6, .1)), 1e-4), 0., 1.);
  return total;
}

vec3 withFog(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition;
  float d = length(v);
  v /= d;
  float k = 1. - exp(-pw(d * uFog, 1.3));
  k *= mix(1., .5, smoothstep(0., 90., wp.y));
  gAround *= 1. - k;
  return mix(c, env(normalize(vec3(v.x, max(v.y, 0.) * .5 + .03, v.z)), 4.), k);
}

// Materialul: culoarea fotografiei peste cea a machetei și relieful peste normală. uv în metri, t = tangenta.
float material(int layer, vec2 uv, vec3 t, float strength, inout vec3 albedo, inout vec3 n) {
  vec3 q = vec3(uv / TILE[layer], float(layer));
  vec3 c = texture(uMatC, q).rgb;
  vec3 m = texture(uMatN, q).rgb;
  albedo *= mix(vec3(1.), c * c * 2.4, strength);
  vec2 r = (m.xy * 2. - 1.) * RELIEF[layer] * strength;
  n = normalize(n + t * r.x + cross(n, t) * r.y);
  return m.z;
}
`;

export const LIT_VERTEX = /* glsl */ `
attribute vec3 color;
attribute vec4 fx;
varying vec3 vCol, vN, vW, vT;
varying vec4 vFx;
varying vec2 vUv;
#ifdef LEAFY
varying vec3 vL, vLn;
#endif
uniform float uTime;
#ifdef BOB
attribute vec2 phase; // decalaj, energie
#endif
void main() {
  vec4 p = vec4(position, 1.);
  vec3 n = normal;
  // tangenta merge de-a lungul zidului (sau al coamei), ca rândurile de cărămidă și de țiglă să fie drepte
  vec3 t = abs(n.y) > .985 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), n));
  vUv = vec2(dot(position, t), -dot(position, cross(n, t)));
  #ifdef LEAFY
    vL = position;
    vLn = n;
  #endif
  #ifdef USE_INSTANCING
    #ifdef BOB
      float beat = uTime * 6.1 + phase.x;
      p.y += abs(sin(beat)) * .16 * phase.y * step(.2, position.y);
      p.x += sin(beat * .5) * .07 * phase.y * position.y;
    #endif
    #ifdef FLAP
      p.y += abs(p.z) * sin(uTime * 9. + instanceMatrix[3].x * 3.) * .55;
    #endif
    #ifdef LEAFY
      p.x += sin(uTime * 1.3 + instanceMatrix[3].x * .4) * .012 * position.y * position.y;
    #endif
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
    t = mat3(instanceMatrix) * t;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  vT = mat3(modelMatrix) * t;
  vCol = color;
  #ifdef USE_INSTANCING_COLOR
    vCol *= mix(vec3(1.), instanceColor, step(.995, min(color.r, min(color.g, color.b)))); // doar albul curat se vopsește
  #endif
  vFx = fx;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// fx = (u, v, sămânță, tip + material / 32). Tipuri: 0 simplu, 1 perete cu ferestre, 2 perete de sticlă, 3 lumină care se
// aprinde seara (u = putere), 4 lumină mereu aprinsă (u = putere), 5 frunziș, 6 perete pictat roz (u, v în metri, sămânța =
// putere), 7 crom. Materialele sunt în materials.ts.
export const LIT_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vCol, vN, vW, vT;
varying vec4 vFx;
varying vec2 vUv;
#ifdef LEAFY
varying vec3 vL, vLn;
#endif

// O cameră din spatele geamului aprins: pereți, podea și tavan văzute în perspectivă, ca lumina să aibă adâncime
vec3 room(vec2 p, vec3 dir, float r, float r2) {
  dir.z = max(dir.z, .05);
  vec3 side = (step(0., dir) - vec3(p, 0.)) / (dir + 1e-4);
  float t = min(min(side.x, side.y), 1. / dir.z);
  vec3 hit = vec3(p, 0.) + dir * t;
  float lamp = exp(-length((hit - vec3(.3 + r * .4, .92, .55)) * vec3(1., 1.1, .8)) * 1.5);
  float back = step(1. / dir.z, min(side.x, side.y));
  vec3 wall = mix(vec3(.95, .74, .5), vec3(.8, .62, .5), r2);
  // un tablou și mobila de jos, pe peretele din spate
  float art = back * step(abs(hit.x - .5 + (r - .5) * .4), .13) * step(abs(hit.y - .6), .1);
  float low = back * step(hit.y, .18 + .2 * step(.5, fract(r * 7.))) * step(abs(hit.x - .4 - r2 * .3), .25);
  return wall * (.16 + 1.5 * lamp) * (1. - .55 * art) * (1. - .7 * low);
}

void main() {
  vec3 ng = normalize(vN);
  if (!gl_FrontFacing) ng = -ng;
  vec3 n = ng;
  vec3 v = cameraPosition - vW;
  float dist = length(v);
  v /= dist;
  vec3 albedo = vCol;
  vec3 emit = vec3(0.);
  float ao = 1., soft = 0., gloss = .06;
  int kind = int(vFx.w + .02);
  int layer = int((vFx.w - float(kind)) * 32. + .5) - 1;
  vec3 t = normalize(vT);
  bool polish = layer == 15;
  if (polish) layer = -1;
  if (layer >= 0 && kind != 5 && uLite < .5) {
    float h = material(layer, vUv, t, 1., albedo, n);
    gloss = GLOSS[layer];
    ao = .82 + .18 * h;
  }
  if (kind == 1 || kind == 2) {
    bool glass = kind == 2;
    vec2 cell = glass ? vec2(2.7, 3.5) : vec2(3.1, 3.2);
    vec2 g = vFx.xy / cell;
    vec2 id = floor(g), q = fract(g), w = fwidth(g) + 1e-4;
    vec2 lo = glass ? vec2(.04, .13) : vec2(.29, .26), hi = glass ? vec2(.96, .9) : vec2(.71, .76);
    vec2 m = smoothstep(lo - w, lo + w, q) * (1. - smoothstep(hi - w, hi + w, q));
    float far = smoothstep(.3, .85, max(w.x, w.y)), close = 1. - smoothstep(.02, .12, max(w.x, w.y));
    float area = (hi.x - lo.x) * (hi.y - lo.y);
    float win = mix(m.x * m.y, area, far);
    float r = hash12(id + vFx.z * 91.7);
    float r2 = hash12(id * 1.7 + vFx.z * 37.1);
    float chance = uWindows * (glass ? .62 : .55);
    float on = mix(step(r, chance), chance, far);
    vec3 warm = mix(vec3(1., .42, .12), vec3(1., .68, .34), mix(r2, .5, far));
    vec3 b = cross(ng, t);
    // tocul: o ramă deschisă în jurul ferestrei, pervazul luminat și umbra de sub partea de sus
    vec2 dl = (q - lo) * cell, dh = (hi - q) * cell;
    float in_ = min(min(dl.x, dh.x), min(dl.y, dh.y));
    float frame = close * smoothstep(-.2, -.16, in_) * (1. - smoothstep(-.03, .01, in_));
    float bar = glass ? 0. : close * max(smoothstep(.07, .04, abs(q.x - .5) * cell.x), smoothstep(.06, .035, abs(q.y - .58) * cell.y)) * m.x * m.y;
    albedo = mix(albedo, glass ? vec3(.16, .17, .19) : vec3(.78, .75, .7), max(frame * (glass ? .6 : .85), bar));
    if (!glass) albedo *= 1. - close * .5 * smoothstep(.34, 0., -dl.y) * step(q.y, lo.y) * m.x; // dâra de sub pervaz
    win *= 1. - bar;
    // fiecare geam stă puțin altfel: cerul din ele se rupe în bucăți, ca în realitate
    vec3 pane = normalize(ng + (t * (r - .5) + b * (r2 - .5)) * (glass ? .05 : .035) + (t * sin(vFx.y * 1.1 + r * 9.) + b * cos(vFx.x * .9 + r2 * 9.)) * .006);
    vec3 ref = reflect(-v, pane);
    vec3 sky = env(vec3(ref.x, abs(ref.y) + .02, ref.z), glass ? .6 : 1.4);
    float seen = uLite > .5 ? 1. : mix(.42, 1., probe(vW + ref * 15.).a); // unde ar fi alte clădiri, geamul e mai închis
    sky = mix(sky, uGndAmb * .35, smoothstep(.04, -.22, ref.y)) * seen;
    float fres = (glass ? .3 : .12) + (glass ? .7 : .75) * pw(1. - max(dot(pane, v), 0.), 4.);
    float s = max(dot(ref, uSunDir), 0.);
    float recess = 1. - close * .65 * smoothstep(.42, .0, dh.y) - close * .3 * smoothstep(.2, 0., min(dl.x, dh.x));
    vec3 inside = warm * (.28 + r2 * .75) * (glass ? .8 : 1.);
    if (close > .01 && uLite < .5 && on > .01) {
      vec2 p = clamp((q - lo) / (hi - lo), 0., 1.);
      vec2 size = (hi - lo) * cell;
      inside = mix(inside, room(p, vec3(dot(-v, t) / size.x, dot(-v, b) / size.y, dot(v, ng) / 2.6), r, r2) * warm * (.7 + r2 * .8) * (glass ? .85 : 1.), close);
    }
    albedo = mix(albedo, vec3(.018, .022, .03), win);
    gloss *= 1. - win;
    n = normalize(mix(n, ng, win));
    emit = win * recess * (sky * fres * (1. - on * .6) + uSunCol * (pw(s, 90.) * .35 + pw(s, 1400.) * 7.) * uShadowOn * seen + on * inside);
    ao *= mix(.72, 1., smoothstep(0., 9., vFx.y)) * mix(1., .9, frame);
  } else if (kind == 3) {
    emit = vCol * vFx.x * uNight;
  } else if (kind == 4) {
    emit = vCol * vFx.x;
  } else if (kind == 5) {
    soft = .45;
    ao = vFx.x;
    #ifdef LEAFY
    if (uLite < .5) {
      vec3 a = abs(vLn);
      vec3 lt = a.z > max(a.x, a.y) || a.y > a.x ? vec3(1., 0., 0.) : vec3(0., 0., 1.);
      vec2 luv = a.y > max(a.x, a.z) ? vL.xz : a.x > a.z ? vL.zy : vL.xy;
      vec3 rough = n;
      vec3 q = vec3(luv / TILE[${8}], ${f(8)});
      vec3 c = texture(uMatC, q).rgb, m = texture(uMatN, q).rgb;
      float near = 1. - smoothstep(70., 170., dist);
      // conturul coroanei e făcut din frunze, nu dintr-o linie
      float rim = abs(dot(ng, v));
      if (m.z + .12 < (1. - rim * 2.1) * near) discard;
      vec3 bt = cross(rough, normalize(mix(t, vT, .5)));
      n = normalize(n + (t * (m.x - .5) + bt * (m.y - .5)) * 1.9 * near);
      albedo *= mix(vec3(1.), c * c * 2.4, .85 * near) * (1. + .1 * near);
      ao *= mix(1., .45 + .75 * m.z, near);
      gloss = .16;
    }
    #endif
  } else if (kind == 6) {
    // interiorul pictat al camionului roz
    vec2 q = vFx.xy * vec2(.055, .075);
    float a = texture(uNoise, q + texture(uNoise, q * .6).rg * .16).b;
    float b = texture(uNoise, q * 2.7 + 7.).b;
    float m = a * .72 + b * .34;
    vec3 pink = mix(vec3(.13, .004, .15), vec3(.62, .02, .5), smoothstep(.34, .5, m));
    pink = mix(pink, vec3(1., .2, .82), smoothstep(.48, .6, m));
    pink = mix(pink, vec3(1., .72, .95), smoothstep(.6, .74, m));
    albedo = pink * .4;
    emit = pink * vFx.z;
  } else if (kind == 7) {
    // crom: oglindește cerul, orizontul întunecat și luminile din jur
    vec3 ref = reflect(-v, n);
    vec3 sky = env(vec3(ref.x, abs(ref.y) + .02, ref.z), 1.);
    float ground = smoothstep(.06, -.1, ref.y);
    albedo = vec3(.04);
    emit = mix(sky * 1.15, uGndAmb * .3, ground) * vCol + streetLight(vW) * .5;
    emit += uSunCol * pw(max(dot(ref, uSunDir), 0.), 90.) * 1.6 * uShadowOn;
  } else {
    ao *= 1. - vFx.x;
    if (layer < 0 && uLite < .5) {
      // plastic, haine, metal vopsit: un luciu subțire; vopseaua lustruită oglindește cerul și întunericul de sub orizont
      vec3 ref = reflect(-v, n);
      float edge = pw(1. - max(dot(n, v), 0.), 5.);
      if (polish) {
        vec3 sky = env(vec3(ref.x, abs(ref.y) + .02, ref.z), 1.3) * mix(.3, 1., probe(vW + ref * 11.).a);
        emit = mix(uGndAmb * .22, sky, smoothstep(-.12, .1, ref.y)) * (.07 + .8 * edge) * ao;
        gloss = .8;
      } else {
        emit = env(vec3(ref.x, abs(ref.y) + .02, ref.z), 3.) * smoothstep(-.3, .2, ref.y) * (.02 + .3 * edge) * ao;
        gloss = .2;
      }
    }
  }
  vec3 c = shade(albedo, n, ng, vW, ao, soft, gloss) + emit;
  gAround *= clamp(1. - dot(emit, vec3(.4)), 0., 1.);
  c = withFog(c, vW);
  gl_FragColor = vec4(clamp(c, 0., 60.), uLite > .5 ? 1. : gAround);
}
`;

export const GROUND_VERTEX = /* glsl */ `
varying vec3 vN, vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  vN = normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
// Distanța până la malul canalului (negativă = în apă)
const SHORELINE = /* glsl */ `
uniform float uBay;
float canal(vec2 p) {
  vec2 a = abs(p);
  float d = 1e5;
  if (a.x < ${f(EYE_W + 8)}) {
    float e = ${f(EYE_H)} * (1. - a.x * a.x / ${f(EYE_W * EYE_W)});
    float k = ${f((2 * EYE_H) / (EYE_W * EYE_W))} * a.x;
    d = abs(a.y - e) / sqrt(1. + k * k) - ${f(CANAL)};
  }
  if (a.x > ${f(EYE_W - 6)}) d = min(d, a.y - ${f(CANAL_AXIS)} - uBay * ${f(BAY)} * smoothstep(192., 240., -p.x));
  return d;
}
`;
export const GROUND_FRAGMENT = /* glsl */ `
${COMMON}
${SHORELINE}
varying vec3 vN, vW;
uniform float uSnow, uDesert, uWet;
uniform vec3 uRock;
void main() {
  if (canal(vW.xz) < 0.) discard;
  vec2 uv = vW.xz / ${f(MAP_SIZE)} + .5;
  vec3 albedo = texture(uMap, uv).rgb;
  vec3 g = normalize(cross(dFdx(vW), dFdy(vW)));
  if (g.y < 0.) g = -g;
  float hill = smoothstep(.4, 4., vW.y);
  vec3 ng = normalize(mix(normalize(vN), g, hill * .4));
  vec3 n = ng, v = normalize(cameraPosition - vW);
  float big = texture(uNoise, vW.xz * .013).b, fine = texture(uNoise, vW.xz * .11).b;
  albedo *= .84 + big * .2 + fine * .12;
  float gloss = .05, h = .5;
  // Zăpada: sus pe munte, unde panta nu e prea mare; stânca pe pereți
  float r = length(vW.xz);
  float north = smoothstep(.2, .45, vW.x / r + .34) * smoothstep(.5, .75, -vW.z / r);
  float rock = smoothstep(.8, .62, ng.y) * hill;
  float snow = smoothstep(16., 27., vW.y + (big - .5) * 16.) * smoothstep(.5, .68, ng.y + (fine - .5) * .16) * north * uSnow;
  if (uLite < .5) {
    // din ce e pământul: după culoarea cu care e pictat (gri închis = asfalt, gri deschis = pavaj, verde = iarbă)
    vec3 s = sqrt(albedo);
    float top = max(s.r, max(s.g, s.b)), sat = top - min(s.r, min(s.g, s.b));
    int layer = sat < .29 * top ? (top < .5 ? 5 : 6) : uDesert > .5 && s.g + (fine - .5) * .06 < s.r - .02 ? 11 : 7;
    vec3 t = vec3(1., 0., 0.);
    vec2 at = vW.xz;
    float power = 1.;
    if (rock > .35) {
      layer = 9;
      bool across = abs(ng.x) > abs(ng.z);
      t = across ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
      at = vec2(across ? vW.z : vW.x, -vW.y);
    } else if (snow > .5) {
      layer = 11;
      power = .5;
    }
    albedo = mix(albedo, uRock * (.8 + fine * .5), rock);
    albedo = mix(albedo, vec3(.7, .73, .79), snow);
    h = material(layer, at, t, power, albedo, n);
    gloss = GLOSS[layer];
    // băltoace și asfalt ud
    float wet = uWet * step(float(layer), 6.5) * step(4.5, float(layer)) * smoothstep(.44, .62, big * .7 + fine * .42 - h * .12);
    if (wet > .01) {
      n = normalize(mix(n, ng, wet * .9));
      albedo *= 1. - .45 * wet;
      gloss = mix(gloss, .8, wet);
      vec3 ref = reflect(-v, normalize(mix(n, ng, .5)));
      vec4 sky = vec4(env(vec3(ref.x, abs(ref.y) + .02, ref.z), 1.6), 1.);
      float seen = probe(vW + ref * 12.).a;
      vec3 c = shade(albedo, n, ng, vW, 1., 0., gloss) + sky.rgb * seen * wet * (.04 + .8 * pw(1. - max(dot(ng, v), 0.), 4.));
      gl_FragColor = vec4(withFog(c, vW), gAround);
      return;
    }
  } else {
    albedo = mix(mix(albedo, uRock, rock), vec3(.7, .73, .79), snow);
  }
  vec3 c = shade(albedo, n, ng, vW, .8 + .2 * h, 0., gloss);
  c = withFog(c, vW);
  gl_FragColor = vec4(c, uLite > .5 ? 1. : gAround);
}
`;

export const WATER_VERTEX = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const WATER_FRAGMENT = /* glsl */ `
${COMMON}
${SHORELINE}
varying vec3 vW;
uniform sampler2D uMirror;
uniform mat4 uMirrorM;
uniform float uMirrorOn;
#ifdef POOL
uniform vec3 uFall; // unde cade cascada
#endif
void main() {
  vec3 v = cameraPosition - vW;
  float d = length(v);
  v /= d;
  vec2 p = vW.xz;
  float rad = length(p);
  // cât de departe e malul: lângă el apa e mică, verzuie și clocotește
  #ifdef POOL
    float edge = 1.6;
  #else
    float edge = rad < ${f(SHORE)} ? -canal(p) : rad - ${f(SHORE)};
  #endif
  // valurile: patru rânduri care merg în direcții diferite
  vec2 g = (texture(uNoise, p * .0085 + uTime * vec2(.0036, .0021)).rg - .5) * 1.2
         + (texture(uNoise, p * .023 - uTime * vec2(.0061, -.0043)).rg - .5) * .95
         + (texture(uNoise, p * .071 + uTime * vec2(-.0125, .0152)).rg - .5) * .75 * exp(-d * .0028)
         + (texture(uNoise, p * .21 - uTime * vec2(.031, .024)).rg - .5) * .5 * exp(-d * .011);
  float crest = texture(uNoise, p * .023 - uTime * vec2(.0061, -.0043)).b;
  float calm = mix(.45, 1., smoothstep(2., 26., edge)); // în canale e mai liniște decât pe lac
  float amp = mix(.36, .1, smoothstep(20., 800., d)) * calm;
  vec3 n = normalize(vec3(-g.x * amp, 1., -g.y * amp));
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + .012;
  r = normalize(r);
  float fr = .02 + .98 * pw(1. - max(dot(n, v), 0.), 5.);
  fr = min(fr, .92);
  vec3 sky = env(r, 1.2);
  // oglinda: malul, casele, podurile și luminile, clătinate de valuri
  float shine = uShadowOn;
  #ifndef POOL
  if (uMirrorOn > .01) {
    vec4 q = uMirrorM * vec4(vW, 1.);
    vec2 m = q.xy / q.w + vec2(g.x * .05, abs(g.y) * -.09 + .008) * calm * min(1., 26. / d + .25);
    vec4 c = texture(uMirror, clamp(m, .002, .998));
    vec4 low = texture(uMirror, clamp(m + vec2(0., -.012), .002, .998)); // reflexiile se lungesc în jos
    c = mix(c, low, .4);
    float k = clamp(c.a, 0., 1.) * uMirrorOn;
    sky = sky * (1. - k) + c.rgb * uMirrorOn;
    shine *= 1. - k;
  }
  #endif
  // Cărarea de lumină a soarelui, alungită spre privitor
  vec3 rs = normalize(vec3(r.x, r.y * .3, r.z)), sd = normalize(vec3(uSunDir.x, uSunDir.y * .3, uSunDir.z));
  float s = max(dot(rs, sd), 0.);
  float spark = smoothstep(.45, .8, texture(uNoise, p * .21 + uTime * .03).b);
  sky += uSunCol * shine * (pw(s, 90.) * .55 + pw(s, 420.) * (1.3 + spark * 6.));
  // adâncimea: lângă mal se vede fundul, mai încolo apa înghite lumina
  float deep = 1. - exp(-max(edge, 0.) * .16);
  vec4 l = probe(vec3(p.x, 0., p.y));
  vec3 around = skyLight(vec3(0., 1., 0.)) * l.a + uSunCol * max(uSunDir.y, 0.) * uShadowOn * .8;
  float caustic = pw(1. - abs(texture(uNoise, p * .09 + g * .08 + uTime * .012).b - texture(uNoise, p * .11 - g * .06 - uTime * .01).b) * 3.4, 6.) * uShadowOn * l.a;
  vec3 bed = vec3(.075, .15, .125) * (.8 + caustic * .8);
  vec3 body = mix(bed, uWater * 1.25, deep) * around;
  // valurile ridicate, privite spre soare, lasă lumina să treacă
  float back = pw(max(dot(-v, uSunDir), 0.), 3.) * uShadowOn;
  body += vec3(.03, .16, .13) * uSunCol * smoothstep(.5, .8, crest) * back * .3 * calm;
  vec3 c = mix(body, sky, fr);
  // spuma de la mal: două rânduri care vin și pleacă
  float n1 = texture(uNoise, p * .06 + uTime * .008).b, n2 = texture(uNoise, p * .17 - uTime * .02).b;
  float wave = sin(edge * 2.1 + uTime * .9 + n1 * 9.);
  float wide = mix(.7, 2.8, smoothstep(6., 14., edge + step(${f(SHORE)}, rad) * 20.)); // pe canal, doar o dungă subțire
  float foam = smoothstep(wide, .05, edge + (n1 - .5) * wide) * smoothstep(.46, .74, n2 + wave * .14 + .08);
  foam += smoothstep(.72, .84, crest + (n2 - .5) * .3) * smoothstep(14., 60., edge) * .35 * exp(-d * .004);
  #ifdef POOL
    float fall = distance(p, uFall.xz);
    foam = smoothstep(9.5, 1.5, fall + (n1 - .5) * 9.) * smoothstep(.3, .62, n2 + (n1 - .5) * .5 + smoothstep(6., 0., fall) * .4) * 1.3;
  #endif
  c = mix(c, (skyLight(vec3(0., 1., 0.)) * l.a + uSunCol * .25 * uShadowOn) * .85, clamp(foam, 0., 1.) * .75);
  c += streetLight(vec3(p.x, 0., p.y)) * .16 * (.6 + g.x + g.y);
  gl_FragColor = vec4(withFog(c, vW), 0.);
}
`;

export const SKY_FRAGMENT = /* glsl */ `
${SKY}
uniform float uStars;
varying vec3 vW;
void main() {
  vec3 d = normalize(vW - cameraPosition);
  d.y = max(d.y, 0.);
  d = normalize(d);
  vec3 c = skyPhoto(d, -.4);
  float s = max(dot(d, uSunDir), 0.);
  // Discul soarelui; norii subțiri îl lasă să treacă
  c += uSunCol * uShadowOn * (smoothstep(.99955, .99985, s) * 9. + pw(s, 900.) * .8);
  // Primele stele
  vec3 sd = floor(d * 190.);
  float star = step(.9983, hash12(sd.xy + sd.z * 57.)) * smoothstep(.18, .5, d.y) * uStars;
  c += star * .5;
  gl_FragColor = vec4(c, 0.);
}
`;

export const HILL_FRAGMENT = /* glsl */ `
${BASICS}
uniform vec3 uSh[9];
varying vec3 vW;
varying float vK;
void main() {
  vec3 d = normalize(vW - cameraPosition);
  vec3 far = env(normalize(vec3(d.x, .03, d.z)), 4.);
  // coastele: văi și păduri desenate din zgomot, luminate dintr-o parte
  vec2 az = normalize(vW.xz);
  float a = atan(vW.z, vW.x) * length(vW.xz);
  vec2 q = vec2(a, vW.y * 2.2);
  vec3 big = texture(uNoise, q * .0009).rgb, mid = texture(uNoise, q * .0041).rgb, fine = texture(uNoise, q * .021).rgb;
  vec2 slope = (big.rg - .5) * 1.2 + (mid.rg - .5) * .9;
  vec3 side = vec3(-az.y, 0., az.x);
  vec3 n = normalize(-vec3(az.x, 0., az.y) + side * slope.x * 1.6 + vec3(0., 1., 0.) * (.55 + slope.y));
  vec3 light = max(uSh[0] + uSh[1] * n.y + uSh[2] * n.z + uSh[3] * n.x, 0.) + uSunCol * max(dot(n, uSunDir), 0.) * uShadowOn;
  vec3 near = mix(vec3(.05, .066, .04), vec3(.12, .105, .07), smoothstep(.42, .62, mid.b)) * (.72 + fine.b * .55) * light;
  gl_FragColor = vec4(mix(near, far, vK), uLite > .5 ? 1. : 0.);
}
`;
export const HILL_VERTEX = /* glsl */ `
attribute float haze;
varying vec3 vW;
varying float vK;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  vK = haze;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// Felinare, faruri, lumini pe drone: puncte cu halou, care nu dispar nici când sunt foarte departe
export const LAMP_VERTEX = /* glsl */ `
attribute vec3 color;
attribute vec3 lamp; // mărime (m), putere, tip: 0 = se aprinde seara, 1 = mereu, 2 = clipește, 3 = desenează ochiul la final
varying vec3 vC;
uniform float uPx, uNight, uTime, uLens, uFog;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  float d = max(-mv.z, .1);
  float px = lamp.x * uPx / d;
  float shown = clamp(px, 2.2, 90.);
  float k = lamp.y * min(1., (px * px) / (shown * shown) * 3. + .12);
  if (lamp.z < .5) k *= uNight;
  else if (lamp.z > 2.5) k *= uNight * .8 + uLens * 2.4;
  else if (lamp.z > 1.5) k *= pow(sin(uTime * 2.6 + position.x) * .5 + .5, 3.);
  vC = color * k * exp(-d * uFog * .55);
  gl_PointSize = shown;
  gl_Position = projectionMatrix * mv;
}
`;
export const LAMP_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vC;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  if (r > 1.) discard;
  float a = pow(1. - r, 3.) * .55 + smoothstep(.34, .1, r) * 1.6;
  gl_FragColor = vec4(vC * a, 1.);
}
`;

// Imaginea ține în alfa cât din lumină vine din jur (vezi gAround); ce se desenează peste, transparent, n-o strică
export const GLOW = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;
export const OVER = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

// FINE = umbre moi cu margine variabilă, doar unde placa video duce; MANUAL = vezi SHADOW
let common: Record<string, string> = {};
export const setShadows = (fine: boolean, manual: boolean) => {
  common = { ...(fine ? { FINE: "" } : {}), ...(manual ? { MANUAL: "" } : {}) };
};
export const detail = (defines: Record<string, string> = {}) => ({ ...defines, ...common });
// Știe placa video să compare adâncimi? Un pătrat aflat la adâncimea 0,5, întrebat la 0,25 (lumină) și la 0,75 (umbră).
export function comparesDepth(renderer: THREE.WebGLRenderer): boolean {
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const from = new THREE.WebGLRenderTarget(4, 4, { depthTexture: depth });
  const to = new THREE.WebGLRenderTarget(4, 4);
  const quad = "void main() { gl_Position = vec4(position.xy, 0., 1.); }";
  const write = new THREE.ShaderMaterial({ vertexShader: quad, fragmentShader: "void main() { gl_FragColor = vec4(1.); }" });
  const read = new THREE.ShaderMaterial({
    uniforms: { map: { value: depth } }, vertexShader: quad, depthTest: false,
    fragmentShader: "precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow map; void main() { gl_FragColor = vec4(texture(map, vec3(.5, .5, .25)), texture(map, vec3(.5, .5, .75)), 0., 1.); }",
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), write);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh);
  const camera = new THREE.Camera();
  const px = new Uint8Array(4);
  renderer.setRenderTarget(from);
  renderer.clear();
  renderer.render(scene, camera);
  mesh.material = read;
  renderer.setRenderTarget(to);
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(to, 1, 1, 1, 1, px);
  renderer.setRenderTarget(null);
  for (const x of [depth, from, to, write, read, mesh.geometry]) x.dispose();
  return px[0] > 200 && px[1] < 50;
}
export function litMaterial(u: Uniforms, defines: Record<string, string> = {}, side: THREE.Side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: LIT_VERTEX, fragmentShader: LIT_FRAGMENT, defines: detail(defines), side });
}
export const WATER_LEVEL = WATER_Y;
