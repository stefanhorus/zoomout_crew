import * as THREE from "three";
import { BAY, CANAL, CANAL_AXIS, EYE_H, EYE_W, MAP_SIZE, SHORE, WATER_Y } from "./layout";

// Toată lumea folosește aceeași lumină, scrisă aici o singură dată: soarele cu umbra lui, cerul, felinarele (o hartă
// de lumini desenată pe pământ, ca să nu fie nevoie de sute de lumini reale) și ceața care ia culoarea cerului.

export function createUniforms() {
  const c = (hex: number) => ({ value: new THREE.Color(hex) });
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-1, 0.2, 0) },
    uSunCol: c(0xffffff),
    uSkyAmb: c(0xffffff),
    uGndAmb: c(0xffffff),
    uZenith: c(0x223355),
    uMid: c(0xcc9977),
    uHorizon: c(0xffcc88), // spre soare
    uEast: c(0x8899bb), // în partea opusă
    uGlow: c(0xffddaa),
    uCloud: c(0xffffff),
    uWater: c(0x0c1c22),
    uNight: { value: 0 }, // felinarele
    uWindows: { value: 0 }, // câte ferestre sunt aprinse
    uLens: { value: 0 }, // luminile care desenează ochiul, la final
    uFog: { value: 1 / 1500 },
    uShadow: { value: null as THREE.Texture | null },
    uShadowM: { value: new THREE.Matrix4() },
    uShadowOn: { value: 0 },
    uShadowPx: { value: 1 / 2048 },
    uNear: { value: null as THREE.Texture | null }, // umbrele fine din jurul dronei
    uNearM: { value: new THREE.Matrix4() },
    uLight: { value: null as THREE.Texture | null },
    uMap: { value: null as THREE.Texture | null },
    uNoise: { value: null as THREE.Texture | null },
    uBay: { value: 0 }, // golful din America
    uSnow: { value: 1 },
    uRock: { value: new THREE.Vector3(0.2, 0.165, 0.145) },
    uPx: { value: 1000 }, // pixeli pentru un obiect de 1 m aflat la 1 m, pentru punctele luminoase
  };
}
export type Uniforms = ReturnType<typeof createUniforms>;

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export const COMMON = /* glsl */ `
precision highp float;
precision highp sampler2DShadow;
uniform float uTime, uNight, uWindows, uLens, uFog, uShadowOn, uShadowPx;
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uZenith, uMid, uHorizon, uEast, uGlow, uCloud, uWater;
uniform sampler2DShadow uShadow, uNear;
uniform mat4 uShadowM, uNearM;
uniform sampler2D uLight, uMap, uNoise;

float pw(float x, float e) { return pow(max(x, 0.), e); } // pow() pe un număr negativ, fie și -0.0000001, dă pixeli stricați
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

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

float pcf(sampler2DShadow map, vec3 p, vec2 r) {
  vec2 q = vec2(-r.y, r.x) * .62;
  return .25 * (texture(map, vec3(p.xy + r, p.z)) + texture(map, vec3(p.xy - r, p.z)) + texture(map, vec3(p.xy + q, p.z)) + texture(map, vec3(p.xy - q, p.z)));
}
float sunShadow(vec3 wp, vec3 n) {
  if (uShadowOn < .01) return 1.;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
  vec2 r = vec2(cos(a), sin(a)) * uShadowPx * 1.35;
  vec3 near = (uNearM * vec4(wp + n * .22, 1.)).xyz;
  vec3 e = abs(near - .5);
  float s = 1., k = smoothstep(.46, .5, max(e.x, max(e.y, e.z)));
  if (k < 1.) s = pcf(uNear, near, vec2(uShadowPx * .75, uShadowPx * .3));
  if (k > 0.) {
    vec3 p = (uShadowM * vec4(wp + n * .45, 1.)).xyz;
    vec3 f = abs(p - .5);
    s = mix(s, max(f.x, max(f.y, f.z)) > .5 ? 1. : pcf(uShadow, p, r), k);
  }
  return mix(1., s, uShadowOn);
}

// Lumina felinarelor din jur: harta ține culoarea, iar în alfa înălțimea pământului (ca lumina să scadă în sus)
vec3 streetLight(vec3 wp) {
  vec4 l = texture(uLight, wp.xz / ${f(MAP_SIZE)} + .5);
  return l.rgb * l.rgb * uNight * exp(-max(wp.y - l.a * 100., 0.) * .13) * 2.6;
}

vec3 shade(vec3 albedo, vec3 n, vec3 wp, float ao, float soft) {
  float ndl = dot(n, uSunDir);
  float lit = max(mix(ndl, ndl * .5 + .5, soft), 0.);
  float open = sunShadow(wp, n);
  vec3 sun = uSunCol * lit * open;
  // Contur de lumină când privești spre soare
  vec3 v = normalize(cameraPosition - wp);
  float back = max(dot(-v, uSunDir), 0.);
  sun += uSunCol * back * back * pw(1. - abs(dot(n, v)), 3.) * (.35 + .65 * open) * uShadowOn * 1.1;
  vec3 amb = mix(uGndAmb, uSkyAmb, n.y * .5 + .5);
  float side = max(dot(n, normalize(vec3(uSunDir.x, .15, uSunDir.z))), 0.);
  amb += uGlow * side * .12;
  return albedo * (sun + (amb + streetLight(wp)) * ao);
}

vec3 withFog(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition;
  float d = length(v);
  v /= d;
  float k = 1. - exp(-pw(d * uFog, 1.3));
  k *= mix(1., .5, smoothstep(0., 90., wp.y));
  return mix(c, skyBase(normalize(vec3(v.x, max(v.y, 0.) * .5 + .02, v.z))), k);
}
`;

export const LIT_VERTEX = /* glsl */ `
attribute vec3 color;
attribute vec4 fx;
varying vec3 vCol, vN, vW;
varying vec4 vFx;
uniform float uTime;
#ifdef BOB
attribute vec2 phase; // decalaj, energie
#endif
void main() {
  vec4 p = vec4(position, 1.);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    #ifdef BOB
      float beat = uTime * 6.1 + phase.x;
      p.y += abs(sin(beat)) * .16 * phase.y * step(.2, position.y);
      p.x += sin(beat * .5) * .07 * phase.y * position.y;
    #endif
    #ifdef FLAP
      p.y += abs(p.z) * sin(uTime * 9. + instanceMatrix[3].x * 3.) * .55;
    #endif
    #ifdef SWAY
      p.x += sin(uTime * 1.3 + instanceMatrix[3].x * .4) * .012 * position.y * position.y;
    #endif
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  vCol = color;
  #ifdef USE_INSTANCING_COLOR
    vCol *= mix(vec3(1.), instanceColor, step(.995, min(color.r, min(color.g, color.b)))); // doar albul curat se vopsește
  #endif
  vFx = fx;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// fx = (u, v, sămânță, tip). Tipuri: 0 simplu, 1 perete cu ferestre, 2 perete de sticlă, 3 lumină care se aprinde seara
// (u = putere), 4 lumină mereu aprinsă (u = putere), 5 frunziș, 6 perete pictat roz (u, v în metri, sămânța = putere),
// 7 crom
export const LIT_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vCol, vN, vW;
varying vec4 vFx;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  vec3 albedo = vCol;
  vec3 emit = vec3(0.);
  float ao = 1.;
  float soft = 0.;
  int kind = int(vFx.w + .5);
  if (kind == 1 || kind == 2) {
    bool glass = kind == 2;
    vec2 cell = glass ? vec2(2.7, 3.5) : vec2(3.1, 3.2);
    vec2 g = vFx.xy / cell;
    vec2 id = floor(g), q = fract(g), w = fwidth(g) + 1e-4;
    vec2 lo = glass ? vec2(.05, .14) : vec2(.29, .26), hi = glass ? vec2(.95, .88) : vec2(.71, .76);
    vec2 m = smoothstep(lo - w, lo + w, q) * (1. - smoothstep(hi - w, hi + w, q));
    float far = smoothstep(.3, .85, max(w.x, w.y));
    float area = (hi.x - lo.x) * (hi.y - lo.y);
    float win = mix(m.x * m.y, area, far);
    float r = hash12(id + vFx.z * 91.7);
    float r2 = hash12(id * 1.7 + vFx.z * 37.1);
    float chance = uWindows * (glass ? .62 : .55);
    float on = mix(step(r, chance), chance, far);
    vec3 warm = mix(vec3(1., .42, .12), vec3(1., .68, .34), mix(r2, .5, far));
    vec3 ref = reflect(-v, n);
    vec3 sky = skyBase(normalize(vec3(ref.x, abs(ref.y) + .03, ref.z)));
    float fres = (glass ? .2 : .1) + .6 * pw(1. - max(dot(n, v), 0.), 3.);
    float s = max(dot(ref, uSunDir), 0.);
    albedo = mix(albedo, vec3(.018, .022, .03), win);
    emit = win * (sky * fres * (1. - on * .6) + uSunCol * pw(s, 60.) * .55 * uShadowOn + on * warm * (.28 + r2 * .75) * (glass ? .8 : 1.));
    ao = mix(.62, 1., smoothstep(0., 11., vFx.y));
  } else if (kind == 3) {
    emit = vCol * vFx.x * uNight;
  } else if (kind == 4) {
    emit = vCol * vFx.x;
  } else if (kind == 5) {
    soft = .45;
    ao = vFx.x;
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
    vec3 sky = skyBase(normalize(vec3(ref.x, abs(ref.y) + .02, ref.z)));
    float ground = smoothstep(.06, -.1, ref.y);
    albedo = vec3(.04);
    emit = mix(sky * 1.15, uGndAmb * .3, ground) * vCol + streetLight(vW) * .5;
    emit += uSunCol * pw(max(dot(ref, uSunDir), 0.), 90.) * 1.6 * uShadowOn;
  } else {
    ao = 1. - vFx.x;
  }
  vec3 c = shade(albedo, n, vW, ao, soft) + emit;
  gl_FragColor = vec4(clamp(withFog(c, vW), 0., 60.), 1.);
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
export const GROUND_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vN, vW;
uniform float uBay, uSnow;
uniform vec3 uRock;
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
void main() {
  if (canal(vW.xz) < 0.) discard;
  vec2 uv = vW.xz / ${f(MAP_SIZE)} + .5;
  vec3 albedo = texture(uMap, uv).rgb;
  vec3 g = normalize(cross(dFdx(vW), dFdy(vW)));
  if (g.y < 0.) g = -g;
  float hill = smoothstep(.4, 4., vW.y);
  vec3 n = normalize(mix(normalize(vN), g, hill * .85));
  float big = texture(uNoise, vW.xz * .013).b, fine = texture(uNoise, vW.xz * .11).b;
  albedo *= .86 + big * .18 + fine * .12;
  // Zăpada: sus pe munte, unde panta nu e prea mare; stânca pe pereți
  float r = length(vW.xz);
  float north = smoothstep(.2, .45, vW.x / r + .34) * smoothstep(.5, .75, -vW.z / r);
  float rock = smoothstep(.8, .62, n.y) * hill;
  albedo = mix(albedo, uRock * (.7 + fine * .6), rock);
  float snow = smoothstep(16., 27., vW.y + (big - .5) * 16.) * smoothstep(.5, .68, n.y + (fine - .5) * .16) * north * uSnow;
  albedo = mix(albedo, vec3(.7, .73, .79), snow);
  vec3 c = shade(albedo, n, vW, 1., 0.);
  // La final, luminile de pe pământ desenează ochiul
  gl_FragColor = vec4(withFog(c, vW), 1.);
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
varying vec3 vW;
void main() {
  vec3 v = cameraPosition - vW;
  float d = length(v);
  v /= d;
  vec2 p = vW.xz;
  vec2 g = (texture(uNoise, p * .0105 + uTime * vec2(.0042, .0027)).rg - .5) * 1.1
         + (texture(uNoise, p * .037 - uTime * vec2(.0085, -.0056)).rg - .5) * .8
         + (texture(uNoise, p * .13 + uTime * vec2(-.017, .021)).rg - .5) * .5 * exp(-d * .006);
  float amp = mix(.34, .12, smoothstep(20., 700., d));
  vec3 n = normalize(vec3(-g.x * amp, 1., -g.y * amp));
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + .012;
  r = normalize(r);
  float fr = .03 + .97 * pw(1. - max(dot(n, v), 0.), 5.);
  vec3 sky = skyBase(r);
  // Cărarea de lumină a soarelui, alungită spre privitor
  vec3 rs = normalize(vec3(r.x, r.y * .3, r.z)), sd = normalize(vec3(uSunDir.x, uSunDir.y * .3, uSunDir.z));
  float s = max(dot(rs, sd), 0.);
  float spark = smoothstep(.45, .8, texture(uNoise, p * .21 + uTime * .03).b);
  sky += uSunCol * uShadowOn * (pw(s, 90.) * .7 + pw(s, 420.) * (1.5 + spark * 5.));
  float rad = length(p);
  vec3 deep = uWater * (uSkyAmb + .15);
  // Lângă mal apa e mai deschisă și are o dungă de spumă
  float shore = smoothstep(${f(SHORE + 16)}, ${f(SHORE)}, rad) * step(${f(SHORE - 1)}, rad);
  deep += uSkyAmb * vec3(.03, .055, .05) * shore;
  vec3 c = mix(deep, sky, fr);
  float foam = smoothstep(.55, .75, texture(uNoise, p * .05 + uTime * .006).b + shore * .4 - .25) * smoothstep(${f(SHORE + 4)}, ${f(SHORE + 0.5)}, rad) * step(${f(SHORE - 1)}, rad);
  c += (uSkyAmb + uSunCol * .15 * uShadowOn) * foam * .22;
  c += streetLight(vec3(p.x, 0., p.y)) * .22 * (.6 + g.x + g.y);
  gl_FragColor = vec4(withFog(c, vW), 1.);
}
`;

export const SKY_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vW;
void main() {
  vec3 d = normalize(vW - cameraPosition);
  vec3 c = skyBase(d);
  float s = max(dot(d, uSunDir), 0.);
  if (d.y > .004) {
    vec2 q = d.xz / (d.y + .16);
    q = vec2(q.x * .62 + q.y * .34, q.y * 1.5 - q.x * .35);
    float n = texture(uNoise, q * .034 + uTime * .0005).b * .58 + texture(uNoise, q * .083 - uTime * .0004).b * .28 + texture(uNoise, q * .21).b * .14;
    float k = smoothstep(.5, .74, n) * smoothstep(.012, .14, d.y) * (1. - smoothstep(.45, .85, d.y) * .7);
    vec3 lit = uCloud * (.55 + .75 * pw(s, 2.)) + uGlow * pw(s, 9.) * .8;
    c = mix(c, lit, k * .62);
  }
  // Discul soarelui
  c += uSunCol * uShadowOn * smoothstep(.99955, .99985, s) * 9.;
  // Primele stele
  vec3 sd = floor(d * 190.);
  float star = step(.9983, hash12(sd.xy + sd.z * 57.)) * smoothstep(.18, .5, d.y) * smoothstep(.55, 1., uNight);
  c += star * .5;
  gl_FragColor = vec4(c, 1.);
}
`;

export const HILL_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vW;
varying float vK;
void main() {
  vec3 d = normalize(vW - cameraPosition);
  vec3 far = skyBase(normalize(vec3(d.x, .02, d.z)));
  vec3 near = (uSkyAmb * .5 + uGndAmb * .5) * vec3(.075, .095, .085);
  gl_FragColor = vec4(mix(near, far, vK), 1.);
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

export function litMaterial(u: Uniforms, defines: Record<string, string> = {}, side: THREE.Side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: LIT_VERTEX, fragmentShader: LIT_FRAGMENT, defines, side });
}
export const WATER_LEVEL = WATER_Y;
